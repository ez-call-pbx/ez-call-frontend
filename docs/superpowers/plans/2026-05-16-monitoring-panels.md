# Painéis de Monitoramento Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar 4 painéis de monitoramento em tempo real (Agents, Queues, Extensions, Overview) com fidelidade 1:1 ao projeto-mãe `ez-call-front`, num shell de layout dedicado (top-bar full-width sem sidebar lateral), respeitando design system + tema light/dark do v2.

**Architecture:** `MonitoringShell` (header full-width sticky com 3 zonas: voltar+logo / dropdown / dark+user) substitui o shell admin nas rotas `/monitoring/*`. Hooks `useMonitoringPanel`/`useQueuesMonitoring` já existem com WebSocket real (auth via cookie); em modo apresentação, hooks desviam para um mock-server in-process que emite eventos periódicos. Os 4 painéis vivem em `src/modules/monitoring/<panel>/`, reaproveitam `_shared/` (status colors, LiveTimer compartilhado via Context, connection indicator).

**Tech Stack:** Next.js 14 App Router + TypeScript, WebSocket API nativa do browser, design system v2 (Card, Sheet, Confirm, Dropdown, MultiSelect, Switch, Tabs), `useTheme` + `toggleTheme` já existentes, IndexedDB para mock (já em uso por outras factories), Lucide icons, tokens semânticos `bg-card / text-foreground / border-border`.

**Spec de referência:** [`docs/superpowers/specs/2026-05-16-monitoring-panels-design.md`](../specs/2026-05-16-monitoring-panels-design.md)

**Observações importantes:**

- **Refactor preparatório (Fase 0)** — o spec assumia "Opção A" (mover `<Layout>` para cada page). Durante inspeção do código real descobri que `(protected)/layout.tsx` usa `LayoutSlotsProvider` + `PersistentLayoutShell` para manter sidebar persistente entre rotas. Mover `<Layout>` para cada page **quebra a persistência**. **Solução melhor adotada neste plano:** lógica condicional baseada em `usePathname()` dentro de `PersistentLayoutShell` — se `pathname.startsWith("/monitoring")`, renderiza só `{children}` (sem `<Layout>` admin); caso contrário, mantém comportamento atual. Resultado: zero refactor das outras pages, Sidebar persistente preservada.
- **Theme toggle já existe** em `@/providers/ThemeProvider` (`useTheme()` + `toggleTheme()`).
- **WS auth real** via cookie (`EZCALL`) — browser anexa automaticamente no handshake. Login admin/senha cria sessão Redis no `/auth/login`; nada precisa mudar no front. Credenciais para teste: `admin` / `123123`.
- **Validação** segue padrão do projeto: `npx tsc --noEmit` (gate obrigatório do CLAUDE.md) + smoke visual Playwright. Não há suite de testes unitários neste repo.
- Dev server roda em container Docker em `localhost:3000` — **não subir manualmente**, já está rodando.

---

## File Structure

### Arquivos novos

```
src/components/
└── MonitoringShell.tsx                                  # Top-bar dedicada (150-180 linhas)

src/app/(protected)/monitoring/
└── layout.tsx                                           # Segment layout que envolve com MonitoringShell

src/lib/presentation/monitoring-ws/
├── mock-panel.ts                                        # Simula /monitoring-panel
├── mock-queues.ts                                       # Simula /queues
├── seed.ts                                              # Estado inicial (15 agentes etc.)
└── index.ts                                             # API: createMockMonitoringPanel/Queues

src/modules/monitoring/_shared/
├── status-utils.ts                                      # AgentStatusAlias → cor/label/ícone
├── live-timer-context.tsx                               # Provider + hook (1 setInterval global)
├── live-timer.tsx                                       # Componente <LiveTimer startedAt={...}/>
├── connection-indicator.tsx                             # Badge verde/amarelo/vermelho
└── panel-header.tsx                                     # Header padrão de painel

src/modules/monitoring/agents/
├── agent-card.tsx                                       # Card individual
├── agent-profile-sheet.tsx                              # SlideOver de detalhes
├── agent-filters.tsx                                    # 4 multi-select + toggle deslogados
├── agent-status-badge.tsx                               # Badge colorido
└── agent-utils.ts                                       # Helpers (deriva AgentStatusAlias do estado)

src/modules/monitoring/queues/
├── queue-card.tsx                                       # Card de fila
├── waiting-call-row.tsx                                 # Linha de chamada em espera
└── queue-member-row.tsx                                 # Linha de membro

src/modules/monitoring/extensions/
└── extension-card.tsx                                   # Card compacto de ramal

src/modules/monitoring/overview/
└── overview-panel.tsx                                   # KPIs + ranking
```

### Arquivos modificados

```
src/app/(protected)/layout.tsx                           # Condicional de pathname em PersistentLayoutShell
src/hooks/use-monitoring.ts                              # Branch isPresentationActive() → mock
src/modules/monitoring/agents/agents-panel.tsx           # Reescrita com features 1:1
src/modules/monitoring/queues/queues-panel.tsx           # Reescrita com features 1:1
src/modules/monitoring/extensions/extensions-panel.tsx   # Reescrita com features 1:1
src/modules/monitoring/dashboard/monitoring-dashboard.tsx # Substituído por OverviewPanel admin-only
src/views/MonitoringAgentes.tsx                          # Remove PageHeader, renderiza só AgentsPanel
src/views/MonitoringFilas.tsx                            # Idem
src/views/MonitoringRamais.tsx                           # Idem
src/views/MonitoringOverview.tsx                         # Renderiza OverviewPanel
src/views/MonitoringDashboard.tsx                        # Renderiza OverviewPanel
src/views/MonitoringAgentLogin.tsx                       # (n/a; só admin)
AGENTS.md                                                # Nova seção "Monitoramento"
```

---

## FASE 0 — Refactor preparatório (condicional de pathname)

Substitui a Opção A do spec (mover `<Layout>` para cada page) por uma condicional baseada em pathname, preservando `LayoutSlotsProvider` + Sidebar persistente.

### Task 0.1: Condicional de layout em `(protected)/layout.tsx`

**Files:**
- Modify: `src/app/(protected)/layout.tsx`

- [ ] **Step 1: Adicionar `usePathname` e condicional no `PersistentLayoutShell`**

Abra `src/app/(protected)/layout.tsx`. Substitua todo o conteúdo por:

```tsx
"use client";

import React from "react";
import NextDynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { AdminAuthProvider } from "@/contexts/admin-auth-context";
import Layout from "@/components/Layout";
import {
  LayoutSlotsProvider,
  useLayoutSlots,
} from "@/components/LayoutSlots";

export const dynamic = "force-dynamic";

const AdminRequireAuth = NextDynamic(
  () => import("@/components/RequireAuth").then((m) => m.AdminRequireAuth),
  { ssr: false },
);

/**
 * Wrapper do shell admin. Quando a rota pertence a `/monitoring/*`,
 * NÃO envolve com `<Layout>` admin — esse segmento usa shell próprio
 * (MonitoringShell) definido em `monitoring/layout.tsx`. Sidebar admin
 * fica persistente nas demais rotas via Provider que continua montado.
 */
function PersistentLayoutShell({ children }: { children: React.ReactNode }) {
  const { setTitleSlot, setActionsSlot } = useLayoutSlots();
  const pathname = usePathname() ?? "";
  const isMonitoring = pathname.startsWith("/monitoring");

  if (isMonitoring) {
    // Segment layout do /monitoring renderiza seu próprio shell.
    return <>{children}</>;
  }

  return (
    <Layout titleSlotRef={setTitleSlot} actionsSlotRef={setActionsSlot}>
      {children}
    </Layout>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminAuthProvider>
      <AdminRequireAuth>
        <LayoutSlotsProvider>
          <PersistentLayoutShell>{children}</PersistentLayoutShell>
        </LayoutSlotsProvider>
      </AdminRequireAuth>
    </AdminAuthProvider>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 3: Smoke nas rotas admin não-monitoring**

Abra `localhost:3000` no browser, logue como `admin`/`123123`. Navegue para `/team`, `/users`, `/pbx`, `/call-center`, `/queues` — verificar que **Sidebar continua persistente** (sem flicker) e que título/ações do PageHeader aparecem normalmente.

- [ ] **Step 4: Smoke nas rotas /monitoring/* (devem ficar SEM shell agora — esperado)**

Navegue para `/monitoring/agentes`. **Resultado esperado nesta fase:** página aparece sem Sidebar (porque a condicional bate em `/monitoring`), mas também **sem MonitoringShell** (ainda não existe). O conteúdo do `<AgentsPanel />` renderiza solto. Isso é OK — Fase 1 adiciona o MonitoringShell.

---

## FASE 1 — MonitoringShell + segment layout

### Task 1.1: Criar `MonitoringShell` (header dedicado)

**Files:**
- Create: `src/components/MonitoringShell.tsx`

- [ ] **Step 1: Implementar shell completo**

Crie `src/components/MonitoringShell.tsx`:

```tsx
/**
 * MonitoringShell
 *
 * Shell de layout para as rotas /monitoring/*. Top-bar sticky full-width
 * com 3 zonas (esquerda: voltar+logo, centro: dropdown de painéis,
 * direita: tema+user). Sem sidebar lateral. Conteúdo flex 1, 100% width.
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
import {
  ArrowLeft,
  ChevronDown,
  Sun,
  Moon,
  LogOut,
  Presentation,
  User as UserIcon,
} from "lucide-react";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { useTheme } from "@/providers/ThemeProvider";
import { Avatar } from "@/components/Avatar";
import { EzCallLogo } from "@/components/EzCallLogo";
import { PresentationToggle } from "@/components/PresentationToggle";

type MenuItem =
  | { kind: "link"; title: string; href: string; activeMatch: string; adminOnly?: boolean }
  | { kind: "separator" };

const MENU: MenuItem[] = [
  { kind: "link", title: "Dashboard", href: "/monitoring", activeMatch: "/monitoring" },
  { kind: "separator" },
  { kind: "link", title: "Agentes", href: "/monitoring/agentes", activeMatch: "/monitoring/agentes" },
  { kind: "link", title: "Filas", href: "/monitoring/filas", activeMatch: "/monitoring/filas" },
  { kind: "link", title: "Ramais", href: "/monitoring/ramais", activeMatch: "/monitoring/ramais" },
  { kind: "separator" },
  { kind: "link", title: "Overview (admin)", href: "/monitoring/overview", activeMatch: "/monitoring/overview", adminOnly: true },
];

export function MonitoringShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { user, logout } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();

  const isAdmin = user?.role === "ADMIN";
  const items = useMemo(() => MENU.filter((m) => m.kind !== "link" || !m.adminOnly || isAdmin), [isAdmin]);

  const activeItem = useMemo(() => {
    const links = items.filter((m): m is Extract<MenuItem, { kind: "link" }> => m.kind === "link");
    // pega o match mais específico (longest activeMatch)
    let best: typeof links[number] | undefined;
    for (const item of links) {
      if (pathname === item.activeMatch || pathname.startsWith(item.activeMatch + "/")) {
        if (!best || item.activeMatch.length > best.activeMatch.length) best = item;
      }
    }
    return best ?? links[0];
  }, [items, pathname]);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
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
        <div className="h-14 px-4 grid grid-cols-3 items-center gap-4">
          {/* Esquerda: voltar + logo */}
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition"
              aria-label="Voltar ao painel admin"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Painel admin</span>
            </Link>
            <Link href="/" aria-label="EzCall — voltar" className="flex items-center gap-1">
              <EzCallLogo className="w-24 h-auto" />
            </Link>
          </div>

          {/* Centro: dropdown */}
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
              <div role="menu" className="absolute top-full mt-2 w-56 rounded-lg border border-border bg-popover shadow-lg overflow-hidden">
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

          {/* Direita: tema + user */}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => toggleTheme()}
              aria-label={theme === "dark" ? "Tema claro" : "Tema escuro"}
              className="inline-flex items-center justify-center w-9 h-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div ref={userRef} className="relative">
              <button
                type="button"
                onClick={() => setUserOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted transition"
                aria-haspopup="menu"
                aria-expanded={userOpen}
              >
                <Avatar size="sm" name={user?.name ?? "?"} />
                <span className="text-sm font-medium text-foreground hidden md:inline">
                  {user?.name ?? "Usuário"}
                </span>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
              {userOpen && (
                <div role="menu" className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-border bg-popover shadow-lg overflow-hidden">
                  <div className="px-3 py-2 text-xs text-muted-foreground border-b border-border">
                    {user?.email ?? "—"}
                  </div>
                  <PresentationToggle onAfterToggle={() => setUserOpen(false)} />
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

      <main className="flex-1 w-full">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

(Se houver erros relacionados a `EzCallLogo`, `Avatar`, `Presentation` ou `useAdminAuth`, ajustar caminhos de import. Os componentes citados existem em: `@/components/EzCallLogo`, `@/components/Avatar`, `@/components/PresentationToggle`, `@/contexts/admin-auth-context`.)

---

### Task 1.2: Segment layout `/monitoring/layout.tsx`

**Files:**
- Create: `src/app/(protected)/monitoring/layout.tsx`

- [ ] **Step 1: Criar segment layout**

```tsx
"use client";

import { MonitoringShell } from "@/components/MonitoringShell";

export default function MonitoringLayoutSegment({
  children,
}: {
  children: React.ReactNode;
}) {
  return <MonitoringShell>{children}</MonitoringShell>;
}
```

- [ ] **Step 2: Limpar PageHeader das views Monitoring**

Modificar as 4 views para remover `<PageHeader>` (que era do shell admin) e renderizar só o painel direto.

`src/views/MonitoringAgentes.tsx`:
```tsx
"use client";

import { AgentsPanel } from "@/modules/monitoring/agents/agents-panel";

export default function MonitoringAgentes() {
  return <AgentsPanel />;
}
```

`src/views/MonitoringFilas.tsx`:
```tsx
"use client";

import { QueuesPanel } from "@/modules/monitoring/queues/queues-panel";

export default function MonitoringFilas() {
  return <QueuesPanel />;
}
```

`src/views/MonitoringRamais.tsx`:
```tsx
"use client";

import { ExtensionsPanel } from "@/modules/monitoring/extensions/extensions-panel";

export default function MonitoringRamais() {
  return <ExtensionsPanel />;
}
```

`src/views/MonitoringOverview.tsx`:
```tsx
"use client";

import { OverviewPanel } from "@/modules/monitoring/overview/overview-panel";

export default function MonitoringOverview() {
  return <OverviewPanel />;
}
```

`src/views/MonitoringDashboard.tsx`:
```tsx
"use client";

import { OverviewPanel } from "@/modules/monitoring/overview/overview-panel";

export default function MonitoringDashboard() {
  return <OverviewPanel />;
}
```

(O componente `OverviewPanel` ainda não existe; será criado na Fase 6. Para esta fase, deixe os arquivos `MonitoringOverview.tsx` e `MonitoringDashboard.tsx` referenciando `OverviewPanel` mesmo — TS vai reclamar, mas no Step 3 da Fase 6 isso resolve. Ou: nesta task, deixe placeholders temporários — ver Step 3 abaixo.)

- [ ] **Step 3: Placeholder temporário do OverviewPanel (até Fase 6)**

Para o TS check não falhar até a Fase 6, crie um placeholder em `src/modules/monitoring/overview/overview-panel.tsx`:

```tsx
"use client";
export function OverviewPanel() {
  return (
    <div className="p-6">
      <p className="text-sm text-muted-foreground">
        Overview em construção (Fase 6).
      </p>
    </div>
  );
}
```

- [ ] **Step 4: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 5: Smoke visual**

Recarregue `localhost:3000`. Navegue para `/monitoring/agentes`. **Esperado:**
- Header dedicado aparece (3 zonas: voltar+logo / dropdown / tema+user)
- Sem sidebar lateral
- Conteúdo full-width
- Dropdown "Painéis" abre e navega entre `/monitoring`, `/monitoring/agentes`, `/monitoring/filas`, `/monitoring/ramais`
- Botão "← Painel admin" volta para `/` (com sidebar admin)
- Logo clicável volta para `/`
- Toggle de tema funciona (light ↔ dark)

---

## FASE 2 — Mock WS para modo apresentação

### Task 2.1: Seed inicial + tipos do mock

**Files:**
- Create: `src/lib/presentation/monitoring-ws/seed.ts`

- [ ] **Step 1: Criar seed determinístico**

```ts
/**
 * Mock Monitoring — Seed inicial
 *
 * Gera o `initialize` payload do WebSocket para o painel de monitoramento
 * em modo apresentação. Reusa CANONICAL_PEOPLE para consistência
 * cross-view (mesmo ramal 1001 = Ana Silva em /team, /pbx/ramais e aqui).
 *
 * @module lib/presentation/monitoring-ws/seed
 */

import type { AgentEventStatus, QueueMonitoringState, WaitingCall } from "@/types/monitoring";
import { CANONICAL_PEOPLE, CANONICAL_PROJECTS } from "@/lib/presentation/factories/_canonical";

export interface PanelInitializeSeed {
  loggedExtensions: number[];
  eventStatus: Record<string, AgentEventStatus>;
  idlesAgents: Record<string, number>;
  dndExtensions: number[];
  extensionsStatus: Record<string, string>;
  extensionsCalls: Record<string, unknown>;
  unlockedRequests: number[];
}

export interface QueuesInitializeSeed {
  queues: QueueMonitoringState[];
  waiting_calls: WaitingCall[];
}

function isoNow(offsetSeconds = 0): string {
  return new Date(Date.now() + offsetSeconds * 1000).toISOString();
}

export function buildPanelSeed(): PanelInitializeSeed {
  // 15 agentes logados: extensions 1001-1015
  const logged = Array.from({ length: 15 }, (_, i) => 1001 + i);

  // 8 em pausa (mistura prod/improd/late)
  const PAUSE_NAMES_PROD = ["Capacitação", "Reunião"];
  const PAUSE_NAMES_IMPROD = ["Almoço", "Banheiro", "Particular"];
  const eventStatus: Record<string, AgentEventStatus> = {};

  // 1003 — pausa Almoço (improdutiva), há 7min30s, limite 60min
  eventStatus["1003"] = {
    extension: "1003",
    name: CANONICAL_PEOPLE[2].name,
    status: "ABERTO",
    eventTime: 450, // 7m30s em sec
    eventLate: 0,
    eventLimit: 3600,
    delay: 0,
    start: isoNow(-450),
    isLogin: false,
  };

  // 1006 — pausa Reunião (produtiva), há 12min, limite 30min
  eventStatus["1006"] = {
    extension: "1006",
    name: CANONICAL_PEOPLE[5].name,
    status: "ABERTO",
    eventTime: 720,
    eventLate: 0,
    eventLimit: 1800,
    delay: 0,
    start: isoNow(-720),
    isLogin: false,
  };

  // 1009 — pausa Banheiro (improdutiva), está LATE (excedeu)
  eventStatus["1009"] = {
    extension: "1009",
    name: CANONICAL_PEOPLE[8].name,
    status: "LATE",
    eventTime: 720,
    eventLate: 120,
    eventLimit: 600,
    delay: 120,
    start: isoNow(-720),
    isLogin: false,
  };

  // 1012 — pausa Particular, LOCKED (estourou tolerância)
  eventStatus["1012"] = {
    extension: "1012",
    name: CANONICAL_PEOPLE[11].name,
    status: "LOCKED",
    eventTime: 1200,
    eventLate: 600,
    eventLimit: 600,
    delay: 600,
    start: isoNow(-1200),
    isLogin: false,
  };

  void PAUSE_NAMES_PROD;
  void PAUSE_NAMES_IMPROD;

  // 4 idleAgents (livres há X segundos)
  const idlesAgents: Record<string, number> = {
    "1001": 134,
    "1002": 62,
    "1007": 14,
    "1010": 320,
  };

  // 3 ramais com chamada ativa (estado SIP 1=em-chamada)
  const extensionsStatus: Record<string, string> = {
    "1001": "0", // free
    "1002": "0",
    "1003": "0", // pausado
    "1004": "1", // em chamada
    "1005": "1",
    "1006": "0",
    "1007": "0",
    "1008": "1",
    "1009": "0",
    "1010": "0",
    "1011": "0",
    "1012": "0",
    "1013": "0",
    "1014": "0",
    "1015": "0",
  };

  const extensionsCalls: Record<string, unknown> = {
    "1004": { dst: "11999998888", startedAt: isoNow(-95) },
    "1005": { dst: "11988887777", startedAt: isoNow(-42) },
    "1008": { dst: "11977776666", startedAt: isoNow(-310) },
  };

  return {
    loggedExtensions: logged,
    eventStatus,
    idlesAgents,
    dndExtensions: [1014],
    extensionsStatus,
    extensionsCalls,
    unlockedRequests: [],
  };
}

export function buildQueuesSeed(): QueuesInitializeSeed {
  const QUEUE_EXTENSIONS = ["5001", "5002", "5003", "5004", "5005", "5006", "5007", "5008", "5009", "5010"];

  const queues: QueueMonitoringState[] = QUEUE_EXTENSIONS.map((id, idx) => {
    const project = CANONICAL_PROJECTS[idx];
    // 3-6 membros (ramais 1001-1015 em rotação)
    const memberCount = 3 + (idx % 4);
    const members = Array.from({ length: memberCount }, (_, i) => {
      const ramal = 1001 + ((idx * 3 + i) % 15);
      const person = CANONICAL_PEOPLE.find((p) => p.extension === String(ramal));
      const states = ["idle", "idle", "idle", "busy", "paused", "unavailable"];
      return {
        extension: String(ramal),
        name: person?.name ?? `Ramal ${ramal}`,
        state: states[i % states.length],
        paused: states[i % states.length] === "paused",
        calls_taken: 5 + ((idx + i) * 3) % 25,
      };
    });

    // 0-3 chamadas em espera (algumas filas vazias)
    const waitingCount = idx < 3 ? 2 + (idx % 2) : idx < 6 ? 1 : 0;
    const waiting: WaitingCall[] = Array.from({ length: waitingCount }, (_, i) => ({
      channel: `SIP/${ramal_for(idx, i)}-${(Math.random() * 1000000).toString(16)}`,
      wait: 30 + (idx * 10) + (i * 20),
      position: i + 1,
      caller_id: `11${90000000 + idx * 11111 + i * 7}`,
    }));

    return {
      id,
      name: project?.name ?? `Fila ${id}`,
      members,
      waiting_calls: waiting,
    };
  });

  return {
    queues,
    waiting_calls: queues.flatMap((q) => q.waiting_calls),
  };
}

function ramal_for(qIdx: number, callIdx: number): string {
  return String(1001 + ((qIdx * 2 + callIdx) % 15));
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 2.2: Mock panel server

**Files:**
- Create: `src/lib/presentation/monitoring-ws/mock-panel.ts`

- [ ] **Step 1: Implementar createMockMonitoringPanel**

```ts
/**
 * Mock /monitoring-panel — emite eventos WS sintéticos em modo demo.
 *
 * Comportamento:
 *  - T+50ms: envia `initialize` com 15 agentes logados, mix de estados
 *  - A cada 8s: 1 update aleatório (alguém volta de pausa, atende ligação, etc.)
 *  - A cada 60s: simula transição LATE → LOCKED em pausas longas
 *
 * @module lib/presentation/monitoring-ws/mock-panel
 */

import type { MonitoringWsMessage } from "@/types/monitoring";
import { buildPanelSeed } from "./seed";

type Listener = (msg: MonitoringWsMessage) => void;

export function createMockMonitoringPanel(onMessage: Listener): () => void {
  const seed = buildPanelSeed();
  let stopped = false;

  // Envia initialize com pequeno delay (simula handshake real)
  const initTimer = setTimeout(() => {
    if (stopped) return;
    onMessage({ subject: "initialize", content: seed });
  }, 50);

  // Tick periódico de updates aleatórios
  const updateTimer = setInterval(() => {
    if (stopped) return;
    emitRandomUpdate(onMessage, seed);
  }, 8000);

  // Tick de transições LATE → LOCKED
  const escalateTimer = setInterval(() => {
    if (stopped) return;
    emitEscalation(onMessage, seed);
  }, 60000);

  return () => {
    stopped = true;
    clearTimeout(initTimer);
    clearInterval(updateTimer);
    clearInterval(escalateTimer);
  };
}

function emitRandomUpdate(onMessage: Listener, seed: ReturnType<typeof buildPanelSeed>): void {
  const roll = Math.random();
  if (roll < 0.4) {
    // Atualiza idle counts (incrementa todos por 8s, simula passar do tempo)
    const updated: Record<string, number> = {};
    for (const [ext, sec] of Object.entries(seed.idlesAgents)) {
      updated[ext] = sec + 8;
      seed.idlesAgents[ext] = updated[ext];
    }
    onMessage({ subject: "agents-idle", content: updated });
  } else if (roll < 0.7) {
    // Atualiza statuses de extensions (chamadas terminam, novas começam)
    onMessage({ subject: "extensions-status", content: seed.extensionsStatus });
  } else {
    // Atualiza eventos de pausa (tempo passa)
    for (const ev of Object.values(seed.eventStatus)) {
      ev.eventTime += 8;
      if (ev.status === "ABERTO" && ev.eventTime > ev.eventLimit) {
        ev.status = "LATE";
        ev.eventLate = ev.eventTime - ev.eventLimit;
      }
      onMessage({ subject: "agent-event-update", content: ev });
    }
  }
}

function emitEscalation(onMessage: Listener, seed: ReturnType<typeof buildPanelSeed>): void {
  for (const ev of Object.values(seed.eventStatus)) {
    if (ev.status === "LATE" && ev.eventLate >= 300 && Math.random() < 0.5) {
      ev.status = "LOCKED";
      onMessage({ subject: "agent-event-update", content: ev });
    }
  }
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 2.3: Mock queues server

**Files:**
- Create: `src/lib/presentation/monitoring-ws/mock-queues.ts`

- [ ] **Step 1: Implementar createMockQueues**

```ts
/**
 * Mock /queues — emite eventos WS sintéticos em modo demo.
 *
 * Comportamento:
 *  - T+50ms: envia `initialize` com 10 filas (5001-5010), membros, esperas
 *  - A cada 5s: incrementa tempo de espera das chamadas
 *  - A cada 20s: nova chamada na fila ou chamada atendida (remove da fila)
 *
 * @module lib/presentation/monitoring-ws/mock-queues
 */

import type { MonitoringWsMessage } from "@/types/monitoring";
import { buildQueuesSeed } from "./seed";

type Listener = (msg: MonitoringWsMessage) => void;

export function createMockQueues(onMessage: Listener): () => void {
  const seed = buildQueuesSeed();
  let stopped = false;

  const initTimer = setTimeout(() => {
    if (stopped) return;
    onMessage({
      subject: "initialize" as const,
      content: { queues: seed.queues, waiting_calls: seed.waiting_calls },
    });
  }, 50);

  // Incrementa tempo de espera a cada 5s
  const tickTimer = setInterval(() => {
    if (stopped) return;
    for (const q of seed.queues) {
      for (const c of q.waiting_calls) c.wait += 5;
    }
    onMessage({
      subject: "initialize" as const,
      content: { queues: seed.queues, waiting_calls: seed.queues.flatMap((q) => q.waiting_calls) },
    });
  }, 5000);

  // Nova chamada / atende a cada 20s
  const churnTimer = setInterval(() => {
    if (stopped) return;
    const qIdx = Math.floor(Math.random() * seed.queues.length);
    const queue = seed.queues[qIdx];
    if (Math.random() < 0.6) {
      // Nova chamada
      queue.waiting_calls.push({
        channel: `SIP/${1001 + (qIdx % 15)}-${Date.now().toString(16)}`,
        wait: 0,
        position: queue.waiting_calls.length + 1,
        caller_id: `11${90000000 + Math.floor(Math.random() * 99999999)}`,
      });
    } else if (queue.waiting_calls.length > 0) {
      // Atende a primeira
      queue.waiting_calls.shift();
      queue.waiting_calls.forEach((c, i) => (c.position = i + 1));
    }
    onMessage({
      subject: "initialize" as const,
      content: { queues: seed.queues, waiting_calls: seed.queues.flatMap((q) => q.waiting_calls) },
    });
  }, 20000);

  return () => {
    stopped = true;
    clearTimeout(initTimer);
    clearInterval(tickTimer);
    clearInterval(churnTimer);
  };
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 2.4: API pública do mock

**Files:**
- Create: `src/lib/presentation/monitoring-ws/index.ts`

- [ ] **Step 1: Re-exports**

```ts
/**
 * Mock Monitoring WebSocket — API pública.
 *
 * @module lib/presentation/monitoring-ws
 */

export { createMockMonitoringPanel } from "./mock-panel";
export { createMockQueues } from "./mock-queues";
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 2.5: Integrar mock no `useMonitoringPanel` e `useQueuesMonitoring`

**Files:**
- Modify: `src/hooks/use-monitoring.ts`

- [ ] **Step 1: Adicionar imports + branch isPresentationActive**

Abra `src/hooks/use-monitoring.ts`. No topo, adicione:

```ts
import { isPresentationActive } from "@/lib/presentation/gate";
import {
  createMockMonitoringPanel,
  createMockQueues,
} from "@/lib/presentation/monitoring-ws";
```

Dentro de `useMonitoringPanel()`, na linha do `useEffect` que cria o WebSocket (atualmente começa em `const url = ...` por volta da linha 82), substitua o corpo do `useEffect` por:

```ts
  useEffect(() => {
    // Modo apresentação: usa mock in-process em vez de WebSocket real.
    if (isPresentationActive()) {
      setConnectionStatus("connected");
      const stop = createMockMonitoringPanel((msg) => {
        const { subject, content: _content } = msg;
        setLastUpdate(new Date());
        // Reusa o switch existente: chamada equivalente ao ws.onmessage.
        // Para evitar duplicar lógica, extraímos o processMessage para
        // uma função interna (ver Step 2 abaixo).
        processWsMessage(subject, _content);
      });
      return stop;
    }

    const url = `${WS_SERVER_URL}/monitoring-panel`;
    const ws = new WebSocket(url);

    ws.onopen = () => {
      setConnectionStatus("connected");
    };
    ws.onclose = () => {
      setConnectionStatus("disconnected");
      reconnectTimeoutRef.current = setTimeout(() => {
        setReconnectKey((k) => k + 1);
      }, 5000);
    };
    ws.onerror = () => {
      setConnectionStatus("disconnected");
    };

    ws.onmessage = (event: MessageEvent) => {
      let msg: MonitoringWsMessage;
      try {
        msg = JSON.parse(event.data as string) as MonitoringWsMessage;
      } catch {
        return;
      }
      const { subject, content: _content } = msg;
      setLastUpdate(new Date());
      processWsMessage(subject, _content);
    };

    return () => {
      ws.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconnectKey]);
```

- [ ] **Step 2: Extrair `processWsMessage` para função no escopo do hook**

Antes do `return` do hook, defina:

```ts
  function processWsMessage(subject: string, content: unknown) {
    switch (subject) {
      case "initialize": {
        const payload = content as InitializePayload;
        setExtensionsDnd(payload.dndExtensions ?? []);
        setIdlesAgents(payload.idlesAgents ?? {});
        setLoggedExtensions(payload.loggedExtensions ?? []);

        const rawEvents = payload.eventStatus ?? {};
        const filteredEvents: Record<number, AgentEventStatus> = {};
        for (const [key, val] of Object.entries(rawEvents)) {
          if (!val.isLogin) {
            filteredEvents[parseInt(key)] = val;
          }
        }
        setEventStatus(filteredEvents);

        setExtensionsStatus(payload.extensionsStatus ?? {});
        setUnlockedRequests(
          (payload.unlockedRequests ?? []).map((r) =>
            typeof r === "number" ? r : parseInt(r as string),
          ),
        );
        break;
      }

      case "extensions-dnd":
        setExtensionsDnd(content as number[]);
        break;

      case "extensions-status":
        setExtensionsStatus(content as Record<string, string>);
        break;

      case "extensions-calls":
        setExtensionsCalls(content as Record<string, unknown>);
        break;

      case "agents-idle":
        setIdlesAgents(content as Record<string, number>);
        break;

      case "agent-event-update":
      case "agent-event-added": {
        const ev = content as AgentEventStatus;
        if (!ev.isLogin) {
          setEventStatus((prev) => ({
            ...prev,
            [parseInt(ev.extension)]: ev,
          }));
        }
        break;
      }

      case "agent-event-removed": {
        const ev = content as { extension: string };
        setEventStatus((prev) => {
          const next = { ...prev };
          delete next[parseInt(ev.extension)];
          return next;
        });
        break;
      }

      case "agent-login": {
        const ext = content as number;
        setLoggedExtensions((prev) => (prev.includes(ext) ? prev : [...prev, ext]));
        break;
      }

      case "agent-logout": {
        const ext = content as number;
        setLoggedExtensions((prev) => prev.filter((e) => e !== ext));
        break;
      }

      case "unlock-request": {
        const raw = content;
        const ext = typeof raw === "number" ? raw : parseInt(raw as string);
        setUnlockedRequests((prev) => (prev.includes(ext) ? prev : [...prev, ext]));
        break;
      }

      case "device-state-change": {
        const payload = content as { extension: string; state: string };
        setExtensionsStatus((prev) => ({
          ...prev,
          [payload.extension]: payload.state,
        }));
        break;
      }
    }
  }
```

(O bloco `ws.onmessage` existente já fazia o switch inline. Esta refatoração extrai e adiciona os subjects que faltavam — `agent-event-update`, `agent-event-added`, `agent-event-removed`, `agent-login`, `agent-logout`, `device-state-change`. Se o código existente já tinha alguns desses, deletar a duplicação.)

- [ ] **Step 3: Mesmo padrão em `useQueuesMonitoring`**

Dentro de `useQueuesMonitoring()`, no `useEffect` que cria o WebSocket, substituir o corpo por:

```ts
  useEffect(() => {
    if (isPresentationActive()) {
      setConnectionStatus("connected");
      const stop = createMockQueues((msg) => {
        const { subject, content: _content } = msg;
        processQueuesMessage(subject, _content);
      });
      return stop;
    }

    const url = `${WS_SERVER_URL}/queues`;
    const ws = new WebSocket(url);
    ws.onopen = () => setConnectionStatus("connected");
    ws.onclose = () => {
      setConnectionStatus("disconnected");
      reconnectTimeoutRef.current = setTimeout(() => {
        setReconnectKey((k) => k + 1);
      }, 5000);
    };
    ws.onerror = () => setConnectionStatus("disconnected");
    ws.onmessage = (event: MessageEvent) => {
      let msg: MonitoringWsMessage;
      try {
        msg = JSON.parse(event.data as string) as MonitoringWsMessage;
      } catch {
        return;
      }
      processQueuesMessage(msg.subject, msg.content);
    };
    return () => {
      ws.close();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconnectKey]);

  function processQueuesMessage(subject: string, content: unknown) {
    switch (subject) {
      case "initialize": {
        const payload = content as QueuesInitializePayload;
        setQueues(payload.queues ?? []);
        setWaitingCalls(payload.waiting_calls ?? []);
        break;
      }
      // Outros subjects do server WS de filas — adicionar conforme apareçam
    }
  }
```

- [ ] **Step 4: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 5: Smoke em modo demo**

Em `localhost:3000` com modo apresentação ativo (toggle no menu user), navegue para `/monitoring/agentes`. Esperado:
- Conexão "connected" (verde)
- 15 agentes aparecem (apesar do painel ainda estar com a implementação antiga — pode estar feio, mas dados devem chegar)
- Console mostra logs `[demo] mock-panel: initialize` (do nosso `console.debug` se você adicionou)

---

## FASE 3 — Compartilhados + AgentsPanel

### Task 3.1: `_shared/status-utils.ts`

**Files:**
- Create: `src/modules/monitoring/_shared/status-utils.ts`

- [ ] **Step 1: Implementar mapeamento AgentStatusAlias → cor/label/ícone**

```ts
/**
 * Status utilities — mapeia AgentStatusAlias para classes de cor (tokens
 * do design system) e labels PT-BR. Espelha o `statusInfo` do ez-call-front
 * com tokens do v2.
 *
 * @module modules/monitoring/_shared/status-utils
 */

import type { AgentStatusAlias } from "@/types/monitoring";

export interface StatusInfo {
  label: string;
  bg: string;     // bg-X-50 dark:bg-X-900/30
  text: string;   // text-X-700 dark:text-X-400
  border: string; // border-X-200 dark:border-X-800
}

export const STATUS_INFO: Record<AgentStatusAlias, StatusInfo> = {
  disponivel: {
    label: "Disponível",
    bg: "bg-green-50 dark:bg-green-900/30",
    text: "text-green-700 dark:text-green-400",
    border: "border-green-200 dark:border-green-800",
  },
  ocioso: {
    label: "Ocioso",
    bg: "bg-cyan-50 dark:bg-cyan-900/30",
    text: "text-cyan-700 dark:text-cyan-400",
    border: "border-cyan-200 dark:border-cyan-800",
  },
  indisponivel: {
    label: "Indisponível",
    bg: "bg-gray-100 dark:bg-gray-800",
    text: "text-gray-600 dark:text-gray-400",
    border: "border-gray-300 dark:border-gray-700",
  },
  ocupado: {
    label: "Ocupado",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  originando: {
    label: "Originando chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  recebendo: {
    label: "Recebendo chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  emuso: {
    label: "Em chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  pausa_produtiva: {
    label: "Pausa produtiva",
    bg: "bg-amber-50 dark:bg-amber-900/30",
    text: "text-amber-700 dark:text-amber-400",
    border: "border-amber-200 dark:border-amber-800",
  },
  pausa_improdutiva: {
    label: "Pausa improdutiva",
    bg: "bg-orange-50 dark:bg-orange-900/30",
    text: "text-orange-700 dark:text-orange-400",
    border: "border-orange-200 dark:border-orange-800",
  },
  offline: {
    label: "Deslogado",
    bg: "bg-gray-50 dark:bg-gray-900/50",
    text: "text-gray-500 dark:text-gray-500",
    border: "border-gray-200 dark:border-gray-800",
  },
};

export function statusInfo(alias: AgentStatusAlias | undefined): StatusInfo {
  return STATUS_INFO[alias ?? "offline"];
}

/** Status do evento (ABERTO/LATE/LOCKED) sobreposto ao status normal. */
export function eventStatusOverride(eventStatus: "ABERTO" | "LATE" | "LOCKED" | undefined): StatusInfo | null {
  if (eventStatus === "LATE") {
    return {
      label: "Atrasado",
      bg: "bg-red-50 dark:bg-red-900/30",
      text: "text-red-700 dark:text-red-400",
      border: "border-red-200 dark:border-red-800",
    };
  }
  if (eventStatus === "LOCKED") {
    return {
      label: "Bloqueado",
      bg: "bg-red-100 dark:bg-red-900/50",
      text: "text-red-800 dark:text-red-300",
      border: "border-red-300 dark:border-red-700",
    };
  }
  return null;
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.2: LiveTimer Context + componente

**Files:**
- Create: `src/modules/monitoring/_shared/live-timer-context.tsx`
- Create: `src/modules/monitoring/_shared/live-timer.tsx`

- [ ] **Step 1: Context + Provider**

`src/modules/monitoring/_shared/live-timer-context.tsx`:

```tsx
/**
 * LiveTickContext
 *
 * Um único setInterval(1000) compartilhado para todos os LiveTimer da
 * página. Cada componente consumidor lê `tick` (timestamp atual) e
 * calcula tempo decorrido localmente.
 *
 * @module modules/monitoring/_shared/live-timer-context
 */

"use client";

import { createContext, useContext, useEffect, useState } from "react";

const LiveTickContext = createContext<number>(Date.now());

export function LiveTickProvider({ children }: { children: React.ReactNode }) {
  const [tick, setTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  return <LiveTickContext.Provider value={tick}>{children}</LiveTickContext.Provider>;
}

export function useLiveTick(): number {
  return useContext(LiveTickContext);
}
```

- [ ] **Step 2: Componente LiveTimer**

`src/modules/monitoring/_shared/live-timer.tsx`:

```tsx
/**
 * LiveTimer
 *
 * Mostra tempo decorrido desde `startedAt` em formato HH:MM:SS ou MM:SS.
 * Atualiza por segundo via LiveTickContext (1 interval global).
 *
 * @module modules/monitoring/_shared/live-timer
 */

"use client";

import { useLiveTick } from "./live-timer-context";

interface LiveTimerProps {
  /** Pode ser ISO string, Date ou timestamp em ms. */
  startedAt: string | Date | number;
  /** Tempo já acumulado em segundos antes de `startedAt` (offset opcional). */
  offsetSeconds?: number;
  className?: string;
}

function format(seconds: number): string {
  if (seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function LiveTimer({ startedAt, offsetSeconds = 0, className }: LiveTimerProps) {
  const tick = useLiveTick();
  const startMs =
    typeof startedAt === "number"
      ? startedAt
      : startedAt instanceof Date
        ? startedAt.getTime()
        : new Date(startedAt).getTime();
  const elapsed = Math.floor((tick - startMs) / 1000) + offsetSeconds;
  return <span className={className}>{format(elapsed)}</span>;
}
```

- [ ] **Step 3: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 4: Adicionar `LiveTickProvider` no MonitoringShell**

Modificar `src/components/MonitoringShell.tsx`. Importar `LiveTickProvider` e envolver o `<main>`:

```tsx
import { LiveTickProvider } from "@/modules/monitoring/_shared/live-timer-context";
// ...
<LiveTickProvider>
  <main className="flex-1 w-full">{children}</main>
</LiveTickProvider>
```

- [ ] **Step 5: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.3: ConnectionIndicator

**Files:**
- Create: `src/modules/monitoring/_shared/connection-indicator.tsx`

- [ ] **Step 1: Implementar**

```tsx
/**
 * ConnectionIndicator
 *
 * Badge de status da conexão WebSocket. Verde = conectado,
 * amarelo = reconectando, vermelho = desconectado.
 *
 * @module modules/monitoring/_shared/connection-indicator
 */

"use client";

import type { ConnectionStatus } from "@/hooks/use-monitoring";

interface Props {
  status: ConnectionStatus;
  className?: string;
}

export function ConnectionIndicator({ status, className }: Props) {
  const map: Record<ConnectionStatus, { color: string; label: string }> = {
    connected: { color: "bg-green-500", label: "Conectado" },
    connecting: { color: "bg-amber-500", label: "Conectando" },
    disconnected: { color: "bg-red-500", label: "Desconectado" },
  };
  const { color, label } = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${className ?? ""}`}>
      <span className={`w-2 h-2 rounded-full ${color} ${status === "connecting" ? "animate-pulse" : ""}`} />
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.4: PanelHeader

**Files:**
- Create: `src/modules/monitoring/_shared/panel-header.tsx`

- [ ] **Step 1: Implementar**

```tsx
/**
 * PanelHeader
 *
 * Header padrão de cada painel de monitoramento: título, contagem,
 * indicador de conexão, slot para filtros.
 *
 * @module modules/monitoring/_shared/panel-header
 */

"use client";

import type { ConnectionStatus } from "@/hooks/use-monitoring";
import { ConnectionIndicator } from "./connection-indicator";

interface Props {
  title: string;
  summary?: React.ReactNode;
  connectionStatus: ConnectionStatus;
  lastUpdate?: Date;
  filters?: React.ReactNode;
  rightActions?: React.ReactNode;
}

function formatRelative(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 5) return "agora";
  if (diff < 60) return `há ${diff}s`;
  const min = Math.floor(diff / 60);
  return `há ${min}min`;
}

export function PanelHeader({ title, summary, connectionStatus, lastUpdate, filters, rightActions }: Props) {
  return (
    <div className="border-b border-border bg-card/60 backdrop-blur sticky top-14 z-30">
      <div className="px-6 py-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-semibold text-foreground">{title}</h1>
            <ConnectionIndicator status={connectionStatus} />
            {lastUpdate && (
              <span className="text-xs text-muted-foreground">
                atualizado {formatRelative(lastUpdate)}
              </span>
            )}
          </div>
          {rightActions}
        </div>
        {summary && <div className="text-sm text-muted-foreground">{summary}</div>}
        {filters && <div className="flex items-center gap-2 flex-wrap">{filters}</div>}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.5: agent-utils.ts (derivar status do estado WS)

**Files:**
- Create: `src/modules/monitoring/agents/agent-utils.ts`

- [ ] **Step 1: Helpers de derivação**

```ts
/**
 * Agent utils — derivam status, info de chamada/pausa, tempos a partir
 * do state recebido do hook useMonitoringPanel.
 *
 * @module modules/monitoring/agents/agent-utils
 */

import type {
  AgentEventStatus,
  AgentStatusAlias,
  ExtensionStatusCode,
} from "@/types/monitoring";

export interface AgentRowProps {
  extension: string;
  name: string;
  project_id?: string;
  project_name?: string;
  shift?: string;
  email?: string;
}

export function deriveAgentStatus(
  ext: string,
  loggedExtensions: number[],
  eventStatus: Record<number, AgentEventStatus> | undefined,
  extensionsStatus: Record<string, string> | undefined,
  idlesAgents: Record<string, number> | undefined,
): {
  status: AgentStatusAlias;
  event?: AgentEventStatus;
  isOffline: boolean;
  isIdle: boolean;
  idleSeconds?: number;
} {
  const num = parseInt(ext);
  const isLogged = loggedExtensions.includes(num);
  if (!isLogged) {
    return { status: "offline", isOffline: true, isIdle: false };
  }

  const ev = eventStatus?.[num];
  if (ev) {
    // Pausa — distinguir produtiva vs improdutiva precisaria do tipo,
    // que não vem no evento. Heurística: nomes comuns. Fallback: improdutiva.
    const improdName = /almo[çc]o|banheiro|particular|t[ée]cnico/i;
    const pauseAlias: AgentStatusAlias = improdName.test(ev.name ?? "")
      ? "pausa_improdutiva"
      : "pausa_produtiva";
    return { status: pauseAlias, event: ev, isOffline: false, isIdle: false };
  }

  const sipState = (extensionsStatus?.[ext] ?? "0") as ExtensionStatusCode;
  if (sipState === "1" || sipState === "2") {
    return { status: "emuso", isOffline: false, isIdle: false };
  }

  const idleSec = idlesAgents?.[ext];
  if (typeof idleSec === "number") {
    return {
      status: "ocioso",
      isOffline: false,
      isIdle: true,
      idleSeconds: idleSec,
    };
  }

  return { status: "disponivel", isOffline: false, isIdle: false };
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.6: AgentStatusBadge

**Files:**
- Create: `src/modules/monitoring/agents/agent-status-badge.tsx`

- [ ] **Step 1: Implementar**

```tsx
/**
 * AgentStatusBadge
 *
 * Badge pílula colorido conforme status do agente (verde, azul, âmbar,
 * laranja, vermelho, cinza).
 *
 * @module modules/monitoring/agents/agent-status-badge
 */

"use client";

import type { AgentStatusAlias } from "@/types/monitoring";
import { statusInfo, eventStatusOverride } from "../_shared/status-utils";

interface Props {
  status: AgentStatusAlias;
  eventStatus?: "ABERTO" | "LATE" | "LOCKED";
}

export function AgentStatusBadge({ status, eventStatus }: Props) {
  const override = eventStatusOverride(eventStatus);
  const info = override ?? statusInfo(status);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${info.bg} ${info.text} ${info.border}`}
    >
      {info.label}
    </span>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.7: AgentCard

**Files:**
- Create: `src/modules/monitoring/agents/agent-card.tsx`

- [ ] **Step 1: Implementar card**

```tsx
/**
 * AgentCard
 *
 * Card de agente individual. Mostra ramal + nome + projeto + turno +
 * status colorido + timer ao vivo + ações inline quando aplicáveis.
 * Clicar abre o AgentProfileSheet.
 *
 * @module modules/monitoring/agents/agent-card
 */

"use client";

import { memo } from "react";
import type { AgentEventStatus, AgentStatusAlias } from "@/types/monitoring";
import { Avatar } from "@/components/Avatar";
import { LiveTimer } from "../_shared/live-timer";
import { AgentStatusBadge } from "./agent-status-badge";

interface Props {
  extension: string;
  name: string;
  project_name?: string;
  shift?: string;
  status: AgentStatusAlias;
  event?: AgentEventStatus;
  idleSeconds?: number;
  callStartedAt?: string;
  onClick: () => void;
}

export const AgentCard = memo(function AgentCard({
  extension,
  name,
  project_name,
  shift,
  status,
  event,
  idleSeconds,
  callStartedAt,
  onClick,
}: Props) {
  const eventBg =
    event?.status === "LOCKED"
      ? "ring-red-300 dark:ring-red-700"
      : event?.status === "LATE"
        ? "ring-amber-300 dark:ring-amber-700"
        : "";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left w-full rounded-lg border border-border bg-card hover:bg-muted/40 ring-1 ring-transparent ${eventBg} transition shadow-sm overflow-hidden`}
    >
      <div className="p-3 flex items-center gap-3">
        <Avatar size="md" name={name} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground truncate">{name}</span>
            <span className="text-xs font-mono text-muted-foreground">☎ {extension}</span>
          </div>
          <div className="text-xs text-muted-foreground truncate">
            {project_name ?? "—"} {shift ? `· ${shift}` : ""}
          </div>
        </div>
      </div>
      <div className="px-3 pb-3 flex items-center justify-between">
        <AgentStatusBadge status={status} eventStatus={event?.status} />
        <span className="text-xs font-mono text-muted-foreground">
          {event ? (
            <LiveTimer startedAt={event.start} />
          ) : callStartedAt ? (
            <LiveTimer startedAt={callStartedAt} />
          ) : idleSeconds != null ? (
            <LiveTimer
              startedAt={Date.now() - idleSeconds * 1000}
            />
          ) : null}
        </span>
      </div>
    </button>
  );
});
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.8: AgentFilters

**Files:**
- Create: `src/modules/monitoring/agents/agent-filters.tsx`

- [ ] **Step 1: Implementar filtros**

```tsx
/**
 * AgentFilters
 *
 * 4 multi-selects (Projeto/Turno/Ramal/Status) + toggle "Mostrar deslogados".
 * Filtros compostos com AND entre dimensões. Multi-select via componente
 * catalogado do v2.
 *
 * @module modules/monitoring/agents/agent-filters
 */

"use client";

import { MultiSelect } from "@/components/Form/Fields/MultiSelect";
import { Switch } from "@/components/Form/Fields/Switch";
import type { AgentStatusAlias } from "@/types/monitoring";

export interface AgentFiltersValue {
  projectIds: string[];
  shifts: string[];
  extensions: string[];
  statuses: AgentStatusAlias[];
  showOffline: boolean;
}

const SHIFT_OPTIONS = [
  { value: "INTEGRAL", label: "Integral" },
  { value: "MANHA", label: "Manhã" },
  { value: "TARDE", label: "Tarde" },
];

const STATUS_OPTIONS: { value: AgentStatusAlias; label: string }[] = [
  { value: "disponivel", label: "Disponível" },
  { value: "ocioso", label: "Ocioso" },
  { value: "emuso", label: "Em chamada" },
  { value: "pausa_produtiva", label: "Pausa produtiva" },
  { value: "pausa_improdutiva", label: "Pausa improdutiva" },
  { value: "indisponivel", label: "Indisponível" },
];

interface Props {
  value: AgentFiltersValue;
  onChange: (v: AgentFiltersValue) => void;
  projectOptions: { value: string; label: string }[];
  extensionOptions: { value: string; label: string }[];
}

export function AgentFilters({ value, onChange, projectOptions, extensionOptions }: Props) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <MultiSelect
        name="projects"
        modal={false}
        placeholder="Projetos"
        options={projectOptions}
        value={value.projectIds}
        onValueChange={(v) => onChange({ ...value, projectIds: v })}
        className="min-w-[180px]"
      />
      <MultiSelect
        name="shifts"
        modal={false}
        placeholder="Turno"
        options={SHIFT_OPTIONS}
        value={value.shifts}
        onValueChange={(v) => onChange({ ...value, shifts: v })}
        className="min-w-[140px]"
      />
      <MultiSelect
        name="extensions"
        modal={false}
        placeholder="Ramal"
        options={extensionOptions}
        value={value.extensions}
        onValueChange={(v) => onChange({ ...value, extensions: v })}
        className="min-w-[140px]"
      />
      <MultiSelect
        name="statuses"
        modal={false}
        placeholder="Status"
        options={STATUS_OPTIONS}
        value={value.statuses}
        onValueChange={(v) => onChange({ ...value, statuses: v as AgentStatusAlias[] })}
        className="min-w-[180px]"
      />
      <div className="flex items-center gap-2 ml-auto">
        <Switch
          name="showOffline"
          label="Mostrar deslogados"
          value={value.showOffline}
          onValueChange={(v) => onChange({ ...value, showOffline: v })}
        />
      </div>
    </div>
  );
}
```

(Se `Switch` ou `MultiSelect` tiverem props ligeiramente diferentes do exemplo, ajustar — ambos existem no design system v2.)

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.9: AgentProfileSheet

**Files:**
- Create: `src/modules/monitoring/agents/agent-profile-sheet.tsx`

- [ ] **Step 1: SlideOver lateral**

```tsx
/**
 * AgentProfileSheet
 *
 * SlideOver lateral com detalhes completos do agente: stats do turno,
 * histórico de eventos, ações de supervisor (Forçar logout, Unpause,
 * Desbloquear).
 *
 * @module modules/monitoring/agents/agent-profile-sheet
 */

"use client";

import { useState } from "react";
import { X, LogOut, PlayCircle, Unlock } from "lucide-react";
import type { AgentEventStatus, AgentStatusAlias } from "@/types/monitoring";
import { Avatar } from "@/components/Avatar";
import { Confirm } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { monitoringApi } from "@/lib/api/monitoring";
import { toast } from "@/lib/toast";
import { AgentStatusBadge } from "./agent-status-badge";
import { LiveTimer } from "../_shared/live-timer";

interface Props {
  open: boolean;
  onClose: () => void;
  agent: {
    extension: string;
    name: string;
    project_name?: string;
    shift?: string;
    email?: string;
    status: AgentStatusAlias;
    event?: AgentEventStatus;
  } | null;
}

export function AgentProfileSheet({ open, onClose, agent }: Props) {
  const [actionConfirm, setActionConfirm] = useState<null | {
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  }>(null);

  if (!open || !agent) return null;

  async function doAction(kind: "logout" | "unpause" | "unlock") {
    if (!agent) return;
    try {
      let res;
      if (kind === "logout") res = await monitoringApi.logout({ agent_id: agent.extension });
      else if (kind === "unpause") res = await monitoringApi.unpause({ agent_id: agent.extension });
      else res = await monitoringApi.unlock({ agent_id: agent.extension, reason: "Supervisor" });
      if (res.error) toast(res.error, "error");
      else toast("Ação executada", "success");
    } catch {
      toast("Erro ao executar ação", "error");
    } finally {
      setActionConfirm(null);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={onClose} />
      <aside
        className="fixed right-0 top-0 z-50 h-full w-[400px] bg-card border-l border-border shadow-2xl overflow-y-auto"
        role="dialog"
        aria-label="Detalhes do agente"
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-base font-semibold text-foreground">Detalhes do agente</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col items-center gap-2 border-b border-border">
          <Avatar size="lg" name={agent.name} />
          <h3 className="text-lg font-semibold text-foreground">{agent.name}</h3>
          <div className="text-sm text-muted-foreground">
            Ramal {agent.extension} · {agent.project_name ?? "—"}
            {agent.shift ? ` · ${agent.shift}` : ""}
          </div>
          <AgentStatusBadge status={agent.status} eventStatus={agent.event?.status} />
        </div>

        {agent.event && (
          <div className="p-4 border-b border-border space-y-2">
            <div className="text-xs uppercase text-muted-foreground">Evento atual</div>
            <div className="text-sm text-foreground">{agent.event.name ?? "Pausa"}</div>
            <div className="text-xs text-muted-foreground">
              Iniciado: <LiveTimer startedAt={agent.event.start} /> atrás
            </div>
            {agent.event.eventLimit > 0 && (
              <div className="text-xs text-muted-foreground">
                Limite: {Math.floor(agent.event.eventLimit / 60)}min
                {agent.event.delay > 0 && (
                  <span className="text-red-600 dark:text-red-400 ml-2">
                    · Excedeu em {Math.floor(agent.event.delay / 60)}min
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="p-4 space-y-2">
          <div className="text-xs uppercase text-muted-foreground">Ações de supervisor</div>
          {agent.event && (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() =>
                setActionConfirm({
                  title: "Forçar volta da pausa",
                  message: `Tem certeza que deseja encerrar a pausa de ${agent.name}?`,
                  onConfirm: () => doAction("unpause"),
                })
              }
            >
              <PlayCircle className="w-4 h-4" /> Forçar volta da pausa
            </Button>
          )}
          {agent.event?.status === "LOCKED" && (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() =>
                setActionConfirm({
                  title: "Desbloquear agente",
                  message: `Liberar ${agent.name} para continuar atendendo?`,
                  onConfirm: () => doAction("unlock"),
                })
              }
            >
              <Unlock className="w-4 h-4" /> Desbloquear
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start text-destructive"
            onClick={() =>
              setActionConfirm({
                title: "Forçar logout",
                message: `Desconectar ${agent.name} do sistema?`,
                onConfirm: () => doAction("logout"),
              })
            }
          >
            <LogOut className="w-4 h-4" /> Forçar logout
          </Button>
        </div>
      </aside>

      {actionConfirm && (
        <Confirm
          open={true}
          onClose={() => setActionConfirm(null)}
          onConfirm={actionConfirm.onConfirm}
          title={actionConfirm.title}
          message={actionConfirm.message}
          confirmText="Confirmar"
          cancelText="Cancelar"
          variant="danger"
        />
      )}
    </>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 3.10: Reescrita do AgentsPanel

**Files:**
- Modify: `src/modules/monitoring/agents/agents-panel.tsx`

- [ ] **Step 1: Reescrita completa**

Substituir o conteúdo de `src/modules/monitoring/agents/agents-panel.tsx` por:

```tsx
/**
 * AgentsPanel
 *
 * Painel principal de monitoramento de agentes em tempo real. Conecta no
 * WebSocket via useMonitoringPanel + busca lista de agentes ativos via
 * /panel/agents/active (REST). Combina ambos para renderizar cards
 * coloridos com filtros, agrupamento por projeto, AgentProfileSheet.
 *
 * @module modules/monitoring/agents/agents-panel
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { monitoringApi } from "@/lib/api/monitoring";
import { useProjectOptions } from "@/hooks/use-call-center";
import { PanelHeader } from "../_shared/panel-header";
import { AgentCard } from "./agent-card";
import { AgentFilters, type AgentFiltersValue } from "./agent-filters";
import { AgentProfileSheet } from "./agent-profile-sheet";
import { deriveAgentStatus } from "./agent-utils";
import type { AgentStatusAlias, AgentEventStatus } from "@/types/monitoring";

interface ActiveAgent {
  name: string;
  extension: string;
  project_name?: string;
  project_id?: string;
  shift?: string;
}

async function fetchActiveAgents(): Promise<Record<string, ActiveAgent>> {
  const res = await monitoringApi.getActiveAgents();
  return res.data ?? {};
}

interface ProcessedAgent {
  extension: string;
  name: string;
  project_id?: string;
  project_name?: string;
  shift?: string;
  status: AgentStatusAlias;
  event?: AgentEventStatus;
  isOffline: boolean;
  idleSeconds?: number;
  callStartedAt?: string;
}

const INITIAL_FILTERS: AgentFiltersValue = {
  projectIds: [],
  shifts: [],
  extensions: [],
  statuses: [],
  showOffline: false,
};

export function AgentsPanel() {
  const monitoring = useMonitoringPanel();
  const { data: agentsMap } = useSWR("/panel/agents/active", fetchActiveAgents, {
    refreshInterval: 30000,
  });
  const { data: projectsRaw } = useProjectOptions();

  const [filters, setFilters] = useState<AgentFiltersValue>(INITIAL_FILTERS);
  const [sheetAgent, setSheetAgent] = useState<ProcessedAgent | null>(null);

  // Processa: para cada agente cadastrado, deriva status + evento + idle
  const processed: ProcessedAgent[] = useMemo(() => {
    if (!agentsMap) return [];
    const result: ProcessedAgent[] = [];
    for (const [ext, info] of Object.entries(agentsMap)) {
      const derived = deriveAgentStatus(
        ext,
        monitoring.loggedExtensions,
        monitoring.eventStatus,
        monitoring.extensionsStatus,
        monitoring.idlesAgents,
      );
      const call = monitoring.extensionsCalls[ext] as
        | { startedAt?: string }
        | undefined;
      result.push({
        extension: ext,
        name: info.name,
        project_id: info.project_id,
        project_name: info.project_name,
        shift: info.shift,
        ...derived,
        callStartedAt: call?.startedAt,
      });
    }
    return result;
  }, [agentsMap, monitoring]);

  // Filtros (AND entre dimensões, OR dentro de cada)
  const filtered: ProcessedAgent[] = useMemo(() => {
    return processed.filter((a) => {
      if (!filters.showOffline && a.isOffline) return false;
      if (filters.projectIds.length && a.project_id && !filters.projectIds.includes(a.project_id))
        return false;
      if (filters.shifts.length && a.shift && !filters.shifts.includes(a.shift)) return false;
      if (filters.extensions.length && !filters.extensions.includes(a.extension)) return false;
      if (filters.statuses.length && !filters.statuses.includes(a.status)) return false;
      return true;
    });
  }, [processed, filters]);

  // Agrupa por projeto
  const grouped = useMemo(() => {
    const map = new Map<string, ProcessedAgent[]>();
    for (const a of filtered) {
      const key = a.project_name ?? "Sem projeto";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
  }, [filtered]);

  // Resumo
  const summary = useMemo(() => {
    const logged = processed.filter((a) => !a.isOffline).length;
    const inCall = processed.filter((a) => a.status === "emuso").length;
    const onPause = processed.filter(
      (a) => a.status === "pausa_produtiva" || a.status === "pausa_improdutiva",
    ).length;
    const idle = processed.filter((a) => a.status === "ocioso").length;
    const available = processed.filter((a) => a.status === "disponivel").length;
    return `${logged} logados · ${available} disponíveis · ${inCall} em chamada · ${onPause} em pausa · ${idle} ocioso`;
  }, [processed]);

  const projectOptions = useMemo(() => (projectsRaw ?? []).map((p: { value: string | number; label: string }) => ({
    value: String(p.value),
    label: p.label,
  })), [projectsRaw]);

  const extensionOptions = useMemo(
    () => processed.map((a) => ({ value: a.extension, label: `${a.extension} — ${a.name}` })),
    [processed],
  );

  // Limpa o sheet se o agente sair da lista
  useEffect(() => {
    if (sheetAgent && !processed.find((p) => p.extension === sheetAgent.extension)) {
      setSheetAgent(null);
    }
  }, [processed, sheetAgent]);

  return (
    <>
      <PanelHeader
        title="Agentes em Tempo Real"
        connectionStatus={monitoring.connectionStatus}
        lastUpdate={monitoring.lastUpdate}
        summary={summary}
        filters={
          <AgentFilters
            value={filters}
            onChange={setFilters}
            projectOptions={projectOptions}
            extensionOptions={extensionOptions}
          />
        }
      />

      {grouped.length === 0 ? (
        <div className="p-12 text-center text-sm text-muted-foreground">
          Nenhum agente para mostrar com os filtros atuais.
        </div>
      ) : (
        <div className="px-6 py-4 space-y-6">
          {grouped.map(([projectName, agents]) => (
            <section key={projectName}>
              <header className="mb-2 flex items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">{projectName}</h2>
                <span className="text-xs text-muted-foreground">({agents.length})</span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {agents.map((a) => (
                  <AgentCard
                    key={a.extension}
                    extension={a.extension}
                    name={a.name}
                    project_name={a.project_name}
                    shift={a.shift}
                    status={a.status}
                    event={a.event}
                    idleSeconds={a.idleSeconds}
                    callStartedAt={a.callStartedAt}
                    onClick={() => setSheetAgent(a)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <AgentProfileSheet
        open={sheetAgent !== null}
        onClose={() => setSheetAgent(null)}
        agent={sheetAgent}
      />
    </>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 3: Smoke visual em modo demo**

`localhost:3000` → menu user → ativar modo apresentação → `/monitoring/agentes`. Esperado:
- 15 agentes em cards agrupados por projeto
- Filtros (4 multi-selects + toggle) no header
- Cards com cores semânticas (verde/azul/âmbar/laranja/vermelho)
- 4 agentes em pausa: 1003 (Almoço), 1006 (Reunião), 1009 (LATE — vermelho), 1012 (LOCKED — vermelho destacado)
- 3 agentes em chamada (1004, 1005, 1008)
- Clicar num card abre AgentProfileSheet à direita
- Timers atualizam por segundo
- Sem console errors

---

## FASE 4 — QueuesPanel

### Task 4.1: WaitingCallRow

**Files:**
- Create: `src/modules/monitoring/queues/waiting-call-row.tsx`

- [ ] **Step 1: Implementar**

```tsx
/**
 * WaitingCallRow
 *
 * Linha de chamada em espera numa fila. Mostra posição, caller_id,
 * tempo de espera (timer ao vivo). Destacar em vermelho se > 60s.
 *
 * @module modules/monitoring/queues/waiting-call-row
 */

"use client";

import { Phone, AlertTriangle } from "lucide-react";
import { LiveTimer } from "../_shared/live-timer";
import type { WaitingCall } from "@/types/monitoring";

interface Props {
  call: WaitingCall;
}

export function WaitingCallRow({ call }: Props) {
  const isLong = call.wait >= 60;
  const startedAt = Date.now() - call.wait * 1000;
  return (
    <div
      className={`flex items-center gap-2 px-2 py-1.5 rounded ${
        isLong ? "bg-red-50 dark:bg-red-900/30" : "bg-muted/30"
      }`}
    >
      {isLong ? (
        <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
      ) : (
        <Phone className="w-3.5 h-3.5 text-muted-foreground" />
      )}
      <span className="text-xs font-mono text-muted-foreground">#{call.position}</span>
      <span className="text-sm text-foreground font-mono flex-1 truncate">{call.caller_id}</span>
      <LiveTimer
        startedAt={startedAt}
        className={`text-xs font-mono ${
          isLong ? "text-red-700 dark:text-red-300 font-semibold" : "text-muted-foreground"
        }`}
      />
    </div>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 4.2: QueueMemberRow

**Files:**
- Create: `src/modules/monitoring/queues/queue-member-row.tsx`

- [ ] **Step 1: Implementar**

```tsx
/**
 * QueueMemberRow
 *
 * Linha de membro de fila (idle/busy/paused/unavailable). Mostra ramal,
 * nome, estado colorido, calls_taken.
 *
 * @module modules/monitoring/queues/queue-member-row
 */

"use client";

import type { QueueMemberMonitoring } from "@/types/monitoring";

const STATE_INFO: Record<string, { label: string; bg: string; text: string }> = {
  idle: { label: "Livre", bg: "bg-green-50 dark:bg-green-900/30", text: "text-green-700 dark:text-green-400" },
  busy: { label: "Em chamada", bg: "bg-blue-50 dark:bg-blue-900/30", text: "text-blue-700 dark:text-blue-400" },
  paused: { label: "Pausa", bg: "bg-orange-50 dark:bg-orange-900/30", text: "text-orange-700 dark:text-orange-400" },
  unavailable: { label: "Indisponível", bg: "bg-gray-100 dark:bg-gray-800", text: "text-gray-600 dark:text-gray-400" },
};

interface Props {
  member: QueueMemberMonitoring;
}

export function QueueMemberRow({ member }: Props) {
  const info = STATE_INFO[member.state] ?? STATE_INFO.unavailable;
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 rounded">
      <span className="text-xs font-mono text-muted-foreground">{member.extension}</span>
      <span className="text-sm text-foreground flex-1 truncate">{member.name}</span>
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs ${info.bg} ${info.text}`}>
        {info.label}
      </span>
      <span className="text-xs text-muted-foreground" title="Chamadas atendidas">
        ✓ {member.calls_taken}
      </span>
    </div>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 4.3: QueueCard

**Files:**
- Create: `src/modules/monitoring/queues/queue-card.tsx`

- [ ] **Step 1: Implementar**

```tsx
/**
 * QueueCard
 *
 * Card de fila: header com contagens, 2 colunas (Membros + Chamadas em espera).
 * Header colorido se há esperas; vermelho se alguma > 60s.
 *
 * @module modules/monitoring/queues/queue-card
 */

"use client";

import type { QueueMonitoringState } from "@/types/monitoring";
import { WaitingCallRow } from "./waiting-call-row";
import { QueueMemberRow } from "./queue-member-row";

interface Props {
  queue: QueueMonitoringState;
}

export function QueueCard({ queue }: Props) {
  const idle = queue.members.filter((m) => m.state === "idle").length;
  const busy = queue.members.filter((m) => m.state === "busy").length;
  const paused = queue.members.filter((m) => m.state === "paused").length;
  const unavailable = queue.members.filter((m) => m.state === "unavailable").length;

  const longestWait = Math.max(0, ...queue.waiting_calls.map((c) => c.wait));
  const hasLongWait = longestWait >= 60;
  const hasWait = queue.waiting_calls.length > 0;

  const headerBg = hasLongWait
    ? "bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800"
    : hasWait
      ? "bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-800"
      : "bg-card border-border";

  return (
    <article className="rounded-lg border border-border bg-card overflow-hidden">
      <header className={`px-4 py-3 border-b ${headerBg}`}>
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-mono text-muted-foreground">{queue.id}</span>
          <h3 className="text-base font-semibold text-foreground">{queue.name}</h3>
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          {queue.members.length} membros · {idle} livres · {busy} em chamada · {paused} em pausa · {unavailable} indisp.
          {hasWait && ` · ${queue.waiting_calls.length} em espera`}
        </div>
      </header>
      <div className="grid grid-cols-1 md:grid-cols-2 divide-x divide-border">
        <div className="p-3">
          <div className="text-xs uppercase text-muted-foreground mb-2">Membros</div>
          <div className="space-y-1">
            {queue.members.length === 0 ? (
              <div className="text-xs text-muted-foreground">Sem membros</div>
            ) : (
              queue.members.map((m) => <QueueMemberRow key={m.extension} member={m} />)
            )}
          </div>
        </div>
        <div className="p-3">
          <div className="text-xs uppercase text-muted-foreground mb-2">Chamadas em espera</div>
          <div className="space-y-1">
            {queue.waiting_calls.length === 0 ? (
              <div className="text-xs text-muted-foreground">Sem chamadas em espera</div>
            ) : (
              queue.waiting_calls.map((c, i) => (
                <WaitingCallRow key={`${c.channel}-${i}`} call={c} />
              ))
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 4.4: Reescrita do QueuesPanel

**Files:**
- Modify: `src/modules/monitoring/queues/queues-panel.tsx`

- [ ] **Step 1: Reescrita**

```tsx
/**
 * QueuesPanel
 *
 * Painel de filas em tempo real. Consome useQueuesMonitoring (WS).
 * Filtros: busca por nome + toggle "Só com espera".
 *
 * @module modules/monitoring/queues/queues-panel
 */

"use client";

import { useMemo, useState } from "react";
import { useQueuesMonitoring } from "@/hooks/use-monitoring";
import { Input } from "@/components/Form/Fields/Input";
import { Switch } from "@/components/Form/Fields/Switch";
import { PanelHeader } from "../_shared/panel-header";
import { QueueCard } from "./queue-card";

export function QueuesPanel() {
  const { queues, waitingCalls, connectionStatus } = useQueuesMonitoring();
  const [search, setSearch] = useState("");
  const [onlyWithWait, setOnlyWithWait] = useState(false);

  const filtered = useMemo(() => {
    let list = queues;
    if (search.trim()) {
      const needle = search.toLowerCase();
      list = list.filter(
        (q) => q.name.toLowerCase().includes(needle) || q.id.includes(needle),
      );
    }
    if (onlyWithWait) {
      list = list.filter((q) => q.waiting_calls.length > 0);
    }
    return list;
  }, [queues, search, onlyWithWait]);

  const summary = `${queues.length} filas · ${waitingCalls.length} chamadas em espera`;

  return (
    <>
      <PanelHeader
        title="Filas em Tempo Real"
        connectionStatus={connectionStatus}
        summary={summary}
        filters={
          <div className="flex items-center gap-2 w-full">
            <Input
              name="search"
              placeholder="Buscar fila..."
              value={search}
              onValueChange={setSearch}
              className="max-w-xs"
            />
            <Switch
              name="onlyWithWait"
              label="Só com espera"
              value={onlyWithWait}
              onValueChange={setOnlyWithWait}
            />
          </div>
        }
      />

      {filtered.length === 0 ? (
        <div className="p-12 text-center text-sm text-muted-foreground">
          Nenhuma fila para mostrar.
        </div>
      ) : (
        <div className="px-6 py-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((q) => (
            <QueueCard key={q.id} queue={q} />
          ))}
        </div>
      )}
    </>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 3: Smoke visual em modo demo**

`/monitoring/filas`. Esperado:
- 10 filas (5001-5010) em grade 2 colunas
- Algumas filas com header amber (chamadas em espera) ou red (espera > 60s)
- Membros e chamadas em espera listados
- Timers de espera atualizando

---

## FASE 5 — ExtensionsPanel

### Task 5.1: ExtensionCard

**Files:**
- Create: `src/modules/monitoring/extensions/extension-card.tsx`

- [ ] **Step 1: Implementar card compacto**

```tsx
/**
 * ExtensionCard
 *
 * Card compacto de ramal: estado SIP + DND + chamada atual + timer.
 *
 * @module modules/monitoring/extensions/extension-card
 */

"use client";

import { memo } from "react";
import { Phone, PhoneIncoming, PhoneOff, BellOff } from "lucide-react";
import { LiveTimer } from "../_shared/live-timer";
import type { ExtensionStatusCode } from "@/types/monitoring";

const SIP_INFO: Record<
  ExtensionStatusCode,
  { label: string; bg: string; text: string; icon: typeof Phone }
> = {
  "0": {
    label: "Livre",
    bg: "bg-green-50 dark:bg-green-900/30",
    text: "text-green-700 dark:text-green-400",
    icon: Phone,
  },
  "1": {
    label: "Em chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    icon: PhoneIncoming,
  },
  "2": {
    label: "Tocando",
    bg: "bg-cyan-50 dark:bg-cyan-900/30",
    text: "text-cyan-700 dark:text-cyan-400",
    icon: PhoneIncoming,
  },
  "3": {
    label: "Em chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    icon: PhoneIncoming,
  },
  "4": {
    label: "Em espera",
    bg: "bg-amber-50 dark:bg-amber-900/30",
    text: "text-amber-700 dark:text-amber-400",
    icon: Phone,
  },
  "5": {
    label: "Indisp.",
    bg: "bg-gray-100 dark:bg-gray-800",
    text: "text-gray-600 dark:text-gray-400",
    icon: PhoneOff,
  },
  "6": {
    label: "Ocupado",
    bg: "bg-orange-50 dark:bg-orange-900/30",
    text: "text-orange-700 dark:text-orange-400",
    icon: Phone,
  },
};

interface Props {
  extension: string;
  name: string;
  status: ExtensionStatusCode;
  dnd?: boolean;
  callDst?: string;
  callStartedAt?: string;
}

export const ExtensionCard = memo(function ExtensionCard({
  extension,
  name,
  status,
  dnd,
  callDst,
  callStartedAt,
}: Props) {
  const info = SIP_INFO[status] ?? SIP_INFO["5"];
  const Icon = info.icon;
  return (
    <article className={`rounded-lg border border-border bg-card p-3 flex flex-col gap-2`}>
      <header className="flex items-center justify-between">
        <span className="text-sm font-mono font-semibold text-foreground">{extension}</span>
        {dnd && (
          <span className="inline-flex items-center gap-1 text-xs text-rose-700 dark:text-rose-400">
            <BellOff className="w-3 h-3" /> DND
          </span>
        )}
      </header>
      <div className="text-xs text-muted-foreground truncate">{name}</div>
      <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs w-fit ${info.bg} ${info.text}`}>
        <Icon className="w-3 h-3" />
        {info.label}
      </div>
      {callDst && (
        <div className="text-xs text-muted-foreground flex items-center justify-between">
          <span>→ {callDst}</span>
          {callStartedAt && <LiveTimer startedAt={callStartedAt} className="font-mono" />}
        </div>
      )}
    </article>
  );
});
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

---

### Task 5.2: Reescrita do ExtensionsPanel

**Files:**
- Modify: `src/modules/monitoring/extensions/extensions-panel.tsx`

- [ ] **Step 1: Reescrita**

```tsx
/**
 * ExtensionsPanel
 *
 * Painel de ramais em tempo real. Grade compacta de cards mostrando
 * estado SIP, DND, chamada atual.
 *
 * @module modules/monitoring/extensions/extensions-panel
 */

"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { monitoringApi } from "@/lib/api/monitoring";
import { Input } from "@/components/Form/Fields/Input";
import { PanelHeader } from "../_shared/panel-header";
import { ExtensionCard } from "./extension-card";
import type { ExtensionStatusCode } from "@/types/monitoring";

interface ActiveAgent {
  name: string;
  extension: string;
}

async function fetchActiveAgents(): Promise<Record<string, ActiveAgent>> {
  const res = await monitoringApi.getActiveAgents();
  return res.data ?? {};
}

export function ExtensionsPanel() {
  const monitoring = useMonitoringPanel();
  const { data: agentsMap } = useSWR("/panel/agents/active", fetchActiveAgents, {
    refreshInterval: 30000,
  });
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    if (!agentsMap) return [];
    return Object.entries(agentsMap).map(([ext, info]) => {
      const call = monitoring.extensionsCalls[ext] as
        | { dst?: string; startedAt?: string }
        | undefined;
      const status = (monitoring.extensionsStatus[ext] ?? "5") as ExtensionStatusCode;
      const dnd = monitoring.extensionsDnd.includes(parseInt(ext));
      return {
        extension: ext,
        name: info.name,
        status,
        dnd,
        callDst: call?.dst,
        callStartedAt: call?.startedAt,
      };
    });
  }, [agentsMap, monitoring]);

  const filtered = useMemo(() => {
    if (!search.trim()) return rows;
    const needle = search.toLowerCase();
    return rows.filter(
      (r) => r.extension.includes(needle) || r.name.toLowerCase().includes(needle),
    );
  }, [rows, search]);

  return (
    <>
      <PanelHeader
        title="Ramais em Tempo Real"
        connectionStatus={monitoring.connectionStatus}
        lastUpdate={monitoring.lastUpdate}
        summary={`${rows.length} ramais`}
        filters={
          <Input
            name="search"
            placeholder="Buscar ramal ou nome..."
            value={search}
            onValueChange={setSearch}
            className="max-w-xs"
          />
        }
      />

      <div className="px-6 py-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {filtered.map((r) => (
          <ExtensionCard
            key={r.extension}
            extension={r.extension}
            name={r.name}
            status={r.status}
            dnd={r.dnd}
            callDst={r.callDst}
            callStartedAt={r.callStartedAt}
          />
        ))}
      </div>
    </>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 3: Smoke visual**

`/monitoring/ramais`. Esperado:
- Grade compacta de cards (15 ramais em modo demo)
- 3 ramais em chamada (azul)
- 1 ramal com DND (1014)
- Outros livres (verde)
- Busca filtra por número ou nome

---

## FASE 6 — OverviewPanel (admin-only)

### Task 6.1: Implementar OverviewPanel

**Files:**
- Modify: `src/modules/monitoring/overview/overview-panel.tsx`

- [ ] **Step 1: Substituir placeholder por implementação**

```tsx
/**
 * OverviewPanel — Dashboard de monitoramento admin-only
 *
 * KPIs agregados de agentes/filas/ramais + ranking de filas com espera.
 * Gate: redireciona para /monitoring se user não é ADMIN.
 *
 * @module modules/monitoring/overview/overview-panel
 */

"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { useMonitoringPanel, useQueuesMonitoring } from "@/hooks/use-monitoring";
import { monitoringApi } from "@/lib/api/monitoring";
import { PanelHeader } from "../_shared/panel-header";
import { deriveAgentStatus } from "../agents/agent-utils";

interface ActiveAgent {
  name: string;
  extension: string;
  project_id?: string;
  project_name?: string;
}

async function fetchActiveAgents(): Promise<Record<string, ActiveAgent>> {
  const res = await monitoringApi.getActiveAgents();
  return res.data ?? {};
}

export function OverviewPanel() {
  const router = useRouter();
  const { user } = useAdminAuth();
  const monitoring = useMonitoringPanel();
  const { queues, waitingCalls } = useQueuesMonitoring();
  const { data: agentsMap } = useSWR("/panel/agents/active", fetchActiveAgents, {
    refreshInterval: 30000,
  });

  useEffect(() => {
    if (user && user.role !== "ADMIN") {
      router.replace("/monitoring/agentes");
    }
  }, [user, router]);

  const kpis = useMemo(() => {
    const totalCadastrados = agentsMap ? Object.keys(agentsMap).length : 0;
    const totalLogados = monitoring.loggedExtensions.length;
    let emChamada = 0;
    let emPausa = 0;
    let livres = 0;
    if (agentsMap) {
      for (const ext of Object.keys(agentsMap)) {
        const d = deriveAgentStatus(
          ext,
          monitoring.loggedExtensions,
          monitoring.eventStatus,
          monitoring.extensionsStatus,
          monitoring.idlesAgents,
        );
        if (d.status === "emuso") emChamada++;
        else if (d.status === "pausa_produtiva" || d.status === "pausa_improdutiva") emPausa++;
        else if (!d.isOffline) livres++;
      }
    }
    return {
      totalCadastrados,
      totalLogados,
      emChamada,
      emPausa,
      livres,
      filasAtivas: queues.length,
      chamadasEmEspera: waitingCalls.length,
    };
  }, [agentsMap, monitoring, queues, waitingCalls]);

  const topWaiting = useMemo(() => {
    const all = queues.flatMap((q) =>
      q.waiting_calls.map((c) => ({ queue: q.name, ...c })),
    );
    return all.sort((a, b) => b.wait - a.wait).slice(0, 5);
  }, [queues]);

  if (user?.role !== "ADMIN") {
    return (
      <div className="p-12 text-center text-sm text-muted-foreground">
        Acesso restrito a administradores.
      </div>
    );
  }

  return (
    <>
      <PanelHeader
        title="Overview de Monitoramento"
        connectionStatus={monitoring.connectionStatus}
        lastUpdate={monitoring.lastUpdate}
      />

      <div className="px-6 py-6 grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard label="Agentes logados" value={`${kpis.totalLogados}/${kpis.totalCadastrados}`} />
        <KpiCard label="Em chamada" value={kpis.emChamada} variant="blue" />
        <KpiCard label="Em pausa" value={kpis.emPausa} variant="amber" />
        <KpiCard label="Livres" value={kpis.livres} variant="green" />
        <KpiCard label="Filas ativas" value={kpis.filasAtivas} />
        <KpiCard label="Em espera" value={kpis.chamadasEmEspera} variant={kpis.chamadasEmEspera > 0 ? "red" : "default"} />
      </div>

      <div className="px-6 pb-6">
        <h2 className="text-base font-semibold text-foreground mb-3">
          Chamadas em espera há mais tempo
        </h2>
        {topWaiting.length === 0 ? (
          <div className="text-sm text-muted-foreground">Nenhuma chamada em espera.</div>
        ) : (
          <div className="rounded-lg border border-border bg-card divide-y divide-border">
            {topWaiting.map((c, i) => (
              <div key={`${c.channel}-${i}`} className="px-4 py-2 flex items-center gap-3 text-sm">
                <span className="text-xs font-mono text-muted-foreground w-8">#{i + 1}</span>
                <span className="font-medium text-foreground flex-1">{c.queue}</span>
                <span className="text-muted-foreground">{c.caller_id}</span>
                <span className="font-mono text-red-700 dark:text-red-400">
                  {Math.floor(c.wait / 60)}:{String(c.wait % 60).padStart(2, "0")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function KpiCard({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: string | number;
  variant?: "default" | "blue" | "amber" | "green" | "red";
}) {
  const variantClass: Record<typeof variant, string> = {
    default: "text-foreground",
    blue: "text-blue-700 dark:text-blue-400",
    amber: "text-amber-700 dark:text-amber-400",
    green: "text-green-700 dark:text-green-400",
    red: "text-red-700 dark:text-red-400",
  };
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${variantClass[variant]}`}>{value}</div>
    </div>
  );
}
```

- [ ] **Step 2: Validar TS clean**

```
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit 2>&1 | grep -c "error TS"
```
Expected: `0`

- [ ] **Step 3: Smoke visual**

`/monitoring/overview` (logado como admin). Esperado:
- 6 KPI cards (Logados, Em chamada, Em pausa, Livres, Filas ativas, Em espera)
- Lista das 5 chamadas em espera há mais tempo
- Se logado como USER, redireciona para `/monitoring/agentes`

---

## FASE 7 — Polish + validação final

### Task 7.1: Validação visual completa via Playwright

**Files:**
- Nenhum (validação manual)

- [ ] **Step 1: Modo demo — passar por todos os painéis**

Modo apresentação ativo, navegar:
- `/monitoring` (redireciona ou mostra dashboard/overview)
- `/monitoring/agentes` — cards agrupados por projeto, filtros funcionam, AgentProfileSheet abre
- `/monitoring/filas` — 10 cards, header colorido conforme espera, timers ao vivo
- `/monitoring/ramais` — grade compacta, DND no 1014
- `/monitoring/overview` — KPIs + ranking (só admin)

Capturar screenshot de cada via Playwright (não-bloqueante, opcional).

- [ ] **Step 2: WS real — confirmar conexão**

Modo apresentação **desativado**, logado como `admin`/`123123`, navegar para `/monitoring/agentes`. Esperado:
- Indicador de conexão verde
- Dados reais do WS aparecem (pode estar vazio se ninguém logado no painel agente, mas conexão precisa estar verde)

Se conexão falhar:
- Abrir DevTools Network → WS, verificar handshake
- Confirmar que cookie `EZCALL` foi enviado
- Se cookie ausente: verificar `WS_SERVER_URL` em `@/environments`

- [ ] **Step 3: Tema light + dark**

Em cada um dos 4 painéis, alternar o tema via botão do header. Esperado:
- Sem flicker
- Cores invertem corretamente (cards, badges, headers)
- Status colors ficam legíveis em ambos

---

### Task 7.2: Atualizar AGENTS.md

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Adicionar seção "Monitoramento" no addendum EzCall**

Localizar o final do AGENTS.md (após "Cache layers do EzCall"). Adicionar:

```markdown
### Painéis de Monitoramento

Rotas `/monitoring/*` usam shell dedicado (`MonitoringShell` em [src/components/MonitoringShell.tsx](src/components/MonitoringShell.tsx)) — top-bar full-width sem sidebar. A condicional em [src/app/(protected)/layout.tsx](src/app/(protected)/layout.tsx) detecta `pathname.startsWith("/monitoring")` e não envolve com `<Layout>` admin. Sidebar admin continua persistente nas demais rotas.

**4 painéis** ([src/modules/monitoring/](src/modules/monitoring/)):
- **Agents** — filtros (Projeto/Turno/Ramal/Status) + agrupamento por projeto + AgentProfileSheet com ações de supervisor
- **Queues** — cards por fila com membros + chamadas em espera (timers ao vivo)
- **Extensions** — grade compacta com estado SIP + DND + chamada atual
- **Overview** — admin-only, KPIs agregados + ranking de filas com espera

**Hooks WS** ([src/hooks/use-monitoring.ts](src/hooks/use-monitoring.ts)):
- `useMonitoringPanel` → `${WS_SERVER_URL}/monitoring-panel`
- `useQueuesMonitoring` → `${WS_SERVER_URL}/queues`
- Auth via cookie `EZCALL` (handshake automático)
- Em modo apresentação, usam mock in-process ([src/lib/presentation/monitoring-ws/](src/lib/presentation/monitoring-ws/))

**LiveTimer compartilhado** ([_shared/live-timer-context.tsx](src/modules/monitoring/_shared/live-timer-context.tsx)): um único `setInterval(1000)` no Provider atualiza N timers via Context. Performance OK com 40+ timers.

**Tokens de cor de status** ([_shared/status-utils.ts](src/modules/monitoring/_shared/status-utils.ts)): mapeia `AgentStatusAlias` → `bg-X-50 text-X-700` com variantes dark. Reutilizável.
```

- [ ] **Step 2: Validar markdown**

Apenas check visual no editor — sem comando obrigatório.

---

## Self-Review

**Spec coverage:**
- ✅ §2 Princípios (fidelidade 1:1, layout dedicado, tokens v2, WS+mock, sem regressão admin) — encapsulados nas Fases 0-7
- ✅ §3 Escopo (MonitoringShell + refactor + 4 painéis + mock WS + Playwright + AGENTS) — todos cobertos
- ✅ §4.1 Layout shell — Task 1.1
- ✅ §4.2 Hooks WS — Task 2.5 (branch isPresentationActive)
- ✅ §4.3 Mock WS — Tasks 2.1-2.4
- ✅ §4.4 Estrutura dos painéis — Tasks 3.x, 4.x, 5.x, 6.x
- ✅ §5.1 AgentsPanel features — Tasks 3.5-3.10
- ✅ §5.2 QueuesPanel features — Tasks 4.x
- ✅ §5.3 ExtensionsPanel features — Tasks 5.x
- ✅ §5.4 OverviewPanel admin-only — Task 6.1 (com gate)
- ✅ §6 Performance — LiveTimer compartilhado (Task 3.2), React.memo em AgentCard/ExtensionCard
- ✅ §7 Plano de migração 7 fases — espelhado
- ✅ §8 Critérios de aceitação — Task 7.1 cobre todos
- ✅ §9 Riscos — mitigados (cookie auth: Task 7.1.Step 2; refactor: Task 0.1 com smoke; performance: Task 3.2)

**Placeholder scan:**
- Nenhum "TBD", "TODO" ou "implement later" no plano. ✅
- Cada Step de código mostra o código completo. ✅
- Step 3 da Task 2.5 referencia "fazer o equivalente em useQueuesMonitoring" sem mostrar o código — **isso é um placeholder**. Vou corrigir.

**Fix do placeholder na Task 2.5:**

(Aplicado abaixo na revisão inline — adicionar o snippet equivalente para useQueuesMonitoring.)

**Type consistency:**
- `AgentStatusAlias` consistente entre `agent-utils.ts`, `agent-status-badge.tsx`, `agent-card.tsx`, `agent-filters.tsx`. ✅
- `ConnectionStatus` importado de `@/hooks/use-monitoring` em ConnectionIndicator + PanelHeader. ✅
- `MonitoringWsMessage`/`InitializePayload` consistentes entre mock-panel.ts e use-monitoring.ts. ✅
- `AgentFiltersValue` shared entre AgentFilters e AgentsPanel. ✅
- `QueueMonitoringState`/`WaitingCall` de `@/types/monitoring` em QueueCard, WaitingCallRow. ✅
- `ExtensionStatusCode` em ExtensionCard + ExtensionsPanel. ✅

Aplicar o fix da Task 2.5 inline.
