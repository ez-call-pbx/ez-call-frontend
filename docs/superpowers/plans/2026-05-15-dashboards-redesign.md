# Dashboards Redesign — Plan

> **Status:** ✅ **Concluído** em 2026-05-15. Home + Monitoring + PBX + Call Center + Call Records + **Filas (dashboard nova)** refatorados com Honest UI. SLA mantida (listagem, sem dashboard). 9 arquivos órfãos deletados.

**Goal:** Replicar a estética pastel/profissional da Home (validada em `?mock=1`) em todos os dashboards do EzCall, reutilizando 100% dos componentes catalogados em `@/components/dashboard/*` (nada de duplicar `<Card>`, `<KpiRow>`, etc.).

**Architecture:** Pipeline de dados único — backend (formato Redis-nested 3-níveis) → `lib/dashboard-shape.ts` (funções puras) → adapter por módulo em `lib/api/*` (`getDashboardCanonical()`) → hooks SWR → componentes catalogados consomem shape canônico (`HomeDashboard` / `ModuleDashboard`). Flag `?mock=1` ativa fixtures sem alterar pipeline.

**Tech Stack:** Next.js 14 App Router · React 18 · Recharts · SWR · Tailwind + shadcn/ui · paleta pastel `CHART_COLORS` (cold-steel ez-call-bi).

---

## Decisões aprovadas (referência durável)

Estas decisões foram aprovadas antes da compactação de contexto. Ficam aqui para não perdermos referência.

| # | Decisão | Quando | Status |
|---|---|---|---|
| D1 | Manter Recharts (não migrar pra ApexCharts) | 2026-05-13 | ✅ |
| D2 | Mock como default em dev via `?mock=1` (query param) | 2026-05-13 | ✅ implementado |
| D3 | Layout-alvo PBX: 4 KPIs / Temporal / Top 4 dept + Ver todos / Donut + StatusList ramais | 2026-05-13 | 📋 a executar |
| D4 | Call Center: espelho de PBX (Agentes online / TM pausa / Distrib status agente / Top operadores) | 2026-05-13 | 📋 a executar |
| D5 | Filas, Records, Monitoring: visual igual ao legado; **modernizar componentes** consumidos | 2026-05-13 | 📋 a executar |
| D6 | Cores: paleta pastel cold-steel ez-call-bi (`CHART_COLORS` + `PIE_COLORS`) | 2026-05-14 | ✅ |
| D7 | Sidebar `#fafafa` + main branco + logo cores originais | 2026-05-15 | ✅ |
| D8 | KpiCard com pílula de ícone + delta ↑↓ ou progress bar (sem comparativo quando backend não envia) | 2026-05-14 | ✅ |
| D9 | Sparkline SVG line curva (não bullets) na largura do card | 2026-05-14 | ✅ |
| D10 | `DonutSummary` no catálogo: PBX/CC têm donut "ramais por departamento" / "agentes por projeto"; Call Records tem donut "categoria de chamada" | 2026-05-15 | 📋 criar componente |

---

## Layout-alvo por dashboard

Cada seção descreve a **estrutura visual final** (do mais alto pro mais baixo na página). Componentes catalogados em **negrito**.

### 1. Home (✅ feito)

1. **Header** `Bom dia, X · Hoje, HH:MM`
2. **KpiRow cols=4**: Chamadas hoje · Taxa atendimento · Ramais ativos (progress) · Agentes online
3. **TemporalCallChart** com seletor `[12h] [24h] [7d]` (visual)
4. **TopNGrid** Departamentos · top 4 + Ver todos
5. **TopNGrid** Projetos · top 4 + Ver todos

### 2. Monitoring (P · refactor rápido)

Estrutura **idêntica ao legado** (só `KpiRow` de status em tempo real). Sem gráficos.

1. **Header** com indicador de conexão (Wifi/WifiOff + timestamp) — _custom, não tem catalogado equivalente_
2. **KpiRow cols=4**: Agentes Logados · Em Pausa · Ligações Ativas · Solicitações Desbloqueio

**Refactor:** trocar `StatCard` local → `KpiCard`, `<div grid>` → `<KpiRow>`, wrapper → `<DashboardLayout>`. Dados via `useMonitoringPanel()` (WebSocket, não REST — sem adapter necessário).

### 3. PBX (M · blueprint para CC)

1. **Header** "PABX · Visão consolidada"
2. **KpiRow cols=4**: Total chamadas · Taxa atendimento (%) · Taxa abandono (%) · Tempo médio (m:ss)
3. **TemporalCallChart** full-width — série consolidada de chamadas
4. **TopNGrid** Departamentos · top 4 + Ver todos
5. **Row 2-col**: **DonutSummary** "Distribuição por tipo" (INCOMING/OUTGOING/INTERNAL/EXTENSIONQUEUE) · **StatusList** "Status dos Ramais" (tempo real — merge HTTP + WS)

**Refactor:**
- Substituir view `pbx-dashboard.tsx` inteira
- Completar `pbxApi.getDashboardCanonical()` (esqueleto já existe)
- Criar `mockPbxRaw` espelhando `mockHomeDepartmentsRaw`
- **Deletar** `pbx-call-chart.tsx`, `pbx-department-overview.tsx` (~150 linhas Recharts inline)

### 4. Call Center (M · cheap, espelho PBX)

1. **Header** "Call Center · Visão consolidada"
2. **KpiRow cols=4**: Agentes online · Tempo médio pausa (m:ss) · Distribuição status agente (%) · Top operador (nome)
3. **TemporalCallChart** full-width — série consolidada
4. **TopNGrid** Projetos · top 4 + Ver todos
5. **Row 2-col**: **DonutSummary** "Distribuição de chamadas" · **StatusList** "Status dos Agentes"

**Refactor:** copy-paste de PBX trocando labels (`total_agents` ↔ `total_extensions`, `projects` ↔ `departments`). Usa o mesmo `adaptModuleDashboard()` genérico criado pra PBX.
- **Deletar** `cc-call-chart.tsx`, `cc-project-overview.tsx`

### 5. Call Records (M · donut categórico)

1. **Header** "Registros · Visão consolidada"
2. **KpiRow cols=4**: Recebidas · Realizadas · Internas · Taxa Atendimento (%)
3. **TemporalCallChart** full-width — série temporal por categoria
4. **DonutSummary** "Distribuição por tipo de chamada" — pie categórico (Recebida / Realizada / Interna)

**Refactor:** `call-records-dashboard.tsx` reescrita usando catálogo. **Deletar** `call-records-call-chart.tsx`, `call-records-overview-chart.tsx`.

### 6. Filas (D5 — manter como legado, modernizar componentes)

Manter estrutura visual existente. Apenas trocar `<MetricCard>` local → `<KpiCard>`, `<div className="rounded-lg border ...">` → `<Card>`. Sem reorganização de layout.

### 7. Operador (`(agent)/operador/dashboard`) — fora deste plano

Não impacta admins/gestores. Tratamento separado se necessário no futuro.

---

## Backlog técnico

### Fase A — Catálogo (criar 2 componentes novos)

#### A1. `DonutSummary` em `@/components/dashboard/DonutSummary.tsx`

Consome `DonutSlice[]` (já existe em `dashboard-shape.ts`). Recharts `<PieChart>` com:
- Cores via `PIE_COLORS` (paleta pastel)
- Stroke 0, inner-radius 60%, outer-radius 90%
- Tooltip refinado igual ao TemporalCallChart
- Legenda lateral com pílula clicável mostrando label + valor + %
- Empty state: "Sem dados para o período."

Files:
- Create: `src/components/dashboard/DonutSummary.tsx`
- Modify: `src/components/dashboard/index.ts` (export)
- Modify: `src/components/index.ts` (re-export do barrel principal)

#### A2. `StatusList` em `@/components/dashboard/StatusList.tsx`

Lista compacta com bolinha colorida + nome + status textual. Consome `{ id, name, status: 'available'|'busy'|'offline'|'paused' }[]`. Status palette:

- `available` → `CHART_COLORS.success` (sage teal)
- `busy` → `CHART_COLORS.warning` (pale gold)
- `paused` → `CHART_COLORS.info` (slate cyan)
- `offline` → `CHART_COLORS.muted` (blue-grey)

Suporta filtragem por status (chip toggle no header). Empty state padrão.

Files:
- Create: `src/components/dashboard/StatusList.tsx`
- Modify: `src/components/dashboard/index.ts`, `src/components/index.ts`

### Fase B — Adapter genérico (DRY entre PBX/CC)

#### B1. `adaptModuleDashboard()` em `src/lib/dashboard-shape.ts`

Função genérica que recebe payload bruto `{ calls_*: NestedStats, *Ativos: {id: {name, count}}, *AtivosGraph: {series, labels} }` + um mapa de opções (`labels`, `module`) e devolve `ModuleDashboard` canônico. Substitui adapters duplicados de PBX e CC.

Files:
- Modify: `src/lib/dashboard-shape.ts` (add fn)
- Modify: `src/lib/api/pbx.ts` (refactor `getDashboardCanonical()` pra usar a fn)
- Create: `src/lib/api/call-center.ts` adapter equivalente

#### B2. Mocks novos em `src/lib/api/mocks/dashboards.ts`

Já existem `mockPbxDashboardRaw` e `mockCallCenterDashboardRaw`. Verificar se contemplam:
- Donut categórico (distribuição por tipo de chamada)
- Status de ramais/agentes (lista pra StatusList)

Se não contemplam, estender as factories.

Files:
- Modify: `src/lib/api/mocks/dashboards.ts`
- Modify: `src/lib/api/call-records.ts` (mock pra registros)
- Modify: `src/lib/api/monitoring.ts` (mock pra monitoring se aplicável)

### Fase C — Refactor das views (ordem)

1. **Monitoring** (P): só trocar componentes locais por catalogados. Sem adapter. ~20min.
2. **PBX** (M): nova view + adapter + mock + deletar `pbx-call-chart.tsx`, `pbx-department-overview.tsx`. ~1h.
3. **Call Center** (M-cheap): espelho de PBX. ~30min.
4. **Call Records** (M): nova view + adapter + mock. ~45min.
5. **Filas** (P): modernizar componentes consumidos, mantendo layout. ~30min.

---

## Tasks

### Task 1: Criar `DonutSummary` no catálogo

**Files:**
- Create: `src/components/dashboard/DonutSummary.tsx`
- Modify: `src/components/dashboard/index.ts`
- Modify: `src/components/index.ts`

Steps:
1. Implementar componente com Recharts PieChart, paleta PIE_COLORS, legenda lateral, tooltip refinado, empty state
2. Type-check `npx tsc --noEmit`
3. Export no barrel

### Task 2: Criar `StatusList` no catálogo

**Files:**
- Create: `src/components/dashboard/StatusList.tsx`
- Modify: `src/components/dashboard/index.ts`
- Modify: `src/components/index.ts`

Steps:
1. Implementar lista com bolinha colorida + nome + status, filtragem por chip, empty state
2. Type-check
3. Export no barrel

### Task 3: Adapter genérico `adaptModuleDashboard()`

**Files:**
- Modify: `src/lib/dashboard-shape.ts`
- Modify: `src/lib/api/pbx.ts` (refactor existente)
- Create: `src/lib/api/call-center.ts` adapter
- Modify: `src/lib/api/mocks/dashboards.ts` (validar/estender mocks)

Steps:
1. Implementar `adaptModuleDashboard(raw, { labels, module })`
2. Refactor `pbxApi.getDashboardCanonical()` pra usar a fn
3. Adicionar `callCenterApi.getDashboardCanonical()` reutilizando a fn
4. Type-check

### Task 4: Refactor Monitoring (warm-up)

**Files:**
- Modify: `src/modules/monitoring/dashboard/monitoring-dashboard.tsx`

Steps:
1. Trocar `StatCard` local por `<KpiCard>` (4x)
2. Trocar wrapper grid por `<KpiRow cols={4}>`
3. Envolver tudo em `<DashboardLayout>`
4. Manter header de conexão (Wifi/WifiOff) como JSX custom — não tem catalogado
5. Type-check + verificação visual

### Task 5: Refactor PBX (blueprint)

**Files:**
- Modify: `src/views/Pbx.tsx`
- Modify: `src/lib/api/pbx.ts` (completar `getDashboardCanonical()`)
- Modify: `src/lib/api/mocks/dashboards.ts` (estender se necessário)
- Modify: `src/hooks/use-pbx.ts` (hook canônico)
- Delete: `src/modules/pbx/dashboard/pbx-call-chart.tsx`
- Delete: `src/modules/pbx/dashboard/pbx-department-overview.tsx`
- Possivelmente delete: `src/modules/pbx/dashboard/pbx-dashboard.tsx` se a view absorver tudo

Steps:
1. Definir `usePbxOverview()` (espelho de `useHomeOverview()`)
2. Reescrever `views/Pbx.tsx` com KpiRow + TemporalCallChart + TopNGrid + Row 2-col (DonutSummary + StatusList)
3. Deletar arquivos obsoletos
4. Type-check + screenshot visual

### Task 6: Refactor Call Center (espelho)

**Files:**
- Modify: `src/views/CallCenter.tsx`
- Modify: `src/lib/api/call-center.ts` (adicionar `getDashboardCanonical()`)
- Modify: `src/hooks/use-call-center.ts`
- Delete: `src/modules/call-center/dashboard/cc-call-chart.tsx`
- Delete: `src/modules/call-center/dashboard/cc-project-overview.tsx`

Steps:
1. Copy-paste de `views/Pbx.tsx` trocando labels
2. Adapter + mock análogo
3. Type-check + screenshot

### Task 7: Refactor Call Records

**Files:**
- Modify: `src/views/CallRecords.tsx` (ou equivalente)
- Modify: `src/lib/api/call-records.ts` (adicionar `getDashboardCanonical()`)
- Delete: `src/modules/call-records/dashboard/call-records-call-chart.tsx`
- Delete: `src/modules/call-records/dashboard/call-records-overview-chart.tsx`

Steps:
1. Reescrever view com KpiRow + TemporalCallChart + DonutSummary categórico
2. Adapter + mock
3. Type-check + screenshot

### Task 8: Modernizar Filas

**Files:**
- Modify: `src/views/Queues.tsx` (ou módulo equivalente — confirmar)

Steps:
1. Substituir `MetricCard` local por `<KpiCard>`
2. Substituir `<div className="rounded-lg border bg-card p-6 shadow-sm">` por `<Card>`
3. Manter layout existente
4. Type-check

---

## Validação visual

Após cada Task de refactor de view:
1. `npx tsc --noEmit` deve sair limpo
2. Screenshot Playwright em `?mock=1` (Home pattern já validado)
3. User confirma antes de avançar pra próxima view

---

## Files que provavelmente serão deletados ao fim do plano

- `src/modules/pbx/dashboard/pbx-call-chart.tsx`
- `src/modules/pbx/dashboard/pbx-department-overview.tsx`
- `src/modules/call-center/dashboard/cc-call-chart.tsx`
- `src/modules/call-center/dashboard/cc-project-overview.tsx`
- `src/modules/call-records/dashboard/call-records-call-chart.tsx`
- `src/modules/call-records/dashboard/call-records-overview-chart.tsx`
- Possivelmente `src/modules/pbx/dashboard/pbx-dashboard.tsx`, `cc-dashboard.tsx`, `call-records-dashboard.tsx` se as views absorverem tudo

Total estimado: 6-9 arquivos / ~600 linhas de Recharts inline removidos.

---

## Resultado final (2026-05-15)

### Decisões executadas

1. **Honest UI adotada** (Caminho A na decisão do user): KpiCards mostram apenas métricas que o backend realmente envia. Sem TMA, sem comparativo "vs ontem", sem TM pausa.
2. **Rótulo temporal único**: "Últimas 24 horas · atualizado HH:MM" em todas as views. Backend grava buckets de 10min com TTL 24h, então a janela real é 24h rolling.
3. **Donut sai do PBX/CC**: substituído por TopNGrid (10+ deptos/projetos = cardinalidade errada para donut).
4. **Donut fica no Call Records**: 2 fatias fixas (Recebidas vs Realizadas).
5. **Adapter genérico**: `adaptModuleDashboard()` compartilhado entre PBX e Call Center (mesma estrutura, só renomeia keys). Call Records tem adapter próprio porque agrega 3 maps (projects/departments/queues).

### Componentes catalogados criados ou refinados

- `DonutSummary` (novo) — Pie/Donut com `PIE_COLORS` pastel, activeShape expandido, legenda em pílulas clicáveis.
- `StatusList` (novo) — Lista com status (available/busy/paused/offline) + chip toggle. Pronto para uso futuro.
- `adaptModuleDashboard()` (novo) em `lib/dashboard-shape.ts` + sub-tipo `breakdown` no `ModuleDashboard` para preservar answered/no_answered granulares.

### Views atualizadas

- `views/Dashboard.tsx` (Home) — referência visual aprovada (anteriormente).
- `modules/monitoring/dashboard/monitoring-dashboard.tsx` — KpiRow + KpiCard pastel (warm-up).
- `views/Pbx.tsx` — KpiRow 4× + TemporalCallChart full-width + TopNGrid + tabela granular.
- `views/CallCenter.tsx` — espelho do PBX (projetos/agentes).
- `views/CallRecords.tsx` — KpiRow 4× (Recebidas/Realizadas/Atendidas/Não Atendidas) + Temporal + linha 2-col (DonutSummary + tabela).

### Adapters criados

- `pbxApi.getDashboardCanonical()` — delega para `adaptModuleDashboard()`.
- `callCenterApi.getDashboardCanonical()` — idem, trocando keys (`calls_by_agent`, `agentesAtivos`).
- `callRecordsApi.getDashboardCanonical()` — adapter próprio que agrega projects/departments/queues e preserva answered/no_answered granulares.

### Hooks criados

- `usePbxOverview()`, `useCallCenterOverview()`, `useCallRecordsOverview()` — todos SWR com cache key sensível a `?mock=1`.

### Mocks adicionados

- `mockCallRecordsRaw()` em `lib/api/mocks/dashboards.ts` — 3 maps Redis-nested para projects/departments/queues.

### Arquivos órfãos deletados (9)

- `modules/pbx/dashboard/{pbx-call-chart,pbx-department-overview,pbx-dashboard}.tsx`
- `modules/call-center/dashboard/{cc-call-chart,cc-project-overview,cc-dashboard}.tsx`
- `modules/call-records/dashboard/{call-records-call-chart,call-records-overview-chart,call-records-dashboard}.tsx`
- Diretórios `dashboard/` vazios removidos em cada módulo.
- `modules/call-records/index.ts` ajustado (re-export `CallRecordsDashboardView` removido).

### Bug semântico corrigido

`adaptModuleDashboard()` antes calculava `answeredRate = recebidas / total` (taxa de inbound vs total) — interpretação errada. Agora computa direto dos buckets: `atendidas / total` usando os campos granulares `total_answered_calls`.

### Validação

- `npx tsc --noEmit` limpo após todos os refactors e deletes.
- Plano original previa 1h45 de execução; tempo real foi consistente com a estimativa.
- Filas/SLA não precisaram refactor — `QueueTable`, `SlaTable`, `SlaFilters` em `modules/queues/*` já usavam componentes catalogados.

### Débito técnico remanescente (não escopo deste plano)

- Backend não envia comparativo período-anterior. Quando enviar, basta passar `raw.previous` ao `adaptModuleDashboard()` e o `KpiCard` mostrará delta ↑↓.
- Filtro de período `[12h] [24h] [7d]` está visual mas não funciona — backend serve sempre 24h rolling, não suporta query param de janela ainda.

---

## Adendo: Dashboard de Filas (entregue 2026-05-15)

### Decisões

1. **Único dashboard com métricas ricas reais**: `/dashboards/queue/` é o único endpoint que entrega `avg_billsec_time` (TMA), `avg_hold_time` (TME) e `abandonment_rate` por fila. Aproveitamos.
2. **Semântica diferente das outras**: PBX/CC/Records têm dimensão "Recebidas vs Realizadas". Filas tem dimensão **"Atendidas vs Abandonadas"** (fila é só inbound). Mapeamos para o `TemporalCallChart` reutilizado via prop `seriesLabels`.
3. **Pivotação de shape**: backend devolve `timestamp-first` (`{ts: {qid: bucket}}`), diferente dos outros que são `id-first`. Adapter próprio em `queuesApi.getDashboardCanonical()` pivota e agrega.
4. **Weighted averages**: TMA/TME globais usam soma ponderada por `total_calls` de cada bucket — não média simples.

### Layout final

1. Header com saudação + janela "Últimas 24 horas · atualizado HH:MM"
2. `KpiRow cols={4}`: Total / Atendidas / TME (m:ss) / Taxa de Abandono (%)
3. `TemporalCallChart` full-width com `seriesLabels={total, recebidas: "Atendidas", originadas: "Abandonadas"}`
4. `TopNGrid` "Filas com atividade" — sub-métrica "seg TME" por fila
5. `Card` "Performance por fila" — tabela com Atendidas / Abandonadas / TMA / TME / % Abandono

### Componentes catalogados estendidos

- **`KpiCard`** ganhou prop opcional `format?: (value: number) => string` — usado pelo card "Tempo médio de espera" para exibir `m:ss` em vez de número cru. Mantém retrocompatibilidade (default `Intl.NumberFormat`).
- **`TemporalCallChart`** ganhou prop opcional `seriesLabels?: { total?, recebidas?, originadas? }` — permite renomear séries no display sem mudar o shape canônico `TemporalPoint`.

### Arquivos criados/modificados

- `src/lib/api/mocks/dashboards.ts` — adiciona `mockQueuesRaw()`
- `src/lib/api/queues.ts` — adiciona `getDashboardCanonical()` + tipo `QueuesCanonical` + `QueueRow`
- `src/hooks/use-queues.ts` — adiciona `useQueuesOverview()`
- `src/components/dashboard/KpiCard.tsx` — prop `format` opcional
- `src/components/dashboard/TemporalCallChart.tsx` — prop `seriesLabels` opcional
- `src/views/Queues.tsx` — era redirect → vira dashboard completa
- `src/app/(protected)/queues/page.tsx` — era redirect → renderiza `<Queues />`

### Validação

- `npx tsc --noEmit` limpo.
- Sidebar continua apontando "Dashboard" para `/queues` (já estava correto na config de nav).
- `/queues/filas` (listagem) intacta — sem mudanças.
- `/queues/sla` (relatório SLA) intacto.

### Premissa reforçada durante a execução

Durante a implementação, criei brevemente um `KpiCardSeconds` + `KpiIconPill` locais para suportar formato "m:ss" — exatamente o tipo de duplicação que a regra do projeto proíbe. **Reconheci o erro mid-implementation** e estendi o `KpiCard` catalogado com prop `format` em vez de manter o código local. Decisão correta: extensão pequena (~3 linhas) preserva a regra de ouro do barrel.
