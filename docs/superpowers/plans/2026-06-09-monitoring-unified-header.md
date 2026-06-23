# Header unificado do Monitoramento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fundir as duas barras do monitoramento (`/monitoring/*`) numa só — a barra do `MonitoringShell` — projetando status/título/última-atualização e os controles do painel para slots da barra via portal, e ajustar o dropdown do usuário (Minha conta + Alterar tema).

**Architecture:** O `MonitoringShell` expõe dois slots DOM (esquerda/direita) na barra, distribuídos via React Context. O `PanelHeader` (descendente do shell) faz `createPortal` do seu conteúdo para esses slots — sem re-render do shell a cada tick do WS. A assinatura pública de `<PanelHeader>` não muda, então os 4 painéis ficam intactos.

**Tech Stack:** Next.js 14 App Router, React 19, TypeScript, Tailwind, `react-dom` `createPortal`, lucide-react.

**Spec:** [docs/superpowers/specs/2026-06-09-monitoring-unified-header-design.md](../specs/2026-06-09-monitoring-unified-header-design.md)

---

## Verificação neste projeto (ler antes de começar)

**Não há test runner (jest/vitest).** O gate obrigatório do projeto é:

1. `npx tsc --noEmit` **limpo** (rodar de `ez-call-frontend/`).
2. `npm run lint` sem erros novos.
3. **Validação visual** via Playwright/navegador acessando **`http://localhost:88/monitoring`** (porta **88**, não 3000 — handshake do WS depende disso; ver CLAUDE.md). O dev server já está rodando; **não** tentar subir `next dev`.

Cada task abaixo verifica com tsc (e lint/visual onde indicado). As mensagens de commit seguem o padrão do repo.

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/modules/monitoring/_shared/monitoring-header-slot.tsx` | **Criar** | Context + Provider + hook que distribuem os nós DOM dos 2 slots da barra. |
| `src/components/MonitoringShell.tsx` | **Reescrever** | Provider dos slots; barra `grid-cols-[1fr_auto_1fr]` com slot esquerdo (após logo) e direito (antes do user); dropdown com "Minha conta" (`ProfileDialog`) + "Alterar tema"; remove botão de tema avulso. |
| `src/modules/monitoring/_shared/panel-header.tsx` | **Reescrever** | `createPortal` do cluster esquerdo → slot esquerdo e de `trailing` → slot direito; `kpi` renderizado in-flow. Assinatura pública inalterada. |
| `agents/queues/extensions/dashboard` panels | **Inalterados (validar)** | Continuam chamando `<PanelHeader …>` igual. |

---

### Task 1: Branch de trabalho

**Files:** nenhum (git).

- [ ] **Step 1: Criar branch a partir de master**

`master` é o branch default — trabalhar em branch próprio.

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
git checkout -b feat/monitoring-unified-header
```

- [ ] **Step 2: Confirmar baseline TypeScript limpo**

Garante que erros que aparecerem depois são nossos.

Run: `npx tsc --noEmit`
Expected: sem saída (exit 0). Se já houver erros pré-existentes não relacionados, anotar e ignorar.

---

### Task 2: Context dos slots da barra

**Files:**
- Create: `src/modules/monitoring/_shared/monitoring-header-slot.tsx`

- [ ] **Step 1: Criar o arquivo do context**

Os setters do `useState` (`setLeftEl`/`setRightEl`) são estáveis e servem direto como callback refs — sem `useCallback`.

```tsx
/**
 * Monitoring header slots
 *
 * Context que distribui os nós DOM dos dois slots da barra unificada do
 * MonitoringShell (esquerda e direita). O PanelHeader, sendo descendente
 * do shell, lê esses nós e faz createPortal do seu conteúdo para dentro
 * deles — sem re-render do shell a cada tick do WS.
 *
 * Diferente de lib/slideover-portal-registry.ts (singleton DOM, usado
 * quando o consumidor é sibling do alvo): aqui o consumidor (PanelHeader)
 * é descendente do shell, então React Context é a escolha natural.
 *
 * @module modules/monitoring/_shared/monitoring-header-slot
 */

"use client";

import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

interface MonitoringHeaderSlotsValue {
  leftEl: HTMLElement | null;
  rightEl: HTMLElement | null;
  /** Callback ref para o `<div>` do slot esquerdo na barra. */
  registerLeft: (el: HTMLElement | null) => void;
  /** Callback ref para o `<div>` do slot direito na barra. */
  registerRight: (el: HTMLElement | null) => void;
}

const MonitoringHeaderSlotsContext = createContext<MonitoringHeaderSlotsValue>({
  leftEl: null,
  rightEl: null,
  registerLeft: () => {},
  registerRight: () => {},
});

export function MonitoringHeaderSlotsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [leftEl, setLeftEl] = useState<HTMLElement | null>(null);
  const [rightEl, setRightEl] = useState<HTMLElement | null>(null);
  return (
    <MonitoringHeaderSlotsContext.Provider
      value={{
        leftEl,
        rightEl,
        registerLeft: setLeftEl,
        registerRight: setRightEl,
      }}
    >
      {children}
    </MonitoringHeaderSlotsContext.Provider>
  );
}

export function useMonitoringHeaderSlots(): MonitoringHeaderSlotsValue {
  return useContext(MonitoringHeaderSlotsContext);
}
```

- [ ] **Step 2: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: sem erros. (Arquivo novo sem consumidores ainda — só precisa compilar.)

- [ ] **Step 3: Commit**

```bash
git add src/modules/monitoring/_shared/monitoring-header-slot.tsx
git commit -m "feat(monitoring): context de slots para barra unificada"
```

---

### Task 2.5: Confirmar a API do `ProfileDialog`

**Files:** nenhum (leitura).

- [ ] **Step 1: Confirmar export e props**

O dropdown vai abrir o mesmo `ProfileDialog` que o Sidebar usa.

Run: `grep -n "ProfileDialog" src/modules/profile/index.ts src/components/Sidebar.tsx`
Expected: `@/modules/profile` exporta `ProfileDialog`; Sidebar usa `<ProfileDialog open={...} onOpenChange={...} />`. Se a prop divergir, ajustar o uso na Task 3 conforme a assinatura real.

---

### Task 3: MonitoringShell — provider, slots e dropdown

**Files:**
- Modify (reescrever conteúdo): `src/components/MonitoringShell.tsx`

> Após esta task o app ainda mostra **duas barras** temporariamente (o `PanelHeader` antigo segue renderizando a própria barra; os slots novos ficam vazios). Isso compila e funciona — a Task 4 elimina a barra duplicada. Mudanças nesta task: grid `1fr_auto_1fr`, slot esquerdo após o logo, slot direito antes do user, **remoção do botão de tema avulso**, e itens "Minha conta" + "Alterar tema" no dropdown.

- [ ] **Step 1: Substituir o arquivo inteiro pelo conteúdo abaixo**

```tsx
/**
 * MonitoringShell
 *
 * Shell de layout para as rotas /monitoring/*. Top-bar sticky full-width
 * com 3 zonas (grid 1fr/auto/1fr). A barra é UNIFICADA: os painéis
 * projetam (via portal) status/título/última-atualização no slot esquerdo
 * e os controles (KPI toggle, fullscreen, opções) no slot direito — ver
 * modules/monitoring/_shared/monitoring-header-slot e panel-header.
 *
 * Respeita o banner do Modo Apresentação (mounted em app/layout.tsx) via
 * o padding-top que o próprio banner aplica em document.body.
 *
 * @module components/MonitoringShell
 */

"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronDown, Sun, Moon, LogOut, User } from "lucide-react";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { useTheme } from "@/providers/ThemeProvider";
import { Avatar } from "@/components/Avatar";
import EzCallLogo from "@/components/EzCallLogo";
import { PresentationToggle } from "@/components/PresentationToggle";
import { ProfileDialog } from "@/modules/profile";
import { LiveTickProvider } from "@/modules/monitoring/_shared/live-timer-context";
import {
  MonitoringHeaderSlotsProvider,
  useMonitoringHeaderSlots,
} from "@/modules/monitoring/_shared/monitoring-header-slot";

type MenuItem =
  | {
      kind: "link";
      title: string;
      href: string;
      activeMatch: string;
      adminOnly?: boolean;
    }
  | { kind: "separator" };

const MENU: MenuItem[] = [
  {
    kind: "link",
    title: "Dashboard",
    href: "/monitoring",
    activeMatch: "/monitoring",
  },
  { kind: "separator" },
  {
    kind: "link",
    title: "Agentes",
    href: "/monitoring/agents",
    activeMatch: "/monitoring/agents",
  },
  {
    kind: "link",
    title: "Filas",
    href: "/monitoring/queues",
    activeMatch: "/monitoring/queues",
  },
  {
    kind: "link",
    title: "Ramais",
    href: "/monitoring/extensions",
    activeMatch: "/monitoring/extensions",
  },
];

export function MonitoringShell({ children }: { children: React.ReactNode }) {
  return (
    <MonitoringHeaderSlotsProvider>
      <MonitoringShellChrome>{children}</MonitoringShellChrome>
    </MonitoringHeaderSlotsProvider>
  );
}

function MonitoringShellChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { user, logout } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();
  const { registerLeft, registerRight } = useMonitoringHeaderSlots();

  const isAdmin = user?.role === "ADMIN";
  const items = useMemo(
    () => MENU.filter((m) => m.kind !== "link" || !m.adminOnly || isAdmin),
    [isAdmin],
  );

  const activeItem = useMemo(() => {
    const links = items.filter(
      (m): m is Extract<MenuItem, { kind: "link" }> => m.kind === "link",
    );
    let best: (typeof links)[number] | undefined;
    for (const item of links) {
      if (
        pathname === item.activeMatch ||
        pathname.startsWith(item.activeMatch + "/")
      ) {
        if (!best || item.activeMatch.length > best.activeMatch.length) {
          best = item;
        }
      }
    }
    return best ?? links[0];
  }, [items, pathname]);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setUserOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card">
        <div className="h-14 px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Esquerda: voltar + logo + slot do painel */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition"
              aria-label="Voltar ao painel admin"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              aria-label="EzCall — voltar"
              className="flex items-center gap-1 flex-shrink-0"
            >
              <EzCallLogo className="w-24 h-auto" />
            </Link>
            <div ref={registerLeft} className="flex items-center min-w-0" />
          </div>

          {/* Centro: dropdown trocador de painel */}
          <div ref={dropdownRef} className="relative flex justify-center">
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/70 text-sm font-medium text-foreground transition"
              aria-haspopup="menu"
              aria-expanded={dropdownOpen}
            >
              {activeItem?.title ?? "Monitoramento"}
              <ChevronDown className="w-4 h-4" />
            </button>
            {dropdownOpen && (
              <div
                role="menu"
                className="absolute top-full mt-2 w-56 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
              >
                {items.map((item, idx) =>
                  item.kind === "separator" ? (
                    <div key={`sep-${idx}`} className="h-px bg-border my-1" />
                  ) : (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDropdownOpen(false)}
                      className={`block px-3 py-2 text-sm transition ${
                        pathname === item.activeMatch
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      {item.title}
                    </Link>
                  ),
                )}
              </div>
            )}
          </div>

          {/* Direita: slot do painel + user */}
          <div className="flex items-center justify-end gap-2 min-w-0">
            <div ref={registerRight} className="flex items-center gap-2" />

            <div ref={userRef} className="relative flex-shrink-0">
              <button
                type="button"
                onClick={() => setUserOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted transition"
                aria-haspopup="menu"
                aria-expanded={userOpen}
              >
                <Avatar size="sm" alt={user?.name ?? "?"} />
                <span className="text-sm font-medium text-foreground hidden md:inline">
                  {user?.name ?? "Usuário"}
                </span>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
              {userOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
                >
                  <div className="px-3 py-2 text-xs text-muted-foreground border-b border-border">
                    {user?.email ?? "—"}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setUserOpen(false);
                      setProfileOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition"
                  >
                    <User className="w-4 h-4" />
                    Minha conta
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTheme()}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition"
                  >
                    {theme === "dark" ? (
                      <Sun className="w-4 h-4" />
                    ) : (
                      <Moon className="w-4 h-4" />
                    )}
                    Alterar tema
                  </button>

                  <div className="h-px bg-border" />

                  <PresentationToggle
                    onAfterToggle={() => setUserOpen(false)}
                  />

                  <div className="h-px bg-border" />

                  <button
                    type="button"
                    onClick={() => {
                      setUserOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-muted transition"
                  >
                    <LogOut className="w-4 h-4" />
                    Sair
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <LiveTickProvider>
        <main className="flex-1 w-full bg-[hsl(var(--main-bg))]">{children}</main>
      </LiveTickProvider>

      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </div>
  );
}
```

- [ ] **Step 2: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: sem erros. (Se `ProfileDialog` exigir outra prop além de `open`/`onOpenChange`, ajustar conforme a Task 2.5.)

- [ ] **Step 3: Verificar lint**

Run: `npm run lint`
Expected: sem erros novos. (Atenção a import não usado — todos os ícones importados são usados: `ArrowLeft`, `ChevronDown`, `Sun`, `Moon`, `LogOut`, `User`.)

- [ ] **Step 4: Commit**

```bash
git add src/components/MonitoringShell.tsx
git commit -m "feat(monitoring): slots na barra do shell + Minha conta/Alterar tema no dropdown"
```

---

### Task 4: PanelHeader — projetar via portal

**Files:**
- Modify (reescrever conteúdo): `src/modules/monitoring/_shared/panel-header.tsx`

> Esta task elimina a barra duplicada: o `PanelHeader` deixa de renderizar a própria barra sticky e passa a projetar o conteúdo nos slots do shell. A `kpi` continua in-flow no topo do corpo do painel.

- [ ] **Step 1: Substituir o arquivo inteiro pelo conteúdo abaixo**

```tsx
/**
 * PanelHeader
 *
 * Projeta o cabeçalho do painel de monitoramento para a barra UNIFICADA
 * do MonitoringShell, via createPortal:
 *  - slot esquerdo:  ConnectionIndicator + título + lastUpdate
 *  - slot direito:   `trailing` (KPI toggle, fullscreen, opções)
 *
 * A `kpi` (KpiStrip) continua renderizada in-flow no topo do corpo do
 * painel — controlada pelo toggle que agora mora na barra do shell.
 *
 * Não renderiza barra própria. Assinatura pública inalterada — os 4
 * painéis não mudam.
 *
 * @module modules/monitoring/_shared/panel-header
 */

"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ConnectionIndicator } from "./connection-indicator";
import { useMonitoringHeaderSlots } from "./monitoring-header-slot";
import type { ConnectionStatus } from "@/hooks/use-monitoring";

interface PanelHeaderProps {
  title: string;
  connectionStatus: ConnectionStatus;
  lastUpdate?: Date;
  /** KPI strip ou outro conteúdo central (opcional), renderizado in-flow. */
  kpi?: ReactNode;
  /** Botão de opções/ações à direita, projetado no slot direito da barra. */
  trailing?: ReactNode;
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function PanelHeader({
  title,
  connectionStatus,
  lastUpdate,
  kpi,
  trailing,
}: PanelHeaderProps) {
  const { leftEl, rightEl } = useMonitoringHeaderSlots();

  return (
    <>
      {leftEl &&
        createPortal(
          <div className="flex items-center gap-3 min-w-0">
            <ConnectionIndicator status={connectionStatus} />
            <h1 className="text-base font-semibold text-foreground truncate">
              {title}
            </h1>
            {lastUpdate && (
              <span className="text-xs text-muted-foreground hidden md:inline whitespace-nowrap">
                atualizado às {formatTime(lastUpdate)}
              </span>
            )}
          </div>,
          leftEl,
        )}

      {rightEl &&
        trailing &&
        createPortal(
          <div className="flex items-center gap-2">{trailing}</div>,
          rightEl,
        )}

      {kpi && <div className="pt-4">{kpi}</div>}
    </>
  );
}
```

- [ ] **Step 2: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 3: Verificar lint**

Run: `npm run lint`
Expected: sem erros novos.

- [ ] **Step 4: Commit**

```bash
git add src/modules/monitoring/_shared/panel-header.tsx
git commit -m "feat(monitoring): PanelHeader projeta para a barra unificada via portal"
```

---

### Task 5: Validação visual e fechamento

**Files:** nenhum (validação).

> Dev server já rodando. Acessar **sempre via `http://localhost:88`** (não 3000).

- [ ] **Step 1: Dashboard — barra unificada**

Navegar para `http://localhost:88/monitoring`. Verificar (screenshot):
- Uma única barra: à esquerda `● Conectado · Dashboard de Monitoramento · atualizado às HH:MM:SS`; ao centro `Dashboard ▾`; à direita os controles (KPI toggle, fullscreen, Opções com badge) seguidos do usuário.
- **Não** existe segunda barra abaixo.
- Botão de tema avulso **sumiu** do topo direito.

- [ ] **Step 2: KPI toggle + Opções + Fullscreen**

- Clicar no toggle de KPIs (na barra): a `KpiStrip` aparece/some no **topo do corpo do painel** (mesmo lugar de antes).
- Clicar em "Opções": o sheet de filtros abre normalmente; aplicar um filtro e confirmar que o **badge de contagem** aparece na barra.
- Clicar em fullscreen: entra/sai de tela cheia.

- [ ] **Step 3: Demais painéis**

Repetir a checagem da barra em:
- `http://localhost:88/monitoring/agents` (título "Agentes")
- `http://localhost:88/monitoring/queues` (título "Filas")
- `http://localhost:88/monitoring/extensions` (título "Ramais")

Trocar de painel pelo trocador central e confirmar que a barra **re-popula** o título/status/controles corretos a cada troca (sem resíduo do painel anterior, sem flicker de barra vazia).

- [ ] **Step 4: Dropdown do usuário**

- "Minha conta" abre o `ProfileDialog`.
- "Alterar tema" alterna claro/escuro (ícone Sol/Lua acompanha).
- "Modo apresentação" e "Sair" continuam funcionando.

- [ ] **Step 5: Não-regressão dos outros layouts**

Abrir uma rota admin com sidebar (ex.: `http://localhost:88/pbx/extensions`) e o painel do operador — confirmar que **não** mudaram (mudança restrita a `/monitoring/*`).

- [ ] **Step 6: Gate final (tsc + lint)**

```bash
npx tsc --noEmit && npm run lint
```
Expected: ambos limpos.

- [ ] **Step 7: Commit final (se houver ajuste fino de spacing/classe nas validações)**

Caso a validação visual exija um ajuste pequeno (ex.: `pt`/`text-size` da KpiStrip ou do título), aplicar e commitar:

```bash
git add -A
git commit -m "fix(monitoring): ajuste fino de espaçamento da barra unificada"
```

---

## Self-Review (preenchido pelo autor do plano)

**Spec coverage:**
- §2.1 barra unificada (esquerda status+nome+hora / centro trocador / direita controles) → Task 3 (slots) + Task 4 (portal). ✅
- §2.2 dropdown: Minha conta + Alterar tema, remover tema avulso, manter PresentationToggle/Sair → Task 3. ✅
- §2.3 KpiStrip no mesmo lugar (in-flow) → Task 4 (`kpi` in-flow). ✅
- §2.4 escopo / PanelHeader sem mudar assinatura → Tasks 3-4 não tocam call sites; Task 5 Step 5 valida não-regressão. ✅
- §3.1/§3.3 portal via Context (não registry de estado; distinção do singleton) → Task 2. ✅
- §4 robustez: slot null no 1º paint (guardas `leftEl &&`), troca de painel, responsivo (`hidden md:inline`) → Task 4 + Task 5 Step 3. ✅
- §5 plano de verificação → Task 5. ✅

**Placeholder scan:** sem TBD/TODO; todo passo de código tem o código completo. ✅

**Type consistency:** `MonitoringHeaderSlotsProvider`/`useMonitoringHeaderSlots`/`registerLeft`/`registerRight`/`leftEl`/`rightEl` consistentes entre Task 2, 3 e 4. `PanelHeaderProps` mantém `{title, connectionStatus, lastUpdate, kpi, trailing}`. ✅

**Gaps conhecidos (aceitos):** comportamento sticky da KpiStrip muda — antes a barra inteira (com kpi) era sticky; agora a kpi rola junto com o conteúdo. Decisão da brainstorm ("fica no mesmo lugar" = posição in-flow). Validar em Task 5 Step 2.
