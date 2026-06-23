# Painéis de Monitoramento — Refactor para Paridade com `ez-call-front`

> **Status:** v2 já tem implementação inicial dos 4 painéis (entregue em 2026-05-16). Após review com screenshots de produção do `ez-call-front`, foi identificado que a estrutura visual e o paradigma de filtros divergem da referência. Esta spec define o refactor.
>
> **Não-destrutivo**: infra WS (mock + hooks + tipos) e shell são preservados. Refator é só sobre os componentes de panel.

**Data:** 2026-05-17
**Autores:** Brainstorming com o user, baseado em 7 screenshots do `ez-call-front` em produção.

---

## 1. Contexto e motivação

A implementação atual (`docs/superpowers/specs/2026-05-16-monitoring-panels-design.md`) entregou 4 painéis funcionais (Agentes, Filas, Ramais, Overview) com WS mock para apresentação, mas:

1. **Filtros estão inline** no `PanelHeader` (multi-selects + toggles visíveis sempre). O ez-call-front usa **SlideOver** ("Opções do Monitoramento") acessado por ícone hambúrguer.
2. **Agentes está em cards agrupados** por projeto. O ez-call-front usa **tabela densa** com colunas Nome/Projeto/Turno/Ramal/DND/Status/Tempo/Número.
3. **Header não tem KPI strip**. O ez-call-front mostra 5 cards horizontais (Operadores/Ociosos/Em Pausa/Discando/Em Ligação) no header de Agentes; 4 cards em Ramais; 2 em Filas.
4. **`/monitoring` redireciona para `/monitoring/agentes`** — não é um Dashboard real. O ez-call-front tem `/monitoring` como Dashboard com 2 sections (Projetos / Departamentos), cada uma com 4 KPIs + MultiSelect + **chart de linha** acumulando snapshots a cada 1s (Recharts no v2; ApexCharts no original).
5. **Filas não tem empty state** com prompt forte "Selecione fila(s)...". O ez-call-front mostra um botão central CTA antes de ter filas selecionadas.

**Princípios não-negociáveis:**
- Não inventar componentes — usar **catalogado** (`FilterDrawer`, `SlideOver`, `Switch`, `KpiCard`, `DataTable`, `MultiSelectStandalone`) e Recharts (já instalado).
- Preservar 100% da infra WS atual (`use-monitoring.ts`, mock WS, tipos).
- TypeScript estrito sem suprimir nada.

---

## 2. Inventário de componentes prontos (do v2)

Confirmado via inspeção:

| Necessidade | Componente catalogado | Path |
|---|---|---|
| Drawer lateral de filtros | `FilterDrawer` (wrappa `SlideOver`) | `src/components/FilterDrawer.tsx` |
| Drawer lateral genérico | `SlideOver` | `src/components/SlideOver.tsx` |
| Toggle | `Switch` standalone | `src/components/Form/Fields/Switch.tsx` |
| KPI card com label+valor+ícone+cor | `KpiCard` | `src/components/dashboard/KpiCard.tsx` |
| Tabela | `DataTable.Root/Header/HeaderRow/HeaderCell/Body/Row/Cell` | `src/components/DataTable/` |
| MultiSelect fora de Form | `MultiSelectStandalone` | `src/modules/monitoring/_shared/multi-select-standalone.tsx` |
| Chart de linha | Recharts (`AreaChart`/`LineChart`) — exemplo em `TemporalCallChart.tsx` | dep instalada |
| Hambúrguer | `Menu` de `lucide-react` | dep instalada |

**Já existem e preservamos:**
- `MonitoringShell` (top-bar do segment) — apenas confirmar entry "Dashboard" no menu, que já está lá.
- `_shared/{live-timer-context, live-timer, status-utils, connection-indicator}.tsx`
- `_shared/multi-select-standalone.tsx`
- `agents/{agent-utils, agent-status-badge, agent-profile-sheet}.tsx` (mantemos sheet ao clicar na linha)
- `use-monitoring.ts` (incluindo `processPanelMessage`/`processQueuesMessage`)
- `lib/presentation/monitoring-ws/*` (mock WS)

**Substituímos:**
- `_shared/panel-header.tsx` — vira shell de header (título + connection + slot KPI + slot hambúrguer); filtros saem.
- `agents/agents-panel.tsx` — grouping vira tabela.
- `agents/agent-card.tsx` — perde papel de apresentação principal; pode permanecer só para profile sheet (ou ser deletado se profile usar layout próprio).
- `agents/agent-filters.tsx` — vira `agent-options-sheet.tsx` (conteúdo do FilterDrawer).
- `queues/queues-panel.tsx` — adiciona empty state + KPI strip; filtros saem para drawer.
- `extensions/extensions-panel.tsx` — KPI strip + grid mais denso; filtros saem para drawer.
- `overview/overview-panel.tsx` — **rewrite completo** para virar Dashboard real (renomear arquivo para `dashboard/dashboard-panel.tsx`).

**Adicionamos:**
- `_shared/kpi-strip.tsx` — wrap horizontal de KPIs no header.
- `_shared/options-drawer.tsx` (opcional — wrapper sobre `FilterDrawer` com defaults visuais do monitoramento, ou usar `FilterDrawer` direto).
- `dashboard/section-card.tsx` — section "Projetos"/"Departamentos" com KPIs + MultiSelect + Chart.
- `dashboard/realtime-line-chart.tsx` — Recharts acumulando snapshots WS a cada 1s.
- `dashboard/dashboard-panel.tsx` — orquestrador.
- 4 `*-options-sheet.tsx` (um por painel — agents/queues/extensions/dashboard).

---

## 3. Estrutura por painel

### 3.1 Dashboard (`/monitoring`)

**Rota:** `src/app/(protected)/monitoring/page.tsx` — remover redirect, renderizar `<DashboardPanel />`.

**Layout:**

```
┌─────────────────────────────────────────────────────────────────┐
│ [ConnectionIndicator] Dashboard de Monitoramento                │
│ ┌──── toggles ────┐                                  ┌─[hamb.]─┐│
│ │ [×] Projetos    │                                              │
│ │ [×] Departamentos                                              │
│ └─────────────────┘                                              │
├─────────────────────────────────────────────────────────────────┤
│ PROJETOS                                                         │
│ ┌──Orig.──┐ ┌─Em lig.─┐ ┌─Recebendo─┐ ┌─Indisp.─┐                │
│ │   N     │ │    N    │ │     N     │ │   292   │                │
│ └─────────┘ └─────────┘ └───────────┘ └─────────┘                │
│ MultiSelect [23 projetos selecionados ▼]                        │
│ ┌─── Chart Recharts (linha) ──────────────────────────────────┐ │
│ │  Eixo X: tempo (HH:mm:ss) • Eixo Y: contagem                │ │
│ │  Séries: Originando, Em ligação, Recebendo, Indisponível    │ │
│ │  Acumula últimos 10 snapshots (1s tick)                     │ │
│ └─────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│ DEPARTAMENTOS                                                    │
│ (mesma estrutura)                                                │
└─────────────────────────────────────────────────────────────────┘
```

**Toggles (Projetos / Departamentos):** dois `Switch` standalone no header controlam visibilidade das sections. Estado local (não persistido). Pelo menos uma section deve estar visível (defesa).

**SlideOver "Opções do Monitoramento — Dashboard":**
- Tela cheia / Fullscreen (toggle — opcional, podemos pular nesta iteração se não houver hook de fullscreen)
- Seleção de Projetos (MultiSelect)
- Seleção de Departamentos (MultiSelect)
- Toggle "Mostrar apenas com chamadas ativas"

**Dados / Chart:**
- Fonte: `useMonitoringPanel()` (já existe). Cada tick (1s), derivar contagem de ramais por `status_id`:
  - 4 = Originando
  - 5 = Recebendo
  - 6 = Em ligação
  - "Indisponível" = ramais não-logados (status_id null/0)
- Acumular em buffer client-side de 10 amostras (slice -10).
- 1 chart por section; o chart filtra por projeto/departamento selecionado no MultiSelect.

**Edge case:** se WS está desconectado, chart mostra histórico congelado + badge "Reconectando" — sem limpar a série.

### 3.2 Agentes (`/monitoring/agentes`)

**Rota:** `src/app/(protected)/monitoring/agentes/page.tsx` — sem mudança (renderiza `<AgentsPanel />`).

**Layout:**

```
┌─────────────────────────────────────────────────────────────────┐
│ [Conn] Agentes • atualizado às HH:mm:ss               [≡ hamb.] │
├─────────────────────────────────────────────────────────────────┤
│ ┌Operadores┐ ┌Ociosos┐ ┌Em Pausa┐ ┌Discando┐ ┌Em Ligação┐       │
│ │   251    │ │   0   │ │   1    │ │   0    │ │    0    │       │
│ └──────────┘ └───────┘ └────────┘ └────────┘ └─────────┘       │
├─────────────────────────────────────────────────────────────────┤
│ ┌─ DataTable ─────────────────────────────────────────────────┐ │
│ │ Nome | Projeto | Turno | Ramal | DND | Status      | Tempo │ │
│ │ Ana  | Vendas  | INT   | 1001  |  —  | [Disponível]| 00:42 │ │
│ │ ...                                                          │ │
│ └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

**KPI cards (5):**
- **Operadores:** total de agentes logados (com extensão registrada)
- **Ociosos:** agentes idle ≥ N minutos (configurável via drawer, default 3)
- **Em Pausa:** agentes com `eventStatus[id].pause_id` ativo
- **Discando:** ramais com `status_id == 4` (Originando)
- **Em Ligação:** ramais com `status_id ∈ {5, 6}` (Recebendo + Em ligação)

Cores (vindo do `KpiCard` tones): `indigo` / `gray` / `red` / `amber` / `green`.

**Tabela (`DataTable`):**
- Colunas: Nome · Projeto · Turno · Ramal · DND · Status · Tempo · Número
- Status = pílula colorida (reusa `AgentStatusBadge`)
- Tempo = duração desde `startedAt` da última mudança (LiveTimer)
- Número = `caller_id` ou destino da chamada ativa, "—" se idle
- Click na linha abre `AgentProfileSheet` (preservado)
- Zebra rows via classe Tailwind do `DataTable.Row`

**SlideOver "Opções do Monitoramento — Agentes":**
- `Select` Nome/Ramal (busca)
- `Select` Turno (INTEGRAL / MANHÃ / TARDE)
- `MultiSelectStandalone` Projetos
- Checkboxes Status (max 4 — Disponível/Em Pausa/Em Ligação/Ociosos)
- `Switch` "Ociosos" + input minutos (mín 3)
- `Switch` "Mostrar Deslogados"
- Botão "Aplicar" + "Limpar Filtros" (já inclusos pelo `FilterDrawer`)

### 3.3 Filas (`/monitoring/filas`)

**Layout vazio (nenhuma fila selecionada):**

```
┌─────────────────────────────────────────────────────────────────┐
│ [Conn] Filas                                          [≡ hamb.] │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│              ┌───────────────────────────────────┐              │
│              │   Selecione a(s) fila(s) no       │              │
│              │   menu lateral                     │              │
│              │            [Abrir ▶]              │              │
│              └───────────────────────────────────┘              │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Layout com filas selecionadas:**

```
┌─────────────────────────────────────────────────────────────────┐
│ [Conn] Filas                                          [≡ hamb.] │
├─────────────────────────────────────────────────────────────────┤
│ ┌Falando┐ ┌Em espera┐                                            │
│ │   3   │ │    7    │                                            │
│ └───────┘ └─────────┘                                            │
├─────────────────────────────────────────────────────────────────┤
│ Grid de QueueCard por fila selecionada (mesmo card atual)       │
└─────────────────────────────────────────────────────────────────┘
```

**SlideOver "Opções do Monitoramento — Filas":**
- `MultiSelectStandalone` Filas (até 5)
- Checkboxes Status (max 4)
- `Switch` Exibir Indisponíveis/Offline
- `Switch` Exibir Agentes
- `Switch` Exibir Ramais
- `Switch` Ociosos + input minutos

### 3.4 Ramais (`/monitoring/ramais`)

**Layout:**

```
┌─────────────────────────────────────────────────────────────────┐
│ [Conn] Ramais                                         [≡ hamb.] │
├─────────────────────────────────────────────────────────────────┤
│ ┌Ramais┐ ┌Originando┐ ┌Recebendo┐ ┌Em Ligação┐                   │
│ │  67  │ │    0     │ │    0    │ │    0    │                   │
│ └──────┘ └──────────┘ └─────────┘ └─────────┘                   │
├─────────────────────────────────────────────────────────────────┤
│ Grid 5-col de cards compactos (Ramal · Nome · Status · Tempo)   │
│ Agrupado por Departamento ou Projeto (opcional)                 │
└─────────────────────────────────────────────────────────────────┘
```

**Card compacto:** menor que o atual, layout vertical: número grande em cima, nome embaixo, status + tempo no rodapé.

**SlideOver "Opções do Monitoramento — Ramais":**
- `Switch` Exibir Indisponíveis/Offline
- `Switch` "Exibir selecionados Projetos"
- `Switch` "Exibir selecionados Departamentos"
- `Switch` Agrupar Ramais por Departamento
- `Switch` Agrupar Ramais por Projeto
- (FILTROS) `MultiSelectStandalone` Projeto
- (FILTROS) `MultiSelectStandalone` Departamentos
- `Switch` Ociosos + input minutos

### 3.5 Overview

Deixar o atual `/monitoring/overview` desabilitado (página "Não disponível") ou remover a rota — o Dashboard vira a página principal. **Decisão:** remover o item de menu do `MonitoringShell` para Overview (mantendo `Dashboard`, `Agentes`, `Filas`, `Ramais`).

---

## 4. Componentes novos a criar

| Componente | Path | Resp. |
|---|---|---|
| `KpiStrip` | `src/modules/monitoring/_shared/kpi-strip.tsx` | Wrapper horizontal de N `KpiCard` (responsivo). Aceita `items: { label, value, tone, icon }[]`. |
| `OptionsButton` | `src/modules/monitoring/_shared/options-button.tsx` | Botão hambúrguer (ícone `Menu`) com badge de count de filtros. Abre drawer. |
| `RealtimeLineChart` | `src/modules/monitoring/dashboard/realtime-line-chart.tsx` | Recharts LineChart que acumula snapshots de série em buffer fixo (10 ticks). Props: `data`, `series[]`, `height`. |
| `DashboardSection` | `src/modules/monitoring/dashboard/section.tsx` | "Projetos" ou "Departamentos" — composto de KpiStrip + MultiSelect + RealtimeLineChart. |
| `DashboardPanel` | `src/modules/monitoring/dashboard/dashboard-panel.tsx` | Orquestrador da nova rota raiz. |
| `AgentTable` | `src/modules/monitoring/agents/agent-table.tsx` | DataTable com 8 colunas + click abre profile sheet. |
| `AgentOptionsSheet` | `src/modules/monitoring/agents/agent-options-sheet.tsx` | Conteúdo do FilterDrawer para Agentes. |
| `QueueOptionsSheet` | `src/modules/monitoring/queues/queue-options-sheet.tsx` | Idem Filas. |
| `ExtensionOptionsSheet` | `src/modules/monitoring/extensions/extension-options-sheet.tsx` | Idem Ramais. |
| `QueuesEmptyState` | `src/modules/monitoring/queues/queues-empty-state.tsx` | Prompt central + CTA "Abrir opções". |
| `ExtensionCardCompact` | `src/modules/monitoring/extensions/extension-card-compact.tsx` | Card denso para grid 5-col. |

---

## 5. Mudanças em arquivos existentes

| Arquivo | Mudança |
|---|---|
| `src/modules/monitoring/_shared/panel-header.tsx` | Simplifica: vira shell horizontal com 3 slots (esquerda: título+connection, centro: vazio, direita: hambúrguer). Remove slot inline de filtros. |
| `src/modules/monitoring/agents/agents-panel.tsx` | Substitui grouping por cards → KpiStrip + AgentTable. Filtros vão para drawer. |
| `src/modules/monitoring/queues/queues-panel.tsx` | Adiciona empty state, KpiStrip, drawer. Mantém QueueCard. |
| `src/modules/monitoring/extensions/extensions-panel.tsx` | KpiStrip, agrupamento opcional, drawer, troca ExtensionCard por ExtensionCardCompact. |
| `src/app/(protected)/monitoring/page.tsx` | Remove redirect. Renderiza `<DashboardPanel />`. |
| `src/app/(protected)/monitoring/overview/page.tsx` | **Remove** (deletar arquivo) ou mantém com "Não disponível". Decisão: remover. |
| `src/components/MonitoringShell.tsx` | Verifica menu — remove entry "Overview" se houver. |

**Não mexer:**
- `use-monitoring.ts` (hooks + processadores)
- `lib/presentation/monitoring-ws/*`
- Tipos WS
- `_shared/{live-timer-*, status-utils, connection-indicator}.tsx`
- `_shared/multi-select-standalone.tsx`
- `agents/{agent-utils, agent-status-badge, agent-profile-sheet}.tsx`
- `queues/queue-card.tsx`, `queues/waiting-call-row.tsx`, `queues/queue-member-row.tsx`

---

## 6. Padrão de filtros (estado e persistência)

Cada panel mantém estado local de filtros em `useState`. Quando o drawer fecha via "Aplicar", o estado é commitado para o panel state e os dados são refiltrados. Quando "Limpar Filtros", volta para defaults.

**Não persistimos em localStorage** nesta iteração — usuário re-seleciona ao reabrir. (Pode virar follow-up.)

**Badge no botão hambúrguer:** mostra contagem de filtros ativos (≠ default). 0 = sem badge, 1+ = badge numérico.

---

## 7. Realtime chart — detalhes técnicos

```ts
// Pseudo do hook
function useChartSeries(panel: PanelState, selectedKeys: string[]) {
  const [buffer, setBuffer] = useState<ChartSample[]>([]);

  useEffect(() => {
    const tick = setInterval(() => {
      const now = new Date();
      const sample: ChartSample = {
        t: format(now, "HH:mm:ss"),
        originando: countByStatus(panel, 4, selectedKeys),
        recebendo: countByStatus(panel, 5, selectedKeys),
        emLigacao: countByStatus(panel, 6, selectedKeys),
        indisponivel: countOffline(panel, selectedKeys),
      };
      setBuffer((b) => [...b, sample].slice(-10));
    }, 1000);
    return () => clearInterval(tick);
  }, [panel, selectedKeys]);

  return buffer;
}
```

Recharts `LineChart` com 4 séries. Tooltip customizado mostra valores na hora exata.

**Empty state do chart:** "Aguardando dados..." quando buffer.length === 0.

---

## 8. Testes e validação

- **TypeScript:** `npx tsc --noEmit` deve passar sem erros após cada task.
- **Playwright smoke:** após implementação completa, validar 4 rotas (`/monitoring`, `/agentes`, `/filas`, `/ramais`) em modo apresentação ligado.
- **Validação visual:** comparar screenshots com `ez-call-front` reference imagens.

---

## 9. Risco e escopo

**Fora de escopo desta iteração:**
- Persistência de filtros (localStorage)
- Fullscreen real (API browser fullscreen)
- Filtros aplicados via URL (deep links)
- Permissões granulares por painel (admin vs supervisor vs operador)

**Riscos:**
- Recharts re-render a cada tick de 1s pode causar jank em listas grandes. Mitigação: memoizar series; usar `<LineChart isAnimationActive={false}>` para evitar transição.
- `DataTable` catalogada precisa suportar zebra rows; se não, adicionar classe.

---

## 10. Critérios de aceite

1. `/monitoring` renderiza Dashboard com 2 sections (Projetos + Departamentos), cada uma com 4 KPIs + MultiSelect + Recharts (linha) acumulando 10 amostras.
2. `/monitoring/agentes` mostra 5 KPI cards + DataTable com 8 colunas, sem filtros inline. Hambúrguer abre SlideOver com 6 controles.
3. `/monitoring/filas` mostra empty state quando vazio + 2 KPI cards + grid de QueueCard quando preenchido. Hambúrguer abre SlideOver com 6 controles (filas, status, 3 toggles de membros, ociosos com minutos).
4. `/monitoring/ramais` mostra 4 KPI cards + grid 5-col denso + agrupamento opcional. Hambúrguer abre SlideOver com 9 controles.
5. Zero erro TypeScript.
6. Modo apresentação funciona em todos os painéis (mock WS contínuo).
7. AGENTS.md atualizado descrevendo o novo layout.

---

## 11. Decisões registradas

- **Chart lib:** Recharts (já no v2)
- **Chart data:** volume em tempo real (acumulação client-side, 10 snapshots @ 1s — mesma estratégia do ez-call-front)
- **Filtros:** `FilterDrawer` catalogado (não inventar SlideOver custom)
- **Agentes:** `DataTable` (não cards)
- **Overview:** remover rota (Dashboard é a "home" do monitoramento)
- **Execução:** Subagent-Driven Development
