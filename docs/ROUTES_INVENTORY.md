# Inventário de Rotas — Backend ↔ Frontend

> Levantamento de coerência entre as rotas do `ez-call-api` (Slim 4 + Eloquent) e as chamadas feitas pelo `ez-call-frontend` (Next.js 14). Gerado em 2026-05-21 a partir de leitura direta dos controllers e dos `src/lib/api/*.ts`. **Nenhum arquivo de código foi alterado durante este levantamento.**

## Visão geral

- **Backend:** ~35 controllers, **~165 rotas HTTP** distribuídas em 15 grupos de área (`/auth`, `/users`, `/painel-agentes`, `/callcenter`, `/pbx`, `/queues`, `/call`, `/panel`, `/monitor`, `/dashboards`, `/stats`, `/system`, `/files`, `/flows`, `/integrations`, `/phone-list`).
- **Frontend:** **22 arquivos `*Api.ts`** em [`src/lib/api/`](../src/lib/api/), **~110 funções** que invocam o backend via `ApiService.request` ou `swrFetcher`.
- **Cobertura:** ~85% das rotas backend têm pelo menos um caller no frontend. Alguns clients TS apontam para rotas que não existem no `ez-call-api` (herança do fork do CRM base) — listados em §C3.

---

## A. Mapa Backend — assinaturas

### A1. `/auth` — Admin auth

Arquivo: [`App/Controller/AuthController.php`](../../ez-call-api/App/Controller/AuthController.php)

| Verb | Rota | Body / Query | Notas |
|---|---|---|---|
| GET | `/auth/check/` | — | Renova cookie |
| POST | `/auth/login/` | `username`, `password` (req) | md5; retorna JWT |
| PUT | `/auth/logout/` | — | |
| ANY | `/auth/profile/` | PUT: `username`,`name`,`email` (req); `password`,`password-confirm` (opt); `projects[]`,`departments[]` (opt) | Atualiza snapshot Redis sem relogin |

### A2. `/painel-agentes` — Operador

Arquivo: [`App/Controller/AgentPanelController.php`](../../ez-call-api/App/Controller/AgentPanelController.php)

| Verb | Rota | Body / Query | Notas |
|---|---|---|---|
| POST | `/painel-agentes/login/` | `username`, `password` | CPF **com máscara** |
| GET | `/painel-agentes/check/` | — | |
| PUT | `/painel-agentes/logout/` | — | |
| ANY | `/painel-agentes/profile/` | PUT: `name` (req), `password` (opt) | |
| GET | `/painel-agentes/pause-list/{project_id}/` | path | |
| POST | `/painel-agentes/pause/` | `pause_id` (req) | |
| POST | `/painel-agentes/unpause/` | — | |
| POST | `/painel-agentes/unlock/` | `username`, `password` | |
| POST | `/painel-agentes/unlock-request/` | `type='agent'` ou `type='coordinator'` + `username`,`password`,`reason` | |
| POST | `/painel-agentes/remove-dnd/` | — | |
| POST | `/painel-agentes/make-call/` | `number` (req) | |
| POST | `/painel-agentes/make-call-by-queue/` | — | ⚠️ Hardcoded `34991922846`/queue 100 |
| GET | `/painel-agentes/last-calls/` | — | Dict por timestamp |
| GET | `/painel-agentes/last-events/` | — | |
| GET | `/painel-agentes/device-state/` | — | |
| GET | `/painel-agentes/phone-list` | — | ⚠️ **Sem barra final** (anomalia no grupo) |

### A3. `/users` — Supervisores (admin do EzCall)

Arquivo: [`App/Controller/UserController.php`](../../ez-call-api/App/Controller/UserController.php)

| Verb | Rota | Body / Query | Notas |
|---|---|---|---|
| GET | `/users/` | `page`,`pagination` | |
| GET | `/users/list` | — | Retorna `{value,label}` |
| GET | `/users/{id}` | path | ⚠️ **Sem barra final** |
| POST | `/users/` | `name`,`username`,`password`,`password-confirm`,`email`,`role_id` (req); `projects[]`,`departments[]` (opt) | |
| PUT | `/users/{id}` | mesmos campos (password opcional) | |
| DELETE | `/users/{id}` | — | Bloqueia ADMIN |
| GET | `/users/session-extension/{extension}` | path | |

### A4. `/callcenter` — Operação

Arquivos: [`ProjectController.php`](../../ez-call-api/App/Controller/ProjectController.php), [`PauseController.php`](../../ez-call-api/App/Controller/PauseController.php), [`AgentController.php`](../../ez-call-api/App/Controller/AgentController.php), [`EventController.php`](../../ez-call-api/App/Controller/EventController.php), [`NotificationController.php`](../../ez-call-api/App/Controller/NotificationController.php)

Padrão CRUD `/callcenter/{projects|pauses|agents}/` com `index/list/show/create/update/delete`. Especial:

| Verb | Rota | Body principal | Notas críticas |
|---|---|---|---|
| POST | `/callcenter/pauses/` | `name`,`description`,`type` (IMPRODUTIVO\|PRODUTIVO),`limit`,`tolerance` (**minutos**),`isLogin`,`active`,`projects[]` | DB grava em **segundos** via setter ×60 |
| PUT | `/callcenter/pauses/toggle/{id}` | — | ⚠️ **Bug**: sempre seta `active=0` |
| POST | `/callcenter/events/login` | `agent_id` | Usa **PK agents.id**, não extension |
| POST | `/callcenter/events/logout` | `agent_id` | idem |
| POST | `/callcenter/events/pause` | `agent_id`, `pause_id` | idem |
| POST | `/callcenter/events/unpause` | `agent_id` | idem |
| POST | `/callcenter/events/unlock` | `agent_id` | idem |
| POST | `/callcenter/events/call-hangup` | `channel` | ⚠️ AMI channel, não extension |
| POST | `/callcenter/events/call-transfer` | `channel`,`extension` (req); `context`,`priority` **ignorados** | hardcode `from-internal`, priority 1 |
| PUT | `/callcenter/events/toggle-dnd` | `extension` | |
| PUT | `/callcenter/events/validate/{id}` | path | |
| POST | `/callcenter/notifications/extension` | `extension`,`message`,`type` | |
| POST | `/callcenter/notifications/extension-call` | `extension`,`phoneNumber`,`body` | |
| POST | `/callcenter/notifications/agent-forward` | `extension`,`subject`,`content` | |

**Campos obrigatórios de `POST /callcenter/agents/`:** `name`, `extension`, `account_code`, `project_id`, `entry_time`, `break1_time`, `lunch_time`, `break2_time`, `exit_time`, `shift`, `agent_login`, `agent_password`, `login_hour_active`, `login_lock_active` (14 campos). Opcionais: `phone1`, `phone2`, `email`, `observation`. Em PUT, `extension` não é atualizável.

### A5. `/pbx` — Telefonia

Arquivos: [`DepartmentController.php`](../../ez-call-api/App/Controller/DepartmentController.php), [`ExtensionController.php`](../../ez-call-api/App/Controller/ExtensionController.php)

CRUD padrão. Em `/pbx/extensions/{extension}` a **PK é string do ramal**, não id. Create exige `name`, `extension`, `password` + opcionais `account_code`, `department_id`, `phone1/2`, `email`, `skype`. Cria simultaneamente em Asterisk (`User`, `Sip`, `Device`) e em EzCall (`Extension`), reload AMI no final.

### A6. `/queues`

Arquivos: [`QueueController.php`](../../ez-call-api/App/Controller/QueueController.php), [`QueueMemberController.php`](../../ez-call-api/App/Controller/QueueMemberController.php)

| Verb | Rota | Notas |
|---|---|---|
| GET | `/queues/` | `page`,`pagination` |
| GET | `/queues/list/` | `{value,label}` |
| GET | `/queues/list-with-agents/` | IDs onde agentes são membros |
| GET | `/queues/show/{queue_id}/` | ⚠️ rota `show/{id}`, não `/{id}` |
| GET | `/queues/{id}/members/` | `id` numérico obrigatório |
| GET | `/queues/{id}/members/list/` | `{value:extension,label:name}` |

### A7. `/call` — Relatórios de chamadas

Arquivos: [`ReportCallProcessedController.php`](../../ez-call-api/App/Controller/ReportCallProcessedController.php), [`ReportController.php`](../../ez-call-api/App/Controller/ReportController.php)

| Verb | Rota | Query/Body | Notas |
|---|---|---|---|
| POST | `/call/reports/historic/{incoming,outgoing,internal,abandoned}` | `page`,`pagination`,`startDate`,`endDate`,`extension`,`number`,`answered`,`queue` (JSON body) | `call_processed` |
| GET | `/call/reports/historic/last-processed` | — | |
| GET | `/call/reports/recent/{incoming,outgoing,internal,abandoned}/` | `page`,`pagination`,`start_date`,`end_date`,`search`,`disposition`,`download` | ⚠️ **snake_case** (vs historic camelCase) |
| GET | `/call/reports/recent/last-call/` | — | |

### A8. `/callcenter/reports`, `/pbx/reports`, `/queues/reports`

Relatórios históricos por área. GET com `page`,`pagination`,`startDate`,`endDate`,`search`,`download`. Variações:

- `/callcenter/reports/historic/analytic/`, `/synthetic/`: + `extension[]`
- `/callcenter/reports/pauses/`, `/callcenter/reports/unlocks/`: GET lista + `DELETE /{id}`
- `/pbx/reports/historic/analytic/`: + `extension[]`, `department_id`
- `/pbx/reports/historic/synthetic/`: + `type`, `email[]`
- `/queues/reports/historic/sla/`: + `queue` (CSV)

### A9. `/panel` — Supervisor

Arquivo: [`PanelController.php`](../../ez-call-api/App/Controller/PanelController.php)

| Verb | Rota | Notas |
|---|---|---|
| GET | `/panel/agents/active` | ⚠️ **dict por extension** |
| GET | `/panel/agents/logged` | array |
| GET | `/panel/agents/paused` | array |
| GET | `/panel/agents/paused-status` | enriquecido com LATE/LOCKED |
| GET | `/panel/extensions/active` | ⚠️ **dict por extension** |

### A10. Outros

- **`/monitor/*`** ([`MonitorController.php`](../../ez-call-api/App/Controller/MonitorController.php)): AMI passthrough (sem validação ou transformação). 9 rotas GET + `POST /monitor/queue-information/` com `queue`, `extension`.
- **`/dashboards/*`** ([`DashboardController.php`](../../ez-call-api/App/Controller/DashboardController.php)): 7 GETs sem parâmetros — `pbx`, `callcenter`, `queue`, `record`, `monitoring`, `home-departments`, `home-projects`. Agregam Redis com chaves `Stats:YYYY-MM-DD:HH:MM:SS:*`.
- **`/stats/extension-performance-aggregated/`**: POST mas usa `extension` como **query string** (não body). 422 se ausente.
- **`/system/stats/reprocess`**: POST `from`,`to` (YYYY-MM-DD HH:mm:ss req.), `extension` opt. Clamp 24h.
- **`/system/settings/`**: GET lista agrupada por prefix; `PUT /{id}` com `content` (validação por tipo: Boolean/Number/String).
- **`/files/{download,convert,load}-record/{file_id}`**: streaming via cURL para `ASTERISK_MANAGER_HOST/api-ezcall/audio_file.php`.
- **`/flows/*`** + **`/flows/files/audios/*`**: editor de URA + gerenciamento de áudios.
- **`/integrations/*`**: CRUD + `PUT /{id}/toggle-active` + `POST /{id}/test`. `secrets` criptografados via `CryptoService`; update com `secrets` cria nova versão.
- **`/phone-list/*`**: CRUD simples + `GET /painel-agentes/phone-list` (mesma view, contexto do operador).
- **`/system/teste`, `/system/teste-call-queue`, `/system/reload-core`, `/system/view-errors-logs`, `/health`, `POST /client-socket/send/`**: utilitários.

---

## B. Inventário Frontend

22 arquivos em [`src/lib/api/`](../src/lib/api/). Os que efetivamente batem em rotas do `ez-call-api`:

| Arquivo | Funções principais | Rotas backend usadas |
|---|---|---|
| [`auth.ts`](../src/lib/api/auth.ts) | `adminAuthApi.{check,login,logout,getProfile,updateProfile,resetPassword}` | `/auth/{check,login,logout,profile,reset-password}/` |
| [`agent-auth.ts`](../src/lib/api/agent-auth.ts) | `agentAuthApi.{check,login,logout,getProfile,updateProfile}` | `/painel-agentes/{check,login,logout,profile}/` |
| [`users.ts`](../src/lib/api/users.ts) | `systemUsersApi.{list,getUser,create,update,remove,resetPassword}` + `rolesApi.listFlat` | `/users/`, `/users/{id}` (sem barra), `/roles/list` |
| [`operator.ts`](../src/lib/api/operator.ts) | `operatorApi.{getLastCalls,getLastEvents,getPauseList,getPhoneList,startPause,stopPause,unlock,unlockRequest,removeDND}` | `/painel-agentes/*` |
| [`call-center.ts`](../src/lib/api/call-center.ts) | CRUD `projects`, `pauses`, `agents`; reports; `getDashboard` | `/callcenter/*`, `/dashboards/callcenter/` |
| [`call-records.ts`](../src/lib/api/call-records.ts) | `listIncoming/Outgoing/Internal`, `getDashboard*` | `/call/reports/recent/*`, `/dashboards/record/` |
| [`pbx.ts`](../src/lib/api/pbx.ts) | CRUD `departments`, `extensions`; reports; `getDashboard*` | `/pbx/*`, `/dashboards/pbx/` |
| [`queues.ts`](../src/lib/api/queues.ts) | `list`, `getMembers`, `listSla`, `listOptions`, `getDashboardCanonical` | `/queues/*`, `/dashboards/queue/` |
| [`monitoring.ts`](../src/lib/api/monitoring.ts) | `unpause`, `logout`, `hangup`, `unlock`, `toggleDnd`, `getActiveAgents` | `/callcenter/events/*`, `/panel/agents/active` |
| [`home.ts`](../src/lib/api/home.ts) | `getDepartments`, `getProjects`, `getOverview`, `*WithCounts` | `/dashboards/home-{departments,projects}/` |
| [`phone-list.ts`](../src/lib/api/phone-list.ts) | `list`, `getContact`, `create`, `update`, `remove` | `/phone-list/` (POST) e `/phone-list/{id}` (sem barra) |
| [`files.ts`](../src/lib/api/files.ts) | `convertRecord`, `getRecordUrl`, `getDownloadUrl` | `/files/{convert,load,download}-record/{id}` |
| [`settings.ts`](../src/lib/api/settings.ts) | `list`, `update` | `/system/settings/`, `/system/settings/{id}` |
| [`system.ts`](../src/lib/api/system.ts) | `reloadCore` | `/system/reload-core` |
| [`config.ts`](../src/lib/api/config.ts) | (módulo de configuração, não é API service) | — |
| [`base.ts`](../src/lib/api/base.ts) | `ApiService.request`, `swrFetcher` (infra) | — |

---

## C. Coerência cruzada

### C1. ✅ Coerentes (frontend envia o que o backend espera)

| Frontend | Backend | Observação |
|---|---|---|
| `agentAuthApi.login({username,password})` | `POST /painel-agentes/login/` | ✅ |
| `operatorApi.startPause({pause_id})` | `POST /painel-agentes/pause/` | ✅ |
| `operatorApi.unlock({username,password})` | `POST /painel-agentes/unlock/` | ✅ |
| `operatorApi.unlockRequest({type:'agent'\|'coordinator',...})` | `POST /painel-agentes/unlock-request/` discriminado por `type` | ✅ |
| `monitoring.hangup({channel})` | `POST /callcenter/events/call-hangup` | ✅ usa `channel`, não extension |
| `monitoring.toggleDnd({extension})` | `PUT /callcenter/events/toggle-dnd` | ✅ |
| `monitoring.unpause/logout({agent_id})` | `POST /callcenter/events/{unpause,logout}` | ✅ se passar PK `agents.id` |
| `monitoring.getActiveAgents()` | `GET /panel/agents/active` | ✅ cliente normaliza dict com `Object.values()` |
| CRUD `projects`/`pauses`/`agents`/`departments`/`extensions`/`phone-list` | rotas equivalentes | ✅ shape genérico repassado |
| `call-records.listIncoming/Outgoing/Internal(params)` | `GET /call/reports/recent/*` | ✅ |
| `pbx.getAnalytic/Synthetic(params)` | `GET /pbx/reports/historic/*` | ✅ |
| `queues.listSla(params)` | `GET /queues/reports/historic/sla/` | ✅ |
| `home.*` | `GET /dashboards/home-{departments,projects}/` | ✅ (com adapter pesado) |
| `phone-list` GET/PUT/DELETE em `/phone-list/{id}` sem barra | Backend coerente | ✅ trailing slash documentado |
| `systemUsersApi.getUser('/users/{id}')` sem barra | Backend `GET /users/{id}` | ✅ documentado |
| `operator.getPhoneList('/painel-agentes/phone-list')` sem barra | Backend coerente | ✅ documentado |

### C2. Divergências — status atual

| # | Pareamento | Problema | Status |
|---|---|---|---|
| 1 | `adminAuthApi.login` ↔ `POST /auth/login/` | (Bug histórico: caller legado passava `email`.) | ✅ **Resolvido** — `LoginView` (`src/views/Login.tsx`) passa `{username, password, remember}`; tipo `AdminLoginRequest` força o shape correto |
| 2 | `monitoring.unlock({agent_id, reason})` ↔ `POST /callcenter/events/unlock` | Suspeita inicial: backend ignoraria `reason` | ✅ **Não é divergência** — `EventController::unlock` → `doUnlock($body)` (`Traits/AgentEvent.php:352`) lê `reason`, exige preenchimento e persiste via `createUnlockEvent(..., $reason, ...)`. Auditoria completa |
| 3 | `call-center.getAnalytic` ↔ backend `/callcenter/reports/historic/analytic/` | Path do cliente sem `historic` | ✅ **Resolvido** — path corrigido em `lib/api/call-center.ts` + chave atualizada em `lib/presentation/handlers/reports.ts` |
| 4 | `call-center.getSynthetic` ↔ backend `/callcenter/reports/historic/synthetic/` | idem | ✅ **Resolvido** |
| 5 | `call-center.getOperatorSummary('/callcenter/agents/{id}/summary/')` ↔ backend `/callcenter/agent/summary/{id}/calls/` | Path completamente diferente | ✅ **Resolvido** — método deletado (tinha zero callers); backend ainda existe como fixture com `extension=2000` hardcoded — feature a implementar |
| 6 | `pauseController::toggle` ↔ qualquer caller | Bug backend sempre seta `active=0` | ✅ **Corrigido no backend** |
| 7 | `EventController` "unpause/logout/unlock" — frontend passa `agent_id` | Backend lê `agent_id` (PK `agents`), não extension | ✅ **Resolvido** — `agent-profile-sheet.tsx` tem comentário explícito (linhas 62, 148) e usa `agent.agentId` (de `event.agentId`/`agentsActive[ext].id`), nunca `extension`. Guard com `agentIdStr != null` antes de chamar |
| 8 | `pauses.create/update` `limit`/`tolerance` | Backend trata como **minutos**, salva em segundos via setter | ✅ **Não é bug** — contrato sutil, frontend e backend já alinhados (form `pause-form.tsx` labels "Limite (minutos)" / "Tolerância (minutos)") |
| 9 | `agents.create` — backend exige 14 campos obrigatórios | Frontend manda `data` genérico | ✅ **Resolvido** — `agent-validation.ts` (Zod) cobre os 14 campos obrigatórios + 4 opcionais, bate exatamente com o esperado |

### C3. Clients TS sem rota equivalente em `ez-call-api`

Os arquivos abaixo foram herdados do fork do CRM base e apontam para endpoints que **não existem** no `ez-call-api`. Estão fortemente acoplados ao app (importados em hooks, dialogs e views), então uma limpeza envolve refatoração mais ampla.

| Arquivo | Endpoint chamado | Callers (importadores) |
|---|---|---|
| [`organization-users.ts`](../src/lib/api/organization-users.ts) | `/users/invite`, `/users/{id}/status`, `/users/bulk-remove`, `/users/bulk-status` | `src/hooks/use-team.ts`, `src/modules/team/edit-team-member-dialog.tsx` |
| [`admin-audit.ts`](../src/lib/api/admin-audit.ts) | `/super-admin/audit` | `src/modules/admin-audit/audit-table.tsx` (apenas tipo `AuditLogEntry`) |
| [`admin-grants.ts`](../src/lib/api/admin-grants.ts) | `/super-admin/grants*` | `src/modules/admin-grants/create-grant-dialog.tsx`, `grants-table.tsx`, `src/modules/super-admin/sa-viewing-banner.tsx` |
| [`super-admin.ts`](../src/lib/api/super-admin.ts) | `/super-admin/{stats,organizations,users}` | 5 dialogs em `src/modules/super-admin/` + `src/modules/users/organization-switcher-dialog.tsx` |
| [`customers.ts`](../src/lib/api/customers.ts) | `/customers*` | `src/hooks/use-customers.ts` |
| `usersApi` em [`users.ts`](../src/lib/api/users.ts) | `/contact-organization/*` | (verificar callers) |
| `authApi` em [`auth.ts`](../src/lib/api/auth.ts) | `/auth/switch-organization`, `/auth/exit-assume`, `/auth/setup-status`, `/auth/setup`, `/auth/register`, `PUT /users/profile` | `src/hooks/use-auth.ts` (central), `src/views/Login.tsx`, `src/views/Setup.tsx`, `src/modules/auth/request-access-dialog.tsx`, `src/modules/super-admin/sa-viewing-banner.tsx` |

⚠️ Importante: `auth.ts` e `users.ts` **exportam tanto símbolos válidos quanto legados** — não devem ser deletados inteiros, apenas os exports legados (`authApi`, `usersApi`).

### C4. Rotas backend sem caller visível no frontend

| Rota backend | Status |
|---|---|
| `/callcenter/agent/summary/{id}/calls/*` | Sem caller (método `getOperatorSummary` foi removido — endpoints backend são fixtures com extension hardcoded, ver B4) |
| `/callcenter/events/{logged,paused,locked}` | Provavelmente consumido via WS, não HTTP direto |
| `/callcenter/events/{login,pause,validate/{id}}` | Sem caller — features de painel admin ainda não implementadas em v2 |
| `/callcenter/events/call-transfer` | Sem caller |
| `/integrations/*`, `/flows/*`, `/flows/files/audios/*` | Sem client em `lib/api/` — features de URA fora do escopo atual |
| `/system/teste`, `/system/teste-call-queue` | Endpoints de debug |
| `/dashboards/monitoring/` | Sem caller (existem `dashboards/queue/`, `pbx/`, `callcenter/`, `record/`) |
| `/users/session-extension/{extension}` | Sem caller |
| `/stats/extension-performance-aggregated/` | Possivelmente chamado internamente pelo `AgentPanelController` |
| `/health`, `/system/view-errors-logs`, `/system/reload-core`, `POST /client-socket/send/` | Utilitários |

---

## D. Sumário executivo

### ✅ Contratos validados e corrigidos (2026-05-22)

1. `adminAuthApi.login` envia `{username, password, remember}` (cf. tipo `AdminLoginRequest`).
2. `call-center.getAnalytic/getSynthetic` apontam para `/callcenter/reports/historic/{analytic,synthetic}/`.
3. `call-center.getOperatorSummary` removido (zero callers; backend é fixture).
4. `monitoring.unlock.reason` — confirmado: backend persiste corretamente via `doUnlock` → `createUnlockEvent`. Falso alarme do inventário inicial.
5. `pauses.create/update` — contrato minuto/segundo respeitado nos dois lados (form rotula explicitamente).
6. `/callcenter/events/{unpause,logout,unlock}` — `agent-profile-sheet.tsx` usa `agent.agentId` (PK) com guard explícito.
7. `agents.create` — Zod schema cobre os 14 campos obrigatórios + 4 opcionais.

### ⚠️ Riscos abertos

_Nenhum item em aberto que afete contratos backend↔frontend._

### Quirks coerentes (intencionais)

1. Trailing slash inconsistente é **intencional** em vários casos (`/users/{id}`, `/phone-list/{id}`, `/painel-agentes/phone-list`).
2. `/panel/agents/active` e `/panel/extensions/active` retornam **dict por extension** (cliente normaliza com `Object.values()`).
3. Endpoints `/list` retornam `{value,label}` (não `{id,name}`).
4. `EventController::callHangup` usa `channel` AMI, não extension.
5. `EventController::callTransfer` ignora `context`/`priority` do body (hardcode `from-internal`, priority 1).

### Backlog backend

1. ✅ `PauseController::toggle` — corrigido.
2. `AgentPanelController::makeCallByQueue` hardcoded `34991922846`/queue 100 — **mantido intencionalmente** como ferramenta de teste em dev (não usado em produção; ver decisão de não-mexer).
3. `AgentSummaryController::*` ignora `{id}`, hardcoded extension 2000 — **feature a implementar**.
4. `SystemController::teste*` — fixtures de debug (serão removidas).
5. ✅ md5 para senhas — migração para bcrypt aplicada (2026-05-22): helper `App\Util\Password` + auto-upgrade transparente nos 3 entry points de login + writes em `User/Agent/AgentPanel/Auth` controllers + seed `users` em init-db. Senhas existentes em md5 migram organicamente no próximo login do usuário.

---

## Como usar este inventário

- **Validados/Corrigidos (D1–D7)** → contratos sólidos; próximas releases podem confiar.
- **Quirks (D-quirks)** → manter; já documentados em memória/CLAUDE.md.
- **Backend** → 2 itens pendentes (AgentSummaryController feature, SystemController::teste cleanup); makeCallByQueue mantido como teste-dev; md5 e toggle resolvidos.
