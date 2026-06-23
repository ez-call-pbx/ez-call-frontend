# Dark Aurora Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an admin-only, localStorage-toggled "Dark Aurora" skin (graphite/lavender palette from `ezflow/flowbuilder`) that forces a dark visual across the whole browser, layered on top of the existing light/dark theme without touching `ThemeProvider`.

**Architecture:** A self-contained logic module (`src/lib/dark-aurora.ts`) reads/writes `localStorage["ezcall_skin"]` and toggles `data-skin="dark-aurora"` + the `.dark` class on `<html>`. An *unlayered* CSS file (`src/styles/theme-dark-aurora.css`) re-tints the shadcn HSL tokens under `html[data-skin="dark-aurora"]`, winning the cascade over `:root`/`.dark`. A React provider (`DarkAuroraProvider`) bridges the state to a `useDarkAurora()` hook and runs a `MutationObserver` that re-asserts `.dark` while the skin is on (so the header light/dark toggle can't strip it). The toggle UI lives in `/settings` behind `<Can perm="admin">`.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind v3 (`darkMode: ["class"]`), shadcn HSL tokens, React context. Tests via `npx tsx *.check.ts` (project convention — no jest). Visual validation via Playwright (dev at `http://localhost:88`).

## Global Constraints

- **Scope = colors only.** Do NOT change radius, fonts, spacing, chart tokens, or logo tokens.
- **Do NOT edit `src/providers/ThemeProvider.tsx`.** Dark Aurora is independent.
- **localStorage key** = `ezcall_skin`; **value** = `dark-aurora`. Attribute = `data-skin="dark-aurora"` on `<html>`. Always **co-apply the `.dark` class** when the skin is on (848 `dark:` utilities across 99 files require it).
- **Toggle is admin-only:** wrap it in `<Can perm="admin">` (already imported in `Settings.tsx`).
- **Form fields import path:** `import { Switch } from "@/components/Form/Fields";` (the established standalone-field path, used by `setting-field.tsx`). Other catalogued components come from `@/components`.
- **TypeScript gate is mandatory:** `npx tsc --noEmit` must be clean after every task. Run all commands from `/Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend`.
- **Workspace is NOT a git repo.** Do NOT run any `git` command. Every "Checkpoint" step replaces the usual commit with a `npx tsc --noEmit` clean run. Changes stay uncommitted (project convention).
- **Dev access:** the dev server is already running — do NOT start it. Open `http://localhost:88` (NOT `:3000`, cookie `SameSite=Lax` breaks cross-port). Admin login: `admin` / `123123`.
- **Palette HSL values** (verify contrast visually in Task 4):
  `--background: 225 7% 11%` · `--card`/`--popover`: `228 8% 13%` · `--secondary`/`--muted`/`--accent`: `224 8% 16%` · `--main-bg`: `220 7% 8%` · `--sidebar-bg`: `228 8% 13%` · `--foreground` (+card/popover/secondary/accent-foreground): `218 11% 92%` · `--muted-foreground`/`--sidebar-text-muted`: `210 5% 52%` · `--sidebar-text`: `218 11% 92%` · `--border`/`--input`: `225 7% 24%` · `--primary`/`--ring`: `237 54% 70%` · `--primary-foreground`: `222 14% 10%` · `--color-primary`: `#8b8fdc` · `--color-primary-dark`: `#6f73c9`.

---

### Task 1: Logic core + constants (`src/lib/dark-aurora.ts`)

**Files:**
- Create: `src/lib/dark-aurora.ts`
- Test: `src/lib/dark-aurora.check.ts`

**Interfaces:**
- Consumes: nothing (leaf module).
- Produces:
  - `const DARK_AURORA_KEY = "ezcall_skin"` (string)
  - `const DARK_AURORA_VALUE = "dark-aurora"` (string)
  - `shouldBeDark(themePref: string | null, prefersDark: boolean): boolean` — pure
  - `isDarkAuroraEnabled(): boolean` — SSR-safe localStorage read
  - `resolveBaseDark(): boolean` — resolves whether `.dark` should be on for the *base* theme
  - `applyDarkAurora(on: boolean): void` — writes localStorage + toggles `data-skin`/`.dark`

- [ ] **Step 1: Write the failing test**

Create `src/lib/dark-aurora.check.ts`:

```ts
/**
 * Test harness (no jest) — run with `npx tsx src/lib/dark-aurora.check.ts`.
 * Covers the pure decision logic + constants. DOM-bound functions
 * (applyDarkAurora/isDarkAuroraEnabled/resolveBaseDark) are validated via
 * Playwright in Task 4.
 */
import assert from "node:assert";
import {
  DARK_AURORA_KEY,
  DARK_AURORA_VALUE,
  shouldBeDark,
} from "./dark-aurora";

assert.equal(DARK_AURORA_KEY, "ezcall_skin");
assert.equal(DARK_AURORA_VALUE, "dark-aurora");

// Explicit base-theme preference wins over the OS setting.
assert.equal(shouldBeDark("dark", false), true, "pref dark → dark");
assert.equal(shouldBeDark("light", true), false, "pref light → light (ignores OS)");

// No stored preference → fall back to the OS preference.
assert.equal(shouldBeDark(null, true), true, "no pref + OS dark → dark");
assert.equal(shouldBeDark(null, false), false, "no pref + OS light → light");
assert.equal(shouldBeDark("", true), true, "empty string treated as unset → OS");

console.log("dark-aurora.check.ts OK");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx tsx src/lib/dark-aurora.check.ts`
Expected: FAIL — `Cannot find module './dark-aurora'` (file not created yet).

- [ ] **Step 3: Write minimal implementation**

Create `src/lib/dark-aurora.ts`:

```ts
/**
 * Dark Aurora — skin alternativa (grafite/lavanda) independente do tema
 * claro/escuro. Estado em `localStorage["ezcall_skin"]`. Quando ligada,
 * aplica `data-skin="dark-aurora"` + a classe `.dark` no <html> (a classe é
 * necessária porque ~848 utilitários `dark:` do app só renderizam com ela).
 * O CSS `theme-dark-aurora.css` sobrescreve os tokens sob
 * `html[data-skin="dark-aurora"]`. NÃO toca no ThemeProvider.
 *
 * @module lib/dark-aurora
 */

export const DARK_AURORA_KEY = "ezcall_skin";
export const DARK_AURORA_VALUE = "dark-aurora";

/** Chave do tema base (claro/escuro). Espelha o ThemeProvider, sem importá-lo. */
const THEME_KEY = "ezcall_theme";

/**
 * Decide se a classe `.dark` deve estar presente para o tema BASE (sem skin).
 * Pura — facilita o teste. `dark`→true, `light`→false, ausente→OS.
 */
export function shouldBeDark(
  themePref: string | null,
  prefersDark: boolean,
): boolean {
  if (themePref === "dark") return true;
  if (themePref === "light") return false;
  return prefersDark;
}

/** Lê o estado persistido da skin. SSR-safe. */
export function isDarkAuroraEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(DARK_AURORA_KEY) === DARK_AURORA_VALUE;
  } catch {
    return false;
  }
}

/** Resolve se `.dark` deve ficar, baseado no tema base do usuário. */
export function resolveBaseDark(): boolean {
  if (typeof window === "undefined") return false;
  let pref: string | null = null;
  try {
    pref = localStorage.getItem(THEME_KEY);
  } catch {
    pref = null;
  }
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return shouldBeDark(pref, prefersDark);
}

/**
 * Aplica/limpa a skin no <html> e persiste. Ao desligar, reconcilia `.dark`
 * com o tema base (não apaga o dark do usuário).
 */
export function applyDarkAurora(on: boolean): void {
  if (typeof window === "undefined") return;
  const root = document.documentElement;
  try {
    if (on) localStorage.setItem(DARK_AURORA_KEY, DARK_AURORA_VALUE);
    else localStorage.removeItem(DARK_AURORA_KEY);
  } catch {
    // storage indisponível (modo privado) — segue aplicando no DOM
  }
  if (on) {
    root.setAttribute("data-skin", DARK_AURORA_VALUE);
    root.classList.add("dark");
  } else {
    root.removeAttribute("data-skin");
    root.classList.toggle("dark", resolveBaseDark());
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx tsx src/lib/dark-aurora.check.ts`
Expected: PASS — prints `dark-aurora.check.ts OK`.

- [ ] **Step 5: Checkpoint (no git)**

Run: `npx tsc --noEmit`
Expected: no errors. (Workspace is non-git — do not commit.)

---

### Task 2: Theme CSS + import + anti-FOUC (`src/styles/theme-dark-aurora.css`, `src/app/layout.tsx`)

**Files:**
- Create: `src/styles/theme-dark-aurora.css`
- Modify: `src/app/layout.tsx:4` (add import) and `src/app/layout.tsx:72-104` (extend anti-FOUC script)

**Interfaces:**
- Consumes: `localStorage["ezcall_skin"]` written by Task 1's `applyDarkAurora`.
- Produces: the visual override (selector `html[data-skin="dark-aurora"]`) + pre-hydration application (no FOUC).

- [ ] **Step 1: Create the theme CSS file**

Create `src/styles/theme-dark-aurora.css` (unlayered — must be imported AFTER `globals.css` so it beats `@layer base`):

```css
/**
 * Dark Aurora — paleta grafite/lavanda inspirada no ezflow/flowbuilder.
 * Override UNLAYERED dos tokens shadcn sob html[data-skin="dark-aurora"].
 * Regras unlayered vencem @layer base na cascata → batem :root e .dark sem
 * !important. Importado depois de globals.css em src/app/layout.tsx.
 * Escopo: SOMENTE cores.
 */
html[data-skin="dark-aurora"] {
  /* superfícies */
  --background: 225 7% 11%;        /* #1a1b1e ez-bg */
  --card: 228 8% 13%;             /* #1e1f23 ez-surface */
  --popover: 228 8% 13%;
  --secondary: 224 8% 16%;        /* #26282c ez-surface-hover */
  --muted: 224 8% 16%;
  --accent: 224 8% 16%;
  --main-bg: 220 7% 8%;           /* #131416 ez-canvas (área de conteúdo) */
  --sidebar-bg: 228 8% 13%;

  /* texto */
  --foreground: 218 11% 92%;      /* #e8eaed ez-text-primary */
  --card-foreground: 218 11% 92%;
  --popover-foreground: 218 11% 92%;
  --secondary-foreground: 218 11% 92%;
  --accent-foreground: 218 11% 92%;
  --muted-foreground: 210 5% 52%; /* #80868b ez-text-muted */
  --sidebar-text: 218 11% 92%;
  --sidebar-text-muted: 210 5% 52%;

  /* bordas */
  --border: 225 7% 24%;           /* #3a3c42 ez-border */
  --input: 225 7% 24%;

  /* accent / brand (lavanda do flowbuilder) */
  --primary: 237 54% 70%;         /* #8b8fdc ez-accent */
  --primary-foreground: 222 14% 10%; /* texto escuro sobre lavanda claro */
  --ring: 237 54% 70%;
  --color-primary: #8b8fdc;
  --color-primary-dark: #6f73c9;

  color-scheme: dark;
}
```

- [ ] **Step 2: Import the CSS after globals in the root layout**

In `src/app/layout.tsx`, immediately after the existing `import "./globals.css";` (line 4), add:

```tsx
import "./globals.css";
import "../styles/theme-dark-aurora.css";
```

- [ ] **Step 3: Extend the anti-FOUC script to apply the skin pre-hydration**

In `src/app/layout.tsx`, replace the existing anti-FOUC `<script>` block (currently lines ~72-104) with this version (adds the skin block at the end of the same `try`):

```tsx
        {/* Aplica tema antes do React montar para evitar flash (FOUC). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (typeof window === 'undefined') return;
                try {
                  var theme = localStorage.getItem('ezcall_theme');
                  if (!theme) {
                    // Migra chave antiga (app_user.theme) — uma vez por navegador.
                    var legacy = localStorage.getItem('app_user');
                    if (legacy) {
                      try {
                        var parsed = JSON.parse(legacy);
                        if (parsed && parsed.theme) {
                          theme = parsed.theme;
                          localStorage.setItem('ezcall_theme', theme);
                        }
                      } catch (e) {}
                    }
                  }
                  if (!theme) {
                    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
                      ? 'dark'
                      : 'light';
                  }
                  if (theme === 'dark') {
                    document.documentElement.classList.add('dark');
                  }
                  // Dark Aurora skin (independente do tema): força data-skin + .dark.
                  if (localStorage.getItem('ezcall_skin') === 'dark-aurora') {
                    document.documentElement.setAttribute('data-skin', 'dark-aurora');
                    document.documentElement.classList.add('dark');
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
```

- [ ] **Step 4: Verify the app compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Playwright spot-check the CSS applies pre-hydration**

Using Playwright (dev at `http://localhost:88`):
1. `browser_navigate` to `http://localhost:88`.
2. `browser_evaluate`: `() => { localStorage.setItem('ezcall_skin','dark-aurora'); return localStorage.getItem('ezcall_skin'); }` → expect `"dark-aurora"`.
3. `browser_navigate` to `http://localhost:88` again (reload).
4. `browser_evaluate`:
   ```js
   () => {
     const r = document.documentElement;
     const bg = getComputedStyle(document.body).backgroundColor;
     return { skin: r.getAttribute('data-skin'), dark: r.classList.contains('dark'), bg };
   }
   ```
   Expected: `skin: "dark-aurora"`, `dark: true`, and `bg` is a dark graphite RGB (not white `rgb(255, 255, 255)` and not pure black `rgb(8, 8, 8)`; should be near `rgb(26, 27, 30)` region).
5. Cleanup `browser_evaluate`: `() => localStorage.removeItem('ezcall_skin')`.

- [ ] **Step 6: Checkpoint (no git)**

Run: `npx tsc --noEmit`
Expected: no errors.

---

### Task 3: Provider + hook (`src/providers/DarkAuroraProvider.tsx`) + mount in layout

**Files:**
- Create: `src/providers/DarkAuroraProvider.tsx`
- Modify: `src/app/layout.tsx` (import + wrap the provider stack)

**Interfaces:**
- Consumes: `applyDarkAurora`, `isDarkAuroraEnabled` from `@/lib/dark-aurora` (Task 1).
- Produces:
  - `useDarkAurora(): { enabled: boolean; setEnabled: (on: boolean) => void; toggle: () => void }`
  - `DarkAuroraProvider: React.FC<{ children: React.ReactNode }>`

- [ ] **Step 1: Write the provider**

Create `src/providers/DarkAuroraProvider.tsx`:

```tsx
"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { applyDarkAurora, isDarkAuroraEnabled } from "@/lib/dark-aurora";

interface DarkAuroraContextType {
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  toggle: () => void;
}

const DarkAuroraContext = createContext<DarkAuroraContextType | undefined>(
  undefined,
);

export const useDarkAurora = (): DarkAuroraContextType => {
  const ctx = useContext(DarkAuroraContext);
  if (!ctx) {
    if (typeof window === "undefined") {
      // SSR fallback
      return { enabled: false, setEnabled: () => {}, toggle: () => {} };
    }
    throw new Error("useDarkAurora must be used within DarkAuroraProvider");
  }
  return ctx;
};

/**
 * Provider da skin Dark Aurora. Espelha `localStorage["ezcall_skin"]`, aplica
 * `data-skin`/`.dark` via `applyDarkAurora`, e — enquanto ligada — re-afirma
 * `.dark` com um MutationObserver (o ThemeProvider remove `.dark` quando o
 * tema base é claro / no toggle do header). Assim a skin "ignora o header"
 * sem editar o ThemeProvider.
 */
export const DarkAuroraProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [enabled, setEnabledState] = useState<boolean>(() =>
    isDarkAuroraEnabled(),
  );
  const observerRef = useRef<MutationObserver | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    applyDarkAurora(enabled);

    observerRef.current?.disconnect();
    observerRef.current = null;

    if (enabled) {
      const root = document.documentElement;
      const obs = new MutationObserver(() => {
        // Re-adiciona se removido. Se já presente, é no-op (não dispara loop).
        if (!root.classList.contains("dark")) root.classList.add("dark");
      });
      obs.observe(root, { attributes: true, attributeFilter: ["class"] });
      observerRef.current = obs;
    }

    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, [enabled]);

  const setEnabled = useCallback((on: boolean) => setEnabledState(on), []);
  const toggle = useCallback(() => setEnabledState((v) => !v), []);

  return (
    <DarkAuroraContext.Provider value={{ enabled, setEnabled, toggle }}>
      {children}
    </DarkAuroraContext.Provider>
  );
};
```

- [ ] **Step 2: Mount the provider in the root layout**

In `src/app/layout.tsx`, add the import alongside the other providers (near line 7):

```tsx
import { ThemeProvider } from "@/providers/ThemeProvider";
import { DarkAuroraProvider } from "@/providers/DarkAuroraProvider";
```

Then wrap the existing provider stack so `DarkAuroraProvider` is OUTSIDE `ThemeProvider` (its mount effect runs after ThemeProvider's, so it re-asserts `.dark` on first paint). Change the JSX block (currently lines ~65-69):

```tsx
        <DarkAuroraProvider>
          <ThemeProvider>
            <SWRProvider>
              <HelpProvider>{children}</HelpProvider>
            </SWRProvider>
          </ThemeProvider>
        </DarkAuroraProvider>
```

- [ ] **Step 3: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Playwright — toggle live via the hook's underlying state**

Using Playwright (dev at `http://localhost:88`):
1. `browser_navigate` to `http://localhost:88` (clean, no skin set).
2. `browser_evaluate` to confirm baseline: returns current `data-skin` (expect `null`).
3. Simulate enabling by writing storage + reload (the Settings UI lands in Task 4):
   `() => { localStorage.setItem('ezcall_skin','dark-aurora'); }` then `browser_navigate` reload.
4. `browser_evaluate`:
   ```js
   () => {
     const r = document.documentElement;
     r.classList.remove('dark'); // simulate the header toggle stripping it
     return new Promise((res) =>
       setTimeout(() => res(r.classList.contains('dark')), 50),
     );
   }
   ```
   Expected: `true` — the `MutationObserver` re-added `.dark`.
5. Cleanup: `() => localStorage.removeItem('ezcall_skin')`, then reload.

- [ ] **Step 5: Checkpoint (no git)**

Run: `npx tsc --noEmit`
Expected: no errors.

---

### Task 4: Settings UI (`src/modules/settings/dark-aurora-section.tsx`, barrel, `Settings.tsx`)

**Files:**
- Create: `src/modules/settings/dark-aurora-section.tsx`
- Modify: `src/modules/settings/index.ts` (add export)
- Modify: `src/views/Settings.tsx` (import + render under `<Can perm="admin">`)

**Interfaces:**
- Consumes: `useDarkAurora()` from `@/providers/DarkAuroraProvider` (Task 3); `Switch` from `@/components/Form/Fields`; `Can` from `@/components` (already imported in Settings.tsx).
- Produces: `DarkAuroraSection` React component (no props).

- [ ] **Step 1: Write the section component**

Create `src/modules/settings/dark-aurora-section.tsx` (mirrors `SettingsSectionCard`'s 2-column layout for visual consistency):

```tsx
/**
 * DarkAuroraSection
 *
 * Seção "Aparência" das Configurações (admin-only — o caller a envolve em
 * <Can perm="admin">). Toggle da skin Dark Aurora via useDarkAurora().
 * Persiste em localStorage e vale só neste navegador.
 *
 * @module modules/settings/dark-aurora-section
 */

"use client";

import { Switch } from "@/components/Form/Fields";
import { useDarkAurora } from "@/providers/DarkAuroraProvider";

export function DarkAuroraSection() {
  const { enabled, setEnabled } = useDarkAurora();

  return (
    <div className="p-6">
      <div className="grid gap-6 md:grid-cols-[1fr,1.5fr]">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Aparência</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Tema visual do painel. Vale apenas neste navegador.
          </p>
        </div>

        <div className="space-y-4">
          <Switch
            name="dark-aurora"
            label="Dark Aurora"
            helpTip="Visual escuro alternativo (grafite + lavanda), inspirado no flowbuilder. Sobrepõe o tema claro/escuro enquanto ligado."
            controlled
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Export it from the settings barrel**

In `src/modules/settings/index.ts`, add:

```ts
export { DarkAuroraSection } from "./dark-aurora-section";
```

- [ ] **Step 3: Render it in Settings, admin-gated**

In `src/views/Settings.tsx`, update the module import (line ~24-28) to include `DarkAuroraSection`:

```tsx
import {
  sortPrefixes,
  SettingsSectionCard,
  ProcessingHealthSection,
  DarkAuroraSection,
} from "@/modules/settings";
```

Then, inside the `<Card className="space-y-8">` block, add a new admin-gated section immediately BEFORE the existing `<Can perm="admin">` that wraps `ProcessingHealthSection` (currently lines ~100-103):

```tsx
            <Can perm="admin">
              <div className="border-t border-border mb-8" aria-hidden />
              <DarkAuroraSection />
            </Can>
            <Can perm="admin">
              <div className="border-t border-border mb-8" aria-hidden />
              <ProcessingHealthSection />
            </Can>
```

- [ ] **Step 4: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Playwright — full acceptance pass**

Using Playwright (dev at `http://localhost:88`, login `admin` / `123123`):

1. **Admin sees the toggle.** Navigate to `http://localhost:88`, log in as admin, go to `/settings`. `browser_snapshot` → confirm an "Aparência" section with a "Dark Aurora" switch (off).
2. **Enable → graphite.** Click the Dark Aurora switch. `browser_evaluate`:
   ```js
   () => {
     const r = document.documentElement;
     return {
       skin: r.getAttribute('data-skin'),
       dark: r.classList.contains('dark'),
       stored: localStorage.getItem('ezcall_skin'),
       bg: getComputedStyle(document.body).backgroundColor,
     };
   }
   ```
   Expected: `skin:"dark-aurora"`, `dark:true`, `stored:"dark-aurora"`, `bg` near `rgb(26,27,30)`. Screenshot for the record.
3. **Persists, no FOUC.** `browser_navigate` reload `/settings`; re-run the evaluate from step 2 → same values; switch still on.
4. **Ignores the header toggle.** Find the header light/dark toggle in the snapshot and click it; `browser_evaluate` → `data-skin` still `"dark-aurora"` and `body` bg still graphite (the `.dark` re-asserted).
5. **Portal inherits the palette.** Open any modal/popover (e.g. a `Confirm` or a `RowActionsMenu` on a list page). `browser_evaluate` to read a `[data-slot="popover-content"]` / dialog element's `backgroundColor` → graphite, not white. (Proves the `<html>`-level theme reaches body-portaled Radix content.)
6. **Colored statuses still correct.** Navigate to a page with status badges (e.g. `/call-center/reports/analytic` or a list with status pills) and screenshot → emerald/red/amber `dark:` text renders (proves co-applied `.dark`).
7. **Disable → reverts.** Back on `/settings`, turn the switch off. `browser_evaluate` → `data-skin` is `null`, `stored` is `null`, and `body` bg matches the user's base theme (white if light, `rgb(8,8,8)` if dark).
8. **Primary button contrast.** With the skin on, screenshot a primary button (e.g. a "Novo" action) → lavender bg with legible text. If `--primary-foreground: 222 14% 10%` looks wrong, adjust the value in `theme-dark-aurora.css` and re-check.
9. **Non-admin gating (if a non-admin dev user exists).** If a MANAGER/COORDINATOR test login is available, log in as that role, open `/settings`, snapshot → the "Aparência"/Dark Aurora section is ABSENT. (If no such login exists in dev, note it as not-verified rather than skipping silently.)

- [ ] **Step 6: Checkpoint (no git)**

Run: `npx tsc --noEmit`
Expected: no errors. Feature complete; changes remain uncommitted (non-git workspace).

---

## Self-Review

**1. Spec coverage**
- Skin independente, chave/arquivo próprios, sem tocar ThemeProvider → Tasks 1–3. ✓
- Abrangência navegador-inteiro (`<html>`) → Tasks 1–3 (DOM root). ✓
- Força escuro / ignora header → Task 3 MutationObserver + Task 4 step 4. ✓
- Controle admin-only em `/settings` → Task 4 `<Can perm="admin">`. ✓
- Nome "Dark Aurora", paleta flowbuilder → Task 2 CSS + Task 4 copy. ✓
- Só cores; destructive/logo/charts/radius/font fora → Global Constraints + Task 2 (no such tokens). ✓
- Persistência localStorage (não usePreference), anti-FOUC → Task 1 + Task 2 step 3. ✓
- Verificação tsc + Playwright → checkpoints + Task 4 step 5. ✓

**2. Placeholder scan** — no TBD/TODO; every code step has full content; Playwright steps give exact evaluate snippets and expected values. ✓

**3. Type consistency** — `DARK_AURORA_KEY`/`DARK_AURORA_VALUE`/`shouldBeDark`/`isDarkAuroraEnabled`/`resolveBaseDark`/`applyDarkAurora` defined in Task 1 are consumed with identical names in Tasks 2–3; `useDarkAurora()` shape (`enabled`/`setEnabled`/`toggle`) defined in Task 3 matches usage in Task 4 (`enabled`, `setEnabled`). `Switch` props (`name`/`label`/`helpTip`/`controlled`/`checked`/`onCheckedChange`) match the verified usage in `setting-field.tsx`. ✓
```
