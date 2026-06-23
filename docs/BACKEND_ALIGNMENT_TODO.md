# Backend Alignment — Tech Debt Tracker

> **Status (2026-05-22):** Onda 1, Onda 2 e Fase B (sort dinâmico A+B-1+B-2) aplicadas — itens #2, #3, #5, #6, #9, #12, #13 padronizados no backend. Adapters frontend continuam funcionando por compatibilidade durante transição; podem ser removidos quando todos os deploys passarem.
> **Próximos passos:** cleanup do `useGenericData` (remover ramo "Laravel pagination") quando confirmado em produção que `Paginate::shape` está servindo todas as listas.

## Contexto

O backend EzCall (PHP Slim + Eloquent) devolve respostas em formatos diferentes do que o frontend Next.js espera. Em vez de mudar o backend (risco alto, pode quebrar outros consumidores), aplicamos adapters em `src/lib/api/*` e em `useGenericData` para normalizar as respostas.

Este documento lista o que está sendo adaptado, **para futura migração para o backend**.

---

## 1. Envelope global das respostas  ⚠️ DOC ESTAVA ERRADO

### Realidade verificada (2026-05-22)
- `App\Service\Responder\ResponderService::json()` **não envelopa** — só serializa o array recebido. Inspeção em todos os controllers confirma `$response->withJson($data)` direto, sem wrap automático.
- O único lugar com shape envelopado é `/auth/check/` e `/painel-agentes/check/` — porque retornam estruturas próprias do middleware de sessão. Os adapters `adminAuthApi.check` / `agentAuthApi.check` desembrulham essas duas rotas específicas (correto).
- Erros: `withJson(['success' => false, 'message' => ...], 422)` é o padrão usado nos controllers em validações falhas. Não é envelope, é payload de erro.

### Conclusão
**Não há migração a fazer aqui.** O item original do doc descrevia um envelope global que nunca existiu sistemicamente. Os adapters em `auth.ts` e `agent-auth.ts` cobrem o caso real e pontual de `/check/`.

---

## 2. Paginação Laravel vs Frontend  ✅ MIGRADO (2026-05-22)

### Estado anterior
Backend serializava o `LengthAwarePaginator` do Eloquent diretamente, expondo o shape Laravel (`current_page`, `last_page`, `per_page`, `from`, `to`, `path`, `links[]`, `next_page_url`, `prev_page_url`, `first_page_url`, `last_page_url`). O frontend tinha lógica em `use-generic.ts::processResponse` para detectar e converter para `{ data, pagination: {...} }`.

### Estado atual
- Backend: novo helper `App\Util\Paginate::shape($paginator)` produz o shape canônico do frontend a partir do paginator do Eloquent.
- Aplicado em **20 callsites** em 18 controllers que paginam:
  - `UserController`, `AgentController`, `DepartmentController`, `ExtensionController`, `PauseController`, `ProjectController`, `EventController`, `QueueController`, `PhoneListController`, `FlowController`, `IntegrationController`
  - `ReportController` (recent), `ReportCallProcessedController`, `ReportCallCenterController` (×2), `ReportPbxController` (×2), `ReportQueueController`, `ReportUnlockController`, `ReportPauseController`
- Cache: os endpoints com `$this->setCache($key, $data)` agora cacheiam o shape novo. **Cuidado operacional**: caches `*:index:*` existentes ficam stale após deploy — invalidar uma vez (`redis-cli ... --scan --pattern '*:index:*' | xargs DEL`).
- Frontend: `useGenericData::processResponse` continua aceitando **ambos** os shapes (nativo + Laravel + envelope EzCall) durante a transição. Quando confirmado em produção que todos os endpoints estão no novo shape, a heurística de detecção Laravel pode ser removida do hook.

### Cleanup futuro (frontend)
Remover de `src/hooks/use-generic.ts` (linhas ~503-559):

```diff
- //  A) Frontend nativo: { data: T[], pagination: PaginationState }
- //  B) Laravel paginator: { current_page, data: T[], last_page, per_page, total, ... }
- //  C) Envelope EzCall: { status, success, message, data: <A ou B> }
+ //  A) Frontend nativo: { data: T[], pagination: PaginationState }
+ //  B) Envelope EzCall (apenas /auth/check): { status, success, message, data: <A> }
```

E o ramo `if (isLaravelPagination) { ... }` inteiro. Reduz a função em ~25 linhas e elimina o tipo `lp: { current_page, last_page, per_page, total }`.

---

## 3. Query params: `limit` vs `pagination`  ✅ MIGRADO (2026-05-22)

### Estado anterior
- Frontend enviava `?limit=20&page=1`.
- Backend lia `getParam('pagination', 20)` (não `per_page` — o doc original estava errado). `limit` era silenciosamente ignorado e o tamanho da página caía no default 20.

### Estado atual
- Backend usa helper `Controller::paginationParam($request, $default)` aplicado em todos os 19 endpoints paginados. O helper prefere `limit` e cai em `pagination` (legado) ou no default.
- Frontend não mudou — já enviava `limit`.

### Próximo passo
Quando todos os clientes externos migrarem para `limit`, deprecar `pagination` no backend (remover do helper).

---

## 4. Dashboard PBX — Shape único

### Hoje (backend devolve)
```json
{
  "calls_by_extension": [],
  "ramaisAtivos": { "1": { "name": "Financeiro", "count": 0 }, ... },
  "ramaisAtivosGraph": { "series": [100, 0, 0], "labels": ["Comercial", "Financeiro", "Diretoria"] }
}
```

### Esperado pelo frontend (`PbxDashboard` em `src/types/pbx.ts`)
```ts
{
  total_extensions: number;
  active_extensions: number;
  total_departments: number;
  calls_today: number;
  calls_chart: Array<{ hour: string; total: number; incoming: number; outgoing: number }>;
  departments_overview: Array<{ name: string; extensions: number }>;
}
```

### Adapter aplicado
A criar: `pbxApi.getDashboard()` deve converter:
- `ramaisAtivos` → `departments_overview` + somar `total_extensions` / `active_extensions` / `total_departments`
- `calls_by_extension` → `calls_chart` (precisa agregar por hora — talvez vazio se backend não devolve dados horários)
- `calls_today` — não existe no backend; derivar de `calls_by_extension` ou deixar 0

### Migração futura
Backend devolver o shape do frontend diretamente. **Adicionar agregação por hora no DashboardController PBX.**

---

## 5. Extension data types  ✅ MIGRADO (2026-05-22)

### Estado anterior
- `/pbx/extensions/{id}` devolvia `department_id` como `number`.
- `/pbx/departments/list` devolvia `value` como `number`.

### Estado atual
- `Extension` model tem `$casts = ['department_id' => 'string']` — serializa como string.
- `DepartmentController::list` faz `(string) $item['id']` no payload.
- Frontend mantém coerção defensiva em `extension-form.tsx` (`String(d.value)`) — pode ser removida em sessão futura.

### Padronização aplicada
Estendeu para **todos** os 11 endpoints `/list/` (Department, Project, Pause, Role, User, Agent, Flow, Integration, Extension, Queue, QueueMember) — agora todos retornam `value` como string. `rolesApi.listFlat` tipo TypeScript atualizado para `value: string`.

---

## 6. Queue extension data types  ✅ MIGRADO (2026-05-22)

### Estado anterior
- `/queues/list/` e `/queues/{id}/members/list/` devolviam `value` (extension) como `number`.

### Estado atual
- `QueueController::list` e `QueueMemberController::list` agora fazem `(string) $item['extension']`.

### Pendente (não migrado)
- Naming `descr` → `description` no schema da tabela `queues_config` (Asterisk). Requer migration cross-database; baixa prioridade enquanto frontend trata `descr` como `label` no `/list/`.

---

## 7. Call Records — Paths errados no frontend

### Hoje (frontend chama)
```
GET /call-records/incoming/?page=1
GET /call-records/outgoing/?page=1
GET /call-records/internal/?page=1
GET /dashboards/call-records/
```

### Backend real
```
POST /call/reports/historic/incoming   ← histórico (com filtros via body)
GET  /call/reports/recent/incoming/    ← real-time
GET  /dashboards/record/               ← dashboard
```

### Adapter aplicado
A corrigir em `src/lib/api/call-records.ts`:
- Trocar `GET /call-records/incoming/?params` → `POST /call/reports/historic/incoming` (com filtros no body)
- Trocar `GET /dashboards/call-records/` → `GET /dashboards/record/`
- Decidir entre `/historic/` (com filtros) ou `/recent/` (real-time) por view

### Migração futura
Backend adicionar aliases `/call-records/*` que delegam para `/call/reports/recent/*` por simplicidade. Ou renomear no backend (breaking).

---

## 8. Monitoring — Frontend usa WebSocket, REST é só para ações

### Status
✅ **Sem mismatch de listagem.** Listagens vêm via WebSocket (`ez-call-server-ws`).
✅ Ações REST (`unpause`, `logout`, `hangup`, `unlock`) já apontam para `/callcenter/events/*` — backend tem essas rotas.

### Adapter aplicado
Nenhum.

### Verificar
- `monitoringApi.getActiveAgents()` chama `/panel/agents/active` — confirmar se backend tem.

---

## 9. Users — Role aninhado  ✅ MIGRADO (2026-05-22)

### Estado anterior
- `/users/` e `/users/{id}` devolviam `role: { id, name, alias, active, ... }` (objeto Eloquent).
- Frontend chamava `flattenUserRole()` para extrair `role.alias` antes de exibir.

### Estado atual
- `User` model adiciona `$appends = ['role_alias']` + accessor `getRoleAliasAttribute()` que faz fallback de query se o relacionamento `role` não estiver eager-loaded.
- Payload agora inclui `role_alias: "ADMIN"` como campo top-level **junto** com o objeto `role` aninhado (compatibilidade total).
- Tipo `SystemUser` ganhou `role_alias?: string`; `role` marcado como `@deprecated`.
- `flattenUserRole` no frontend prefere `role_alias` e mantém fallback para o shape antigo durante deploys descoordenados.

### Próximo passo
Quando o deploy estabilizar, refatorar 2 callers que ainda lêem `user.role` (`modules/users/user-table.tsx`) para `user.role_alias`, e remover o campo `role` deprecated do tipo + simplificar `flattenUserRole`.

---

## 10. Auth check — Envelope duplo (já corrigido)

### Status
✅ Já corrigido em 2026-05-13 (sessão anterior).
- `adminAuthApi.check()` faz unwrap de `{ data: { ...user } }`.
- `agentAuthApi.check()` idem.

### Migração futura
Backend remover envelope para esses endpoints.

---

## Resumo de itens migráveis para o backend

| Item | Status | Notas |
|---|---|---|
| 1. Envelope global | ⚠️ Doc estava errado | Nunca existiu sistemicamente — só `/check/` precisa de unwrap (já feito) |
| 2. Paginação Laravel → shape canônico | ✅ Migrado (2026-05-22) | `App\Util\Paginate::shape()` aplicado em 20 callsites em 18 controllers; frontend pode remover ramo Laravel em sessão futura |
| 3. `limit` em vez de `per_page` | ✅ Migrado (2026-05-22) | Backend agora aceita `limit` via `Controller::paginationParam()` |
| 4. Shape do dashboard PBX | ✅ Adapter funciona | Migração baixa prioridade — frontend já tem `flattenTimeseries` etc. |
| 5. `department_id` como string | ✅ Migrado (2026-05-22) | Cast no model + todos os 11 `/list/` retornam `value` string |
| 6. `queue.extension` como string | ✅ Migrado (2026-05-22) | `QueueController::list` + `QueueMemberController::list` |
| 7. Call-records paths | ✅ Resolvido (2026-05-22) | Frontend corrigido — paths reais documentados em `ROUTES_INVENTORY.md` |
| 9. `role` flat | ✅ Migrado (2026-05-22) | `$appends = ['role_alias']` em User model + frontend prefere o novo campo |
| 10. Auth check envelope duplo | ✅ Adapter ativo | Esperado — `/check/` tem shape específico (sessão) |
| 11. Dashboards 3-níveis | ✅ Adapters funcionando | Migração só vale a pena se backend rebuild |

### Próximas ações

✅ **Todas as ações concluídas em 2026-05-22.**

Frontend cleanup aplicado:

1. ✅ Heurística "Laravel pagination" removida de `src/hooks/use-generic.ts::processResponse` (~35 linhas).
2. ✅ `flattenUserRole` removido de `src/lib/api/users.ts`; `user.role` → `user.role_alias` refatorado; tipo `role?: string` deprecated removido.
3. ✅ `String(d.value)` defensivo removido em `extension-form.tsx`; tipo `DepartmentOption.value` simplificado para `string`.

---

## Como manter este documento

Sempre que criar um novo adapter no frontend, **atualizar este arquivo**.

## Migrados (backend já corrigiu)

- **Item 2** (2026-05-22): paginação Laravel → shape canônico via `App\Util\Paginate::shape()` em 20 callsites.
- **Item 3** (2026-05-22): `limit` como sinônimo de `pagination` via helper `Controller::paginationParam`.
- **Item 5** (2026-05-22): `department_id` cast string + 11 endpoints `/list/` padronizados.
- **Item 6** (2026-05-22): `queue.extension` cast string em `/list/`.
- **Item 7** (2026-05-22): paths de call-records corrigidos no frontend.
- **Item 9** (2026-05-22): `role_alias` adicionado ao serializer do User model.
- **Item 12** (2026-05-22): query params padronizados em snake_case — `startDate`/`endDate`/`filterBy`/`filterValue` (camelCase) substituídos por `start_date`/`end_date`/`filter_by`/`filter_value` em 7 controllers. Corrigiu bug latente onde filtros de data em reports históricos eram silenciosamente ignorados (frontend mandava snake_case, backend lia camelCase, caía no default). Detalhes em [[reference-query-params-snake-case]].
- **Item 13 (Fase A)** (2026-05-22): query params de sort migrados para snake_case no frontend. `useGenericData::buildQueryString` agora produz `?sort_by=X&sort_order=ASC` (antes era `sortBy`/`sortOrder`). `useUrlFilters` lê e escreve URL em snake_case (com fallback de leitura camelCase para preservar bookmarks). Presentation mode (`query.ts`) também aceita ambos.
- **Item 13 (Fase B-1)** (2026-05-22): backend honra `sort_by`/`sort_order` em **listas simples** via novo helper `Controller::sortParams($request, $whitelist, $default)`. Aplicado em 11 controllers (Agent, User, Department, Extension, Pause, Project, Queue, PhoneList, Flow, Integration, Event). Whitelist obrigatória previne SQL injection. Cache invalidado por inclusão de `$sortCol:$sortDir` na chave. Detalhes em [[reference-sort-params-helper]].
- **Item 16 (Fase C-4 + C-5)** (2026-05-22): polimentos pós-Fase C.
  - **C-4 — Sorts por colunas relacionadas (JOIN/subquery)**:
    - `ExtensionController::index` aceita `sort_by=department_name` via LEFT JOIN com `departments`. Whitelist passou a qualificar colunas (`extensions.*`, `departments.name`). Filtro `search` cobre `LOWER(departments.name)` cross-tabela.
    - `AgentController::index` aceita `sort_by=project_name` via LEFT JOIN com `projects`. Whitelist qualificada (`agents.*`, `projects.name`).
    - `ProjectController::index` aceita `sort_by=agents_count` via `withCount('agents')` (subquery escalar Eloquent). Não precisa JOIN.
    - Padrão completo em [[reference-sort-params-helper]] seção "Sorts por colunas relacionadas". Índices em `extensions.department_id` (`fk_department_id`) e `agents.project_id` (`idx_project_id`) já existem — zero migration nova.
  - **C-5.1 — Limpeza**: `src/components/DateRangeFilter.tsx` órfão **removido** (não era usado em features), junto com export em `modules/common/index.ts` e prop `dateFormat?` deprecada no DateRangePicker. Story `ShortFormat` substituída por `WithMaxRange`.
  - **C-5.2 — SlaFilters padronizado**: reescrito para usar `FilterDrawer` + `MultiSelect max=5` em vez da UI inline custom com chips. View `QueuesSla` ganhou `<DateRangePicker>` no `actions` igual aos outros relatórios. Range cross-page agora também funciona no SLA (compartilha a `usePreference("filters.dateRange")`).

- **Item 15 (Fase C)** (2026-05-22): filtros tipados (BE) + DateRangePicker (FE). Detalhes em [[reference-controller-helpers]] e [[reference-typed-filters]].
  - **C-1 — Helpers do Controller.php**: `applyFilters($request, $query, $whitelist)` para filtros tipados com callable + auto-CSV, `dateRangeParams($request)` para range sargable em datetime, `buildCacheKey($prefix, $parts)` para cache keys canônicas. Doc em `ez-call-api/CLAUDE.md` (seção "Helpers de filtros"). 7 callsites de reports refatorados para `dateRangeParams` (substitui ~4 linhas por 1).
  - **C-2 — Filtros tipados no BE**: 13 controllers ganharam whitelist de filtros tipados via `applyFilters`. Admin: `Department`, `Extension`, `Project`, `Pause`, `Agent`, `Queue`. Reports: `ReportCallProcessed` (com novo filtro `protocol`), `ReportCallCenter` (synthetic + analytic), `ReportPbx` (synthetic + analytic), `ReportPause`, `ReportUnlock`. Padrão `status=ATIVO|INATIVO` (público) → `active=1|0` (banco) mapeado dentro do callable. Multi-seleção via CSV (`?project_id=1,2,3`). `search` mantido como compat onde existia. `filter_by`/`filter_value` REMOVIDO do `AgentController` (substituído por `extension`, `name`, `project_id`, `shift`, `status` diretos).
  - **C-3a — DateRangePicker no FE**: portado de `homologacao/v3/ez-call-bi`. Componente catalogado `@/components/DateRangePicker` (wrapper sobre `@/components/ui/date-range-picker`). Features: presets (Hoje, Ontem, Últimos 7/14/30 dias, Esta Semana, Este Mês, etc.), `maxRangeDays={31}` por default (bloqueio visual no calendário), integração com `usePreference("filters.dateRange")` (persistência cross-page por usuário), default "Hoje". Contrato emitido: `{ start_date, end_date }` strings "YYYY-MM-DD".
  - **C-3b — UI de filtros no FE**: 12 `*-filters.tsx` reescritos com Selects/MultiSelects + DateRangePicker em vez de `Input search` + 2 `DatePicker`. Filtros admin: `DepartmentFilters` (name+status), `ExtensionFilters` (name+extension+department_id Select), `ProjectFilters` (name+status), `PauseFilters` (name+type+status), `AgentFilters` (extension+name+project_id MultiSelect+shift+status). Filtros report: `CcReportFilters` (variant=analytic|synthetic), `PbxReportFilters` (variant=analytic|synthetic), `CcPausesReportFilters` (novo), `CcUnlocksReportFilters` (novo), `CallRecordsFilters`. Views de report ganharam `<DateRangePicker>` no `actions` do `PageHeader`, separado do drawer (range é "ambiente da página"). SLA mantém UI custom (chips de filas — fora de escopo).
  - **Hook novo**: `useAgentOptions()` em `use-call-center.ts` (carrega `/callcenter/agents/list`).

- **Item 14 (Fase B-3)** (2026-05-22): performance dos reports paginados — 8 índices + 7 WHEREs sargable. Detalhes em [[reference-mysql-indexes]] e [[feedback-sargable-where-eloquent]].
  - **Índices** em `ez-call-mysql/init-db/04-indexes-ezcall.sql` (events, unlocks) e `05-indexes-asteriskcdrdb.sql` (call_processed, report_analytical*, report_synthetic*, report_sla). Idempotência via `INFORMATION_SCHEMA.STATISTICS` (MySQL 8.x NÃO tem `CREATE INDEX IF NOT EXISTS`).
  - **WHEREs sargable** em 5 controllers (CallProcessed, CallCenter, Pbx, Unlock, Pause). Padrão: `whereDate('col', '>=', $d)` ou `DB::raw('date(col)')` → `where('col', '>=', $d.' 00:00:00')->where('col', '<', $d+1day.' 00:00:00')`. **Achado surpresa**: o `whereDate()` do Eloquent gera `WHERE DATE(col)` — também non-sargable, não só o `DB::raw()` óbvio.
  - **Aplicar em prod**: rodar os 2 `.sql` manualmente após deploy (idempotente). Comando documentado em `ez-call-mysql/README.md` e no cabeçalho dos `.sql`.
  - **EXPLAIN pós validação**: `unlocks` ganhou covering index (`Backward index scan; Using index`); `report_synthetic*` saíram de `Using temporary + filesort` para `Backward index scan` direto. `events` e `call_processed` têm índice em `possible_keys` mas otimizador ainda prefere full scan em dev — esperado, em prod com volume migra para `range`.

- **Item 13 (Fase B-2)** (2026-05-22): sort dinâmico estendido para **8 callsites de reports complexos**. Aplicado em 6 controllers:
  - **Categoria 1 — Reports simples**: `ReportController::getReport` (`/call/reports/recent/*`, usa `->reorder()` antes do paginate), `ReportCallProcessedController::getCallProcessed` (cache de 7d com sort na key), `ReportUnlockController::index`, `ReportPauseController::index`.
  - **Categoria 2 — Analíticos**: `ReportCallCenterController::analytic` + `ReportPbxController::analytic` (sem prefixo de tabela — sem JOIN, contrariando a expectativa inicial do plano).
  - **Categoria 3 — Sintéticos**: `ReportCallCenterController::synthetic` (sem prefixo) + `ReportPbxController::synthetic` (com prefixo `report_synthetic.` — JOIN com extensions). ORDER BY de 4 chaves: `agent_id`/`extension` DESC (agrupamento) → `CASE WHEN TOTAL` (TOTAL por último) → sort do usuário → `type desc` (fallback estável).
  - **Categoria 4 — SLA**: `ReportQueueController::sla` mantém `queue_id` como chave PRIMÁRIA fixa (agrupamento por fila); sort do usuário entra como secundária.
  - Aproveitamento: `ReportPbxController::analytic` migrou de `getParam('pagination', ...)` para `$this->paginationParam()`.
  - Decisões de produto registradas em [[reference-sort-params-helper]] e na conversa: TOTAL e agrupamento por agente/ramal são regras FIXAS da UX, sort do usuário entra como chave secundária/terciária.

---

## 11. Dashboards `/dashboards/*` — Auditoria completa (2026-05-13)

Auditoria de `App/Controller/DashboardController.php` (1000 LOC) vs tipos do frontend (`src/types/*`) vs requisitos da nova UI (KpiCard, TemporalCallChart, MetricCardWithSparkline, TopNGrid, DonutSummary, StatusList).

### Padrão comum dos endpoints

Backend retorna dados estruturados em torno de chaves Redis `Stats:YYYY-MM-DD:HH:MM:SS:METRIC:SCOPE:ID`, resultando em **mapas aninhados 3 níveis**: `{ [id]: { [timestamp]: { [callType]: { totals } } } }`. Nenhum endpoint retorna escalares totais, comparativos período-a-período, nem arrays de sparkline.

### Shape real por endpoint

| Endpoint | Backend retorna | Adapter atual | Status |
|---|---|---|---|
| `/dashboards/pbx/` | `calls_by_extension` (3 níveis), `ramaisAtivos` (id→{name,count}), `ramaisAtivosGraph` ({series,labels}) | `pbxApi.getDashboard()` — **MALFORMADO**: trata `calls_by_extension` como array flat (era objeto 3 níveis) | ⚠️ Corrigir |
| `/dashboards/callcenter/` | `calls_by_agent` (3 níveis), `agentesAtivos`, `agentesAtivosGraph` | `callCenterApi.getDashboard()` — **nenhum**: cast direto, tipo TS mente | ⚠️ Criar adapter |
| `/dashboards/queue/` | `call_distribution`, `average_queue_time`, `abandonment_rate` (todos 3 níveis) | nenhum (sem `getDashboard()` em `queues.ts`) | ⚠️ Criar adapter |
| `/dashboards/record/` | `projects_volume`, `departments_volume`, `queues_volume` (3 níveis) | `callRecordsApi.getDashboard()` — **nenhum**: cast direto | ⚠️ Criar adapter |
| `/dashboards/monitoring/` | `{ success, projectsExtensions, departmentsExtensions }` (apenas roster — id, name, extensions[]) | nenhum | OK (status vem do WS) |
| `/dashboards/home-departments/` | `volume` (3 níveis), `ramaisAtivos` (id→{name,count}) | nenhum (endpoint não consumido ainda) | ⚠️ Criar adapter |
| `/dashboards/home-projects/` | `volume` (3 níveis), `ramaisAtivos` (id→{name,count}, na verdade agentes) | nenhum (endpoint não consumido ainda) | ⚠️ Criar adapter |

### Gaps vs nova UI

#### Quick wins — só adapter no frontend (backend já tem os dados)
- **TemporalCallChart `{timestamp,total,recebidas,originadas}[]`**: dobrar mapa 3 níveis em série temporal flat. Aplicável a `pbx`, `callcenter`, `record`, `home-departments`, `home-projects`.
- **MetricCardWithSparkline (sparkline: number[])**: para cada `id`, ordenar `[timestamp]` e extrair série de totais. Aplicável a `home-departments`, `home-projects`, `pbx` (por departamento), `callcenter` (por projeto).
- **DonutSummary**: já disponível em `ramaisAtivosGraph`/`agentesAtivosGraph` ({series, labels}) — só renomear para `[{label,value}]`.
- **KpiCard scalars** (total_calls, answered_calls, taxa abandono, total_extensions/agents): computar via reduce sobre payload.
- **Queues `/dashboards/queue/`**: construir adapter inteiro — agregação por fila + resolução de nomes via `/queues/` separado.
- **Reescrever `pbxApi.getDashboard()`**: walk correto do mapa 3 níveis (atual quebra silenciosamente).

#### Needs backend evolution
- **`KpiCard.comparison` (período anterior)**: backend não devolve totais do período anterior. Adicionar seção `previous_period` no payload, ou endpoint dedicado.
- **`active_extensions` vs `total_extensions`**: backend devolve só `count` único (já contabilizado). Adicionar query separada para distinguir.
- **`total_internal` para CallRecords**: `getCallVolumeByTypeConcise` colapsa INTERNAL em INCOMING/OUTGOING — irrecuperável downstream. Backend precisa preservar INTERNAL como bucket próprio.
- **Resolução de nomes em payloads de métricas**: `queues_volume`, `abandonment_rate`, `average_queue_time`, `call_distribution` retornam só IDs. Adicionar campo `name`, ou FE faz join contra endpoint de lista (extra HTTP).
- **Time-bucketing explícito**: chaves Redis estão no segundo — FE faz bucketing client-side. Backend pre-bucketar para 15min/hora estabilizaria sparklines.
- **Monitoring StatusList**: HTTP devolve só roster. Padrão atual (merge HTTP roster + WS state) está correto e deve ser mantido.

#### Pure UI gaps (backend OK, só falta UI)
- **TopNGrid + AllItemsDialog**: dados disponíveis em `ramaisAtivos`/`agentesAtivos`/`volume` — UI ordena por métrica, fatia top 4, modal mostra resto.
- **StatusList rendering**: roster + WS state já fluem — UI mescla e mapeia código de status para palette de 4 estados.
- **Relabel `INCOMING/OUTGOING` → `recebidas/originadas`**: pura tradução de display.

### Ordem de execução proposta

1. **Construir 1 helper compartilhado** `src/lib/dashboard-shape.ts` com funções puras:
   - `flattenTimeseries(nested3Level): { timestamp, total, recebidas, originadas }[]`
   - `extractSparkline(nested3Level, id): number[]`
   - `aggregateById(nested3Level): { id, total, recebidas, originadas }[]`
   - `toDonutSummary(graphPayload): { label, value }[]`
2. **Reescrever adapters** em `pbxApi.getDashboard()`, criar para `callCenterApi`, `callRecordsApi`, `queuesApi`, `homeDashboardApi` (novo arquivo).
3. **Construir componentes catalogados** consumindo o shape canônico.
4. **Home dashboard como prova** — valida que pipeline funciona end-to-end.
