# Painéis de Monitoramento EzCall — Design

> Status: **aprovado para implementação** (a partir de 2026-05-16)
> Autor: Carlos + Claude (brainstorming colaborativo)
> Próximo passo: gerar plano de implementação via writing-plans

---

## 1. Resumo executivo

Implementar 4 painéis de monitoramento em tempo real (Agents, Queues, Extensions, Overview) no `ez-call-frontend` v2, com **fidelidade 1:1** ao projeto-mãe `ez-call-front`, num shell de layout dedicado (top-bar full-width, sem sidebar lateral persistente), respeitando o design system + tema light/dark do v2.

A infraestrutura de WebSocket já existe e está funcional (`useMonitoringPanel`, `useQueuesMonitoring`). O foco desta entrega é (a) construir o shell dedicado, (b) construir os 4 painéis com fidelidade visual e funcional ao original, (c) simular eventos do WS em modo apresentação para a demo ficar viva.

---

## 2. Princípios de design

1. **Fidelidade 1:1** — todas as features do `ez-call-front` reproduzidas: filtros multi-select, agrupamentos, AgentProfile sidebar, contagens, ações de supervisor, indicadores live.
2. **Layout dedicado, não embutido no admin** — `/monitoring/*` rompe com o shell admin (sidebar lateral) e usa `MonitoringShell` próprio, full-width.
3. **Design system v2 vence** — cores semânticas via tokens (`text-green-700 bg-green-50` etc.), tema light/dark automático, componentes catalogados.
4. **WS real é fonte de verdade** — em produção/dev autenticado, conecta direto no `WS_SERVER_URL/monitoring-panel` (auth via cookie). Em modo apresentação, **mock in-process** simula eventos.
5. **Sem regressão no app admin** — refactor preparatório do `(protected)/layout.tsx` mantém todas as outras rotas funcionando.

---

## 3. Escopo

### 3.1 Em escopo

- `MonitoringShell` (novo componente) — top-bar dedicada, 100% width, navegação entre painéis
- Refactor de `(protected)/layout.tsx` — remover `<Layout>` admin de lá (mover para cada page ou segment layout específico), de forma que `/monitoring/*` use shell próprio
- 4 painéis em `src/modules/monitoring/`:
  - **AgentsPanel** — fidelidade 1:1 (filtros, agrupamento, profile sidebar, ações)
  - **QueuesPanel** — cards por fila com membros + waiting calls
  - **ExtensionsPanel** — grade compacta com estado + DND + chamada atual
  - **OverviewPanel** — admin-only, KPIs agregados + rankings
- Mock WS para modo demo (`src/lib/presentation/monitoring-ws/`)
- Validação Playwright nos 4 painéis (modo demo) + smoke com WS real
- Atualização do `AGENTS.md` com nova seção "Monitoramento"

### 3.2 Fora de escopo

- **Não tocar no `ez-call-front`** (projeto-mãe em produção)
- **Porte reverso** (substituir componentes do `ez-call-front` pelos do v2) — anotado como possível PR futuro, mas exige análise de compatibilidade e smoke separado
- Painel do agente (`/operador/painel`) — outro shell, outro escopo
- Telemetria/analytics dos painéis

### 3.3 Possíveis trabalhos futuros (não nesta entrega)

- **Porte reverso para `ez-call-front`** — após esta entrega validada, avaliar se vale levar `MonitoringShell` + painéis do v2 de volta ao ez-call-front em produção. Condições: compatibilidade JS↔TS, smoke completo em staging, feature flag para rollout gradual.
- Persistência de filtros via URL (`useUrlFilters`) — começamos em-memória, evolui depois se for relevante.
- Notificações sonoras / desktop quando agente entra em LOCKED.

---

## 4. Arquitetura

### 4.1 Layout shell

```
┌────────────────────────────────────────────────────────────────────────────┐
│ [Banner modo apresentação — quando ativo, fica em cima do MonitoringShell]│
├────────────────────────────────────────────────────────────────────────────┤
│ MonitoringShell header (sticky top, h-14, bg-card border-b)                │
│ ┌──────────────────────────────┬───────────────┬─────────────────────────┐ │
│ │ ← Painel admin │ EzCall Logo │ [Agentes ▼]   │ ☼ tema │ Avatar │ Sair  │ │
│ └──────────────────────────────┴───────────────┴─────────────────────────┘ │
├────────────────────────────────────────────────────────────────────────────┤
│ <main className="flex-1 w-full">                                           │
│   ← painel renderiza aqui, sem padding lateral grande →                    │
│ </main>                                                                    │
└────────────────────────────────────────────────────────────────────────────┘
```

**3 zonas do header (grid-cols-3):**

| Zona | Conteúdo |
|---|---|
| Esquerda | Botão `← Painel admin` (→ `/`) + Logo EzCall (clicável → `/`) + `<sup>v2.x</sup>` |
| Centro | Dropdown "Painéis" (Dashboard / Agentes / Filas / Ramais / Overview admin-only) |
| Direita | Toggle dark mode + UserMenuDropdown (avatar, nome, Modo apresentação, Sair) |

**Arquivo:** `src/components/MonitoringShell.tsx` (~150 linhas)
- Recebe `{ children }`, renderiza header + `<main>`
- Não usa providers próprios — herda de `app/layout.tsx`
- Width 100%, sem container constrained

**Segment layout:** `src/app/(protected)/monitoring/layout.tsx`
```tsx
import { MonitoringShell } from "@/components/MonitoringShell";

export default function MonitoringSegmentLayout({ children }) {
  return <MonitoringShell>{children}</MonitoringShell>;
}
```

**Refactor preparatório do parent layout:**

Hoje `src/app/(protected)/layout.tsx` envolve children com `<Layout>` admin (sidebar + header padrão). Isso bloqueia o segment layout de monitoramento de substituir o shell.

Solução: **mover `<Layout>` admin do `(protected)/layout.tsx` para cada page individual** (ou para um wrapper `(admin)/layout.tsx` que envolve só rotas admin, deixando `/monitoring/*` fora).

**Decisão tomada: Opção A** — mover `<Layout>` admin para cada page individual (`team/page.tsx`, `users/page.tsx`, `pbx/page.tsx`, etc.). Cada page passa a importar e renderizar `<Layout>` explicitamente. Mais código (cada page faz import), mas zero refactor estrutural (não move arquivos), e cada page declara seu próprio shell de forma autocontida.

A Opção B (criar `(admin)/layout.tsx` e mover arquivos para lá) foi descartada porque exige reorganizar toda a árvore de rotas — risco maior por ganho marginal.

### 4.2 Hooks de dados — WS real

Já existentes em `src/hooks/use-monitoring.ts` (298 linhas):

| Hook | URL WS | Estado retornado |
|---|---|---|
| `useMonitoringPanel()` | `${WS_SERVER_URL}/monitoring-panel` | `MonitoringPanelState` (agentes logados, eventos, idle, DND, status ramais) |
| `useQueuesMonitoring()` | `${WS_SERVER_URL}/queues` | `QueuesMonitoringState` (filas + waiting calls) |

**Auth:** Cookie `EZCALL` enviado automaticamente pelo browser no handshake do WS. Login HTTP via `/auth/login` cria sessão Redis (`sessions:<id>`); WS server lê `req.headers.cookie`, extrai pageToken, busca sessão. Sem alteração necessária no front.

**Subjects WS suportados:** `initialize`, `extensions-dnd`, `extensions-status`, `extensions-calls`, `agents-idle`, `agent-login/logout`, `agent-event-added/update/removed`, `unlock-request`, `device-state-change`, `error`.

### 4.3 Mock WS — modo apresentação

```
src/lib/presentation/monitoring-ws/
├── mock-panel.ts     # Simula /monitoring-panel
├── mock-queues.ts    # Simula /queues
└── index.ts          # createMockMonitoringPanel(), createMockQueues()
```

**API:**
```ts
export function createMockMonitoringPanel(
  onMessage: (msg: MonitoringWsMessage) => void,
): () => void; // returns cleanup

export function createMockQueues(
  onMessage: (msg: QueuesWsMessage) => void,
): () => void;
```

**Comportamento:**
- T+50ms: emite `initialize` com 15 agentes logados (de `CANONICAL_PEOPLE`, ramais 1001-1015), mix de estados (8 pausa, 4 em chamada, 3 livres)
- A cada 8s: 1-2 mudanças aleatórias (alguém volta de pausa, atende ligação, entra em pausa)
- A cada 30s: nova chamada na fila
- A cada 60s: alguém em pausa entra em LATE → LOCKED

**Integração no hook:**
```ts
useEffect(() => {
  if (isPresentationActive()) {
    setConnectionStatus("connected");
    return createMockMonitoringPanel((msg) => processMessage(msg));
  }
  // ... código atual de WebSocket real
}, [reconnectKey]);
```

### 4.4 Estrutura dos painéis

```
src/modules/monitoring/
├── _shared/
│   ├── status-utils.ts          # mapeia AgentStatusAlias → cor/label/ícone
│   ├── live-timer.tsx           # 1 setInterval global atualiza N timers
│   ├── connection-indicator.tsx # badge verde/amarelo/vermelho
│   └── panel-header.tsx         # header padrão de painel
├── agents/
│   ├── agents-panel.tsx         # orquestração, filtros, agrupamento
│   ├── agent-card.tsx           # card individual
│   ├── agent-profile-sheet.tsx  # SlideOver de detalhes
│   ├── agent-filters.tsx        # 4 multi-select + toggle
│   ├── agent-status-badge.tsx   # badge colorido
│   └── agent-timer.tsx          # re-export do _shared/live-timer
├── queues/
│   ├── queues-panel.tsx
│   ├── queue-card.tsx
│   ├── waiting-call-row.tsx
│   └── queue-member-row.tsx
├── extensions/
│   ├── extensions-panel.tsx
│   └── extension-card.tsx
└── overview/
    └── overview-panel.tsx
```

---

## 5. Features dos painéis

### 5.1 AgentsPanel

**Header de painel:**
- Indicador de conexão (verde/amarelo/vermelho) + "N agentes logados • atualizado há Xs"

**Filtros (multi-select):**
1. **Projeto** — opções vêm de `useProjectOptions()`
2. **Turno** — INTEGRAL / MANHÃ / TARDE
3. **Ramal** — derivado dos agentes ativos
4. **Status** — `AgentStatusAlias` (disponivel, ocupado, pausa_produtiva, etc.)

Filtros compostos com AND entre dimensões. Toggle "Mostrar deslogados" fora dos filtros.

**Agrupamento por projeto:** accordion (default todos abertos), cabeçalho com contagens por status.

**Card de agente:** avatar + nome + ramal + projeto + turno + linha de status colorida + timer + ações inline (Forçar volta / Desbloquear / Hangup) quando aplicável.

**Estados (cores semânticas):**
- `text-green-700 bg-green-50` — disponível (livre / idle)
- `text-amber-700 bg-amber-50` — pausa produtiva
- `text-orange-700 bg-orange-50` — pausa improdutiva
- `text-red-700 bg-red-50` — LATE / LOCKED
- `text-blue-700 bg-blue-50` — em chamada
- `text-gray-500 bg-gray-50` — deslogado

**AgentProfile sidebar (Sheet):**
- Avatar grande + dados básicos
- Stats do turno: tempo logado, em pausa (prod/improd), em chamada, atendidas
- Histórico de eventos do dia (login, pausas, unlocks)
- Ações de supervisor: Forçar logout, Forçar unpause, Desbloquear

**Ações de supervisor:**
- Confirmação via `<Confirm>` antes
- API existente (`monitoringApi.unpause/logout/unlock/hangup`)
- Em modo demo: bloqueio com toast "Indisponível em modo apresentação"

### 5.2 QueuesPanel

**Header:** indicador de conexão + "N filas · X chamadas em espera"

**Filtros:** busca por nome + toggle "Só com espera"

**Card de fila:**
- Cabeçalho: número + nome + contagens (5 membros · 3 livres · 1 em chamada · 1 indisponível)
- Cor de fundo: amber-50 se há waiting > 0, red-50 se algum wait > 60s
- 2 colunas: Membros (idle/busy/paused/unavailable) e Chamadas em espera (posição, caller_id, timer)

### 5.3 ExtensionsPanel

**Grade compacta** de 40 ramais. Cada card:
- Ramal + nome
- Estado (registered/ringing/in-call/hold/unavailable/busy)
- Badge "DND" se ativo
- Chamada atual: `→ (11)99999` ou `← 1003 Carla`
- Timer da chamada

**Filtros:** busca + filtro de status.

### 5.4 OverviewPanel (admin-only)

**KPIs grandes:**
- Total logados / cadastrados
- Em chamada / em pausa / livres
- Filas ativas
- Chamadas em espera (soma)

**Gráficos:**
- Barras: ocupação por projeto (% em chamada)
- Lista: 5 chamadas em espera há mais tempo

**Permissão:** rota só visível para `user.role === "ADMIN"`. Item do menu escondido + redirect se acesso direto.

---

## 6. Performance

### 6.1 LiveTimer

40+ timers ativos seriam um problema (cada um agendando re-render independente). **Solução: um único `setInterval(1000)` global compartilhado via React Context** (`<LiveTickProvider>` no MonitoringShell). Cada `<LiveTimer startedAt={X}>` consome o tick via `useContext(LiveTickContext)` e calcula `Date.now() - startedAt` localmente. Sem dependência nova (Zustand etc.).

### 6.2 Re-render dos cards

- `React.memo` em `AgentCard`, `QueueCard`, `ExtensionCard`
- `useMemo` para listas filtradas em `agents-panel.tsx`
- WS message handler em `useMonitoringPanel` já faz updates granulares (setState por subject), evitando re-render do mundo

### 6.3 Volume

- ~40 agentes simultâneos máximo (estado real de produção)
- ~10 filas
- ~40 ramais
- React 18 + memoização lida sem problema

---

## 7. Plano de migração

```
FASE 0 — Refactor preparatório
  ├─ Mover <Layout> admin de (protected)/layout.tsx para cada page
  │   (ou para um (admin)/layout.tsx se preferir, decidir no plan)
  ├─ Smoke nas principais rotas admin (/team, /users, /pbx, /call-center, /queues)
  └─ Resultado: (protected)/layout.tsx só envolve com auth guard

FASE 1 — MonitoringShell + segment layout
  ├─ src/components/MonitoringShell.tsx
  ├─ src/app/(protected)/monitoring/layout.tsx
  ├─ Adapta as 4 pages para deixar de usar <Layout>
  └─ Resultado: /monitoring/* mostra layout dedicado

FASE 2 — Mock WS para modo demo
  ├─ src/lib/presentation/monitoring-ws/mock-panel.ts
  ├─ src/lib/presentation/monitoring-ws/mock-queues.ts
  ├─ src/lib/presentation/monitoring-ws/index.ts
  ├─ Modifica use-monitoring.ts para usar mock em demo
  └─ Resultado: hooks emitem dados sintéticos em demo

FASE 3 — Compartilhados + AgentsPanel
  ├─ src/modules/monitoring/_shared/*
  ├─ src/modules/monitoring/agents/*
  └─ Resultado: /monitoring/agentes funcional 1:1

FASE 4 — QueuesPanel
  ├─ src/modules/monitoring/queues/*
  └─ Resultado: /monitoring/filas funcional

FASE 5 — ExtensionsPanel
  ├─ src/modules/monitoring/extensions/*
  └─ Resultado: /monitoring/ramais funcional

FASE 6 — OverviewPanel
  ├─ src/modules/monitoring/overview/*
  ├─ Gate de admin no menu + redirect
  └─ Resultado: /monitoring/overview funcional, admin-only

FASE 7 — Polish + validação
  ├─ Ajustes visuais comparando com original
  ├─ Validação Playwright em modo demo
  ├─ Validação WS real (admin/123123)
  ├─ Smoke light + dark
  └─ Atualizar AGENTS.md
```

---

## 8. Validação

### 8.1 Por fase
- **TypeScript clean** após cada arquivo: `npx tsc --noEmit`
- **Smoke visual Playwright** após cada painel: navegação + snapshot

### 8.2 Critérios de aceitação

- [ ] Shell `/monitoring/*` é full-width sem sidebar lateral
- [ ] Header tem 3 zonas: voltar+logo / dropdown / dark mode+user
- [ ] Logo clicável volta para `/`
- [ ] Dropdown "Painéis" navega entre os 4 painéis
- [ ] Item "Overview" só aparece para admin
- [ ] **Agents**: 4 filtros multi-select + toggle deslogados + agrupamento por projeto + cards coloridos + AgentProfile sheet + ações de supervisor (modo demo bloqueia mutations)
- [ ] **Queues**: cards por fila com membros + waiting calls + timer ao vivo
- [ ] **Extensions**: grade compacta com estado + DND + chamada atual + timer
- [ ] **Overview**: KPIs + ranking de filas com espera (admin-only)
- [ ] **WS real** funciona com cookie auth (`admin/123123`)
- [ ] **Modo demo**: mock WS emite `initialize` + updates periódicos
- [ ] Tema light/dark respeitados em todos os componentes
- [ ] AGENTS.md atualizado com seção "Monitoramento"
- [ ] Refactor da Fase 0 não regrediu nenhuma rota admin

---

## 9. Riscos & mitigações

| Risco | Mitigação |
|---|---|
| Cookie cross-origin em dev local quebra WS | Confirmar admin/123123 antes de finalizar; usar `NEXT_PUBLIC_BACKEND_URL` correto |
| Refactor da Fase 0 regredindo rotas admin | Smoke obrigatório das principais antes da Fase 1; se sentir desconforto, alternativa é lógica condicional em `(protected)/layout.tsx` baseada em pathname |
| 40+ LiveTimers degradando performance | Único `setInterval` global compartilhado via Context |
| Re-render excessivo em update WS | `React.memo` + `useMemo` listas filtradas |
| Estado de filtros perdido no F5 | Aceitamos; URL persistence é tech debt para depois |

---

## 10. Tech debt assumido

- Filtros não persistem na URL (in-memory) — adicionável depois
- LiveTimer custom em vez de biblioteca (`react-timeago`, etc.) — controle total e zero dep
- Dark mode toggle dentro do shell pode duplicar lógica já existente — refactorar se já houver `<ThemeToggle>` no v2
- Em modo demo, ações de supervisor exibem toast mas não simulam alteração visual (agente continua em pausa); pode ser melhorado depois

---

## 11. Glossário

- **MonitoringShell**: shell de layout dedicado às rotas `/monitoring/*`
- **AgentProfile**: SlideOver lateral com detalhes do agente (clicar no card)
- **LATE**: agente excedeu o limite da pausa
- **LOCKED**: agente excedeu o limite + tolerância (supervisor deve desbloquear)
- **DND** (Do Not Disturb): ramal não atende automaticamente
- **Live timer**: contador atualizando a cada 1s mostrando tempo decorrido desde `startedAt`
- **AgentStatusAlias**: enum de status do agente (disponivel, ocupado, pausa_produtiva, etc.)
