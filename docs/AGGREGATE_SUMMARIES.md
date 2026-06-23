# Resumos Agregados — Departamento / Projeto / Fila — `AGGREGATE_SUMMARIES.md`

> Espelham os resumos individuais ([`AGENT_SUMMARY.md`](AGENT_SUMMARY.md) por agente, [`EXTENSION_SUMMARY.md`](EXTENSION_SUMMARY.md) por ramal) para **entidades agregadas**: Departamento (roll-up de ramais PBX), Projeto (roll-up de agentes CC) e Fila (fluxo da fila). Implementados em 2026-06-12. **NÃO commitado** (working tree).

Quando esta doc e o código divergirem, **o código vence** — mas atualize a doc na mesma PR.

Rotas (ação "Resumo", ícone `BarChart3`, no `RowActionsMenu` de cada listagem):

| Entidade | Rota frontend | Permissão |
|---|---|---|
| Departamento | `/pbx/departments/{id}/summary` | `PBX` |
| Projeto | `/call-center/projects/{id}/summary` | `CALLCENTER` |
| Fila | `/queues/{extension}/summary` | `QUEUES` |

## Fonte de dados — `call_processed` (UNIFICADA)

Os 3 resumos saem de **`call_processed`** (conn `data_reports`) via **`App\Service\EntitySummaryService`** — o mesmo motor que, desde a **F6/2026-06-12**, alimenta também os resumos individuais (operador/ramal) e que espelha o roteamento do `DashboardReportService` (agente ativo→projeto, ramal não-agente→departamento, fila por `queue_id`). Resultado: **fonte ÚNICA** em resumos individuais + agregados + dashboards, com 1 classificação de tipo só.

- **"Hoje" tem lag ~10 min** do tick do `ez-call-report-generate` (que popula `call_processed`). Tempo-real ao vivo fica nos painéis de **Monitoramento**, não nos resumos.
- **Histórico** lê os tabelões pré-agregados (`report_synthetic` / `report_synthetic_cc`).
- **Estado ao vivo** (presença/roster) tem fonte própria por entidade (ver abaixo) — esse SIM é "agora".

## O que cada resumo mostra

| Seção | Departamento | Projeto | Fila |
|---|---|---|---|
| Cabeçalho | nome + roll-up **device-state** dos ramais (AMI) | nome + roll-up de **status de agente** (logado/disponível/em pausa/offline) | nome + estado **ao vivo** (aguardando/membros/disponíveis/em pausa/em ligação) |
| KPIs Chamadas | Total/Atendidas/Não-atend./Taxa | idem | Recebidas/Atendidas/Abandonadas/Taxa de abandono (fila é só receptiva → "Recebidas" = `offered` = atendidas + abandonadas) |
| Tempos | TMA + por direção | TMA + **jornada agregada** (login/pausa/ocupação/TMO) | TMA / espera média / abandono médio |
| **SLA** | — | — | **% ≤Ns** (via `report_sla`) + distribuição por faixas |
| Gráfico por hora | ✅ | ✅ | ✅ |
| Ranking de membros (clicável) | ramais → `/pbx/extensions/{ext}/summary` | agentes → `/call-center/agents/{id}/summary` | membros → ramal/agente |
| Bloqueios | — | ✅ (agrega `unlocks`+`events`, col. Agente) | — |
| "Aguardando agora" | — | — | ✅ (entries da fila, AMI) |
| Histórico 7d/semanas | Volume + TMA | Volume + Jornada + Bloqueios | Volume + **SLA%** |

## Backend (`ez-call-api`)

Motor: [`App\Service\EntitySummaryService`](../../ez-call-api/App/Service/EntitySummaryService.php). Emite o shape `daySummary` (`{incoming=INCOMING+ANSWEREDINQUEUE, internal=INTERNALIN+INTERNALOUT, outgoing=OUTGOING}`) escopado por entidade. Privates genéricos `daySummary(scope,date)` / `hourly(scope,date,dir)` / `membersBreakdown(scope,date)` (1 query GROUP BY extension+CASE-direção — `call_processed.extension` **sempre qualificado**, senão ambíguo com o JOIN). Públicos: `extension*` / `department*` / `project*` / `queue*`.

Controllers + rotas (detalhe das rotas no [`ez-call-api/CLAUDE.md`](../../ez-call-api/CLAUDE.md)):

| Controller | Base | Estado ao vivo | Notas |
|---|---|---|---|
| `DepartmentSummaryController` (`extends AsteriskController`) | `/pbx/departments/{id}/summary/*` | device-state via AMI `getExtensionStateList` (lote) | histórico `report_synthetic` JOIN `ezcall.extensions`, exclui agente ativo |
| `ProjectSummaryController` (`extends Controller`) | `/callcenter/projects/{id}/summary/*` | status de agente via `ezcall.events` ABERTO (sem AMI) | jornada agregada = soma de segundos dos agentes, % recalculado das somas (fórmula = `AgentSummaryController::overview`); `agent_id IN` |
| `QueueSummaryController` (`extends AsteriskController`) | `/queues/{extension}/summary/*` | AMI `getQueuesInformation`/`getQueueMembers` | **SLA NÃO reinventado**: consome `report_sla` + fórmula canônica do `ReportQueueController::sla`; `?threshold` genérico soma bandas `upto_10..upto_T` |

### Gates empíricos (projeto não tem phpunit)

Console commands auto-registrados (`bin/console.php` faz glob):

- `summary:parity <ext> [date]` — `cdr_recents` vs `call_processed` (delta=0 valida a unificação).
- `summary:parity-aggregate department|project <id> [date]` — agregado vs SOMA dos membros (exit≠0 se delta≠0).
- `summary:dump-{department,project,queue} <id>` — consistência interna (overview == soma dos membros == soma por hora; queue: `call_processed` == `report_sla`).

## Frontend (`ez-call-frontend`)

Views (`src/views/`): `PbxDepartamentosResumo.tsx` · `CallCenterProjetosResumo.tsx` · `QueuesResumo.tsx`. Páginas em `app/(protected)/{pbx/departments/[id],call-center/projects/[id],queues/[extension]}/summary/page.tsx` (gate `RequirePermission`). Hooks `use-{pbx-department,call-center-project,queue}-summary.ts` (SWR; queue `live` com `refreshInterval` 10s). Tipos em `types/{pbx,call-center,queues}.ts`.

**Componentes compartilhados** (`src/modules/common/`, barrel `index.ts` — reusados pelas 3 views):

- **`members-table.tsx` → `MembersTable`** — renderizador PURO da tabela (linha clicável `router.push(row.link)`, coluna `LiveStatusBadge`, métricas configuráveis). **`key={row.id ?? row.extension}`** (membro de fila só tem `extension`). É a folha reusada pelos dois abaixo.
- **`MembersRankingTable`** (wrapper) — props `members`/`metrics`/`identityLabel`/`showStatus`/`isLoading` + **`topN?`**/**`dialogTitle?`**/**`itemNoun?`**. Sem `topN` renderiza a lista inteira (comportamento legado, usado pela **Fila**). Com `topN` e `members.length > topN`: mostra só os top N + botão **"Ver todos os N {itemNoun}"** que abre o `AllMembersDialog`.
- **`AllMembersDialog`** — modal (`Dialog` 3xl) com a lista COMPLETA: `InputSearch` (nome/ramal) + paginação client-side (`Pagination`, `PAGE_SIZE=10`), reusa `MembersTable` p/ as linhas. Padrão espelha o `QueueMembersDialog`.

**"Top 5 + Ver todos" — Depto/Projeto e Fila (2026-06-12):** a aba "Resumo" deve ser enxuta, e um depto/projeto/fila pode ter muitos membros. Por isso o **backend** `members` retorna **só quem teve atividade** (Depto/Projeto: `total > 0`; **Fila: `answered > 0`** — a métrica da fila é Atendidas), ordenado desc; e as views passam `topN={5}` → top 5 inline + `AllMembersDialog` com o resto. A cobertura total (quantos existem / roster) fica no roll-up do cabeçalho. Factories de demo (`deptScale`/`projectScale`/`queueScale`) geram `active < total` p/ exercitar o modal em modo apresentação.

**Fila — premissa "resumo ≠ monitoramento" (2026-06-12):** a fila tinha a seção "Membros" misturando produção (atendidas/TMA, de `call_processed`) com prontidão ao vivo (`live_status`, do AMI). Decisão de produto: a seção **"Membros com chamadas"** vira **produção pura** (quem atendeu hoje, top 5 + modal; mantém a coluna Status como enriquecimento), e todo o "ao vivo" fica concentrado em dois lugares honestos — o **roll-up do cabeçalho** (Aguardando/Membros/Disponíveis/Em pausa/Em ligação) e o card **"Aguardando agora"**, este reescrito para **espelhar a estrutura do painel de Monitoramento de Filas** via o componente compartilhado [`WaitingCallsSection`](../src/modules/common/waiting-calls-section.tsx) (header + badge de contagem vermelho + lista compacta com posição/chamador/timer ao vivo + alerta de espera longa ≥60s). O `WaitingCallsSection` é **autossuficiente** (tem o próprio tick de 1s — a página do Resumo não tem o `LiveTickProvider` do monitoramento), então o "aguardando há" sobe entre os refreshes REST de ~10s, dando sensação de tempo real sem WebSocket. O roster ao vivo DETALHADO (DataTable de 9 colunas com DND/ocioso) NÃO foi trazido — isso é monitoramento de verdade e fica no módulo dele.
- **`LiveStatusBadge`** — usa `TonePill`/`BadgeTone` (de `status-badge.tsx`, `TonePill` exportado de lá), não o `Badge` base (que só tem 4 variantes). Mapeia device-state + status de agente + status de membro de fila.
- **`StatCard`** — mini-card de status no cabeçalho: **bullet inline com o label no topo; contagem abaixo, alinhada com o LABEL** (value tem `pl-4` = bullet 10px + gap 6px). Props `label`/`value`/`dotClass`/`valueClass`.

> Os resumos INDIVIDUAIS (operador/ramal) NÃO usam `StatCard` — têm pill de device-state / status único no cabeçalho.

**Integração com dashboards:** os títulos dos cards de dashboard viraram **links** para o resumo correspondente — `MetricCardWithSparkline.titleHref` + `TopNGrid`/`AllItemsDialog.linkFor`. Aplicado em Home (`Dashboard.tsx`), PBX (`Pbx.tsx`), Call Center (`CallCenter.tsx`), Filas (`Queues.tsx`). `RankedItem.id` = department_id / project_id / queue-extension conforme o dashboard.

**Modo apresentação (fake):** factories `factories/{pbx-department-summary,call-center-project-summary,queue-summary}.ts` (determinístico via `makeRng(seedFromId)`, reusam factories base) + handlers `handlers/{department,project,queue}-summary.ts` (cada um guarda só `/{base}/{id}/summary/*`). Registrados em `handlers/index.ts` **depois** de `handleExtensionSummaryGet` e **antes** de `handleQueueMembersGet` (queue-summary precede queue-members — match mais específico). Sem isso, os 3 resumos ficariam vazios no demo E os title-links das dashboards quebrariam.

## Ao alterar

- Nova métrica de chamada → mexer no `EntitySummaryService` (motor único) → reflete em individuais + agregados de uma vez.
- **SLA da fila** → NÃO duplicar a fórmula; ela vive em `ReportQueueController::sla` + `report_sla` (gerado pelo `ez-call-report-generate`).
- **Nunca** mexer nas `App\Model\Call\*` (queries homologadas, replicadas em 3 serviços).
- Mudou endpoint/shape → atualizar este doc + o `ez-call-api/CLAUDE.md` na mesma PR.

## Referências

- Specs/planos: `../docs/superpowers/specs/2026-06-11-aggregate-summaries-department-project-queue-design.md` + planos `...plans/2026-06-11-aggregate-summaries-phase{0..3}-*` e `2026-06-12-aggregate-summaries-phase{4,5,6}-*` + `2026-06-12-aggregate-summaries-presentation-mode.md`.
- Memória: `project-aggregate-summaries-dept-project-queue`.
- Fonte unificada / dashboards: [`EXTENSION_SUMMARY.md`](EXTENSION_SUMMARY.md), [`AGENT_SUMMARY.md`](AGENT_SUMMARY.md), memória `project-api-dashboards-from-call-processed`.
