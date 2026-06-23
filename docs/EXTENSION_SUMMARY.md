# Resumo do Ramal (PBX) — `EXTENSION_SUMMARY.md`

> Espelho enxuto do **Resumo do Operador** ([`AGENT_SUMMARY.md`](AGENT_SUMMARY.md)), por **ramal** do PABX em vez de agente. Implementado em 2026-06-09. Dá paridade PBX↔Call Center, que antes não existia (o módulo PBX só tinha a listagem `pbx/extensions`).

Rota: **`/pbx/extensions/{extension}/summary`** (acionada pela ação "Resumo" no `RowActionsMenu` da listagem de ramais).

## Por que existe / o que muda em relação ao Resumo do Operador

Um ramal PBX **não tem** login/pausa/turno/jornada/projeto — só faz e recebe chamadas, e pertence a um **departamento**. Por isso o resumo do ramal é um subconjunto do resumo do operador:

| Seção | Operador | Ramal |
|---|---|---|
| Cabeçalho | nome + ramal + **projeto** + status de agente | nome + ramal + **departamento** + **device state** (AMI) |
| KPIs Chamadas (Total/Atendidas/Não-atend./Taxa) | ✅ | ✅ (idêntico) |
| Gráfico por hora + por direção + tabela por tipo | ✅ | ✅ (idêntico) |
| Tempos de Atendimento | TMA, **TMO**, Falado, Esperando | TMA, Falado, Esperando, **Duração total** (sem TMO — depende de jornada) |
| Índices (% Logado/Produtivo/Aderência) | ✅ | ❌ removido (depende de login) |
| Jornada (Logado/Livre/Pausas) | ✅ | ❌ removido |
| Eventos do dia / Pausas (donut) | ✅ | ❌ removido |
| Bloqueios | ✅ | ❌ removido |
| Histórico 7d/30d/60d/90d | Volume + Jornada + Produtividade + Bloqueios | **Volume + TMA** (só-chamada) |

**Device state** (badge do cabeçalho) — mapeamento real de `AsteriskConnection::deviceStateByStatus` (3 estados) + degradação:

| valor | label | cor |
|---|---|---|
| `NOT_INUSE` | Disponível | emerald |
| `INUSE` | Em uso | azul |
| `UNAVAILABLE` | Indisponível | cinza |
| `UNKNOWN` | Desconhecido | cinza (fallback quando a AMI falha — `safeDeviceState` nunca dá 500) |

> ⚠️ A spec original citava `IDLE/RINGING/BUSY`; a **verdade** é o `deviceStateByStatus` (3 estados acima). O frontend e o tipo `ExtensionDeviceState` seguem o real.

## ⚠️ Fonte unificada `call_processed` (F6/2026-06-12) — "hoje" tem lag ~10 min

**Mudança importante.** Até 2026-06-11 a aba **Dados do Dia** lia `cdr_recents` **ao vivo** (chamada aparecia em segundos) e o **Histórico** lia `report_synthetic` (pré-agregado). Com a **Fase 6 da unificação dos resumos (2026-06-12)** as duas abas passaram a sair da **mesma linhagem `call_processed`**:

- **Dados do Dia** (`overview` + `hourly`) → **`call_processed`** via `App\Service\EntitySummaryService` (conn `data_reports`), **não mais `cdr_recents`/`CallSummaryQuery`**.
- **Histórico** (`historic/7d`, `historic/weeks/{days}`) → `report_synthetic` (agregado de `call_processed` pelo pipeline).

**Consequência (trade-off aceito):** "hoje" deixou de ser tempo-real — agora tem **lag de ~10 min** do tick do `ez-call-report-generate` (que popula `call_processed` e regenera os `report_*` do dia corrente — Fase 2 NRT, 2026-06-09). Em compensação: **fonte ÚNICA** (resumos individuais + agregados + dashboards usam `call_processed`), 1 classificação de tipo só, e perf melhor (banco local `data_reports` vs `cdr_recents` no Asterisk remoto). **Tempo-real ao vivo fica nos painéis de Monitoramento**, não nos resumos.

> Por que isso é coerente com os resumos AGREGADOS: Departamento/Projeto/Fila nasceram já em `call_processed`; a F6 alinhou os individuais à mesma fonte. Ver [`AGENT_SUMMARY.md`](AGENT_SUMMARY.md) e a memória `project-aggregate-summaries-dept-project-queue`.

## Backend (`ez-call-api`)

Controller [`ExtensionSummaryController`](../../ez-call-api/App/Controller/ExtensionSummaryController.php) (`extends AsteriskController` — precisa da AMI pro device state). Rotas no grupo `/pbx` (área `pbx`, **sem barra final** — Slim estrito):

| Método | Rota | Handler | Fonte |
|---|---|---|---|
| GET | `/pbx/extensions/{extension}/summary/overview` | `overview` | **`call_processed`** (dia, via `EntitySummaryService::extensionDaySummary`) + AMI (device state) |
| GET | `/pbx/extensions/{extension}/summary/calls/hourly-outgoing` | `hourlyOutgoing` | **`call_processed`** (`extensionHourly`) |
| GET | `/pbx/extensions/{extension}/summary/calls/hourly-incoming` | `hourlyIncoming` | **`call_processed`** |
| GET | `/pbx/extensions/{extension}/summary/calls/hourly-internal` | `hourlyInternal` | **`call_processed`** |
| GET | `/pbx/extensions/{extension}/summary/historic/7d` | `historic7d` | `report_synthetic` (`type='TOTAL'`) |
| GET | `/pbx/extensions/{extension}/summary/historic/weeks/{days}` | `historicWeeks` | `report_synthetic` (`type='TOTAL'`, clamp [7,90]) |

Habilitadores compartilhados (também usados pelo Resumo do Operador e pelos resumos AGREGADOS):

- [`App\Service\EntitySummaryService`](../../ez-call-api/App/Service/EntitySummaryService.php) — **motor ÚNICO** dos resumos (lê `call_processed`, conn `data_reports`). `extensionDaySummary($ext,$date)` / `extensionHourly($ext,$date,$dir)` para o ramal; métodos `department*`/`project*`/`queue*` para os agregados. Roteamento espelha `DashboardReportService`. Desde **F6/2026-06-12** os controllers individuais consomem este motor (era `CallSummaryQuery`).
- [`App\Model\AsteriskCdr\CallSummaryQuery`](../../ez-call-api/App/Model/AsteriskCdr/CallSummaryQuery.php) — query service `cdr_recents` (renomeado de `AgentCallSummaryQuery`). **PERMANECE como referência de paridade** (gate console `summary:parity`), mas **não alimenta mais os resumos** — só `EntitySummaryService` os alimenta.
- [`App\Controller\Traits\CallSummaryShaping`](../../ez-call-api/App/Controller/Traits/CallSummaryShaping.php) — monta o bloco `calls` canônico (`buildCallsBlock`/`shapeCallsByType`/`resolveDateStart`), usado pelos dois controllers individuais. O `EntitySummaryService` emite o mesmo formato `daySummary` consumido por este trait.

Contrato do `overview`:
```jsonc
{
  "extension":  { "extension": "1000", "name": "Ramal 1000", "department_id": "2", "department_name": "Comercial" },
  "status_now": { "device_state": "NOT_INUSE" },         // NOT_INUSE|INUSE|UNAVAILABLE|UNKNOWN
  "date": "2026-06-09",
  "calls": { "total", "answered", "not_answered", "answer_rate", "duration_sec", "billsec_sum",
             "ringing_sec", "tma_sec", "incoming", "internal", "outgoing", "by_type" }   // = bloco do operador
}
```
Histórico (`report_synthetic` é **só-chamada** — sem login/pausa/ocupação/TMO): cada linha tem `call_answered_sum, call_total_sum, duration_sum, ringing_sum, billsec_sum, tma` (+ `period_date` no 7d / `week_start_date`+`week_end_date` nas semanas). Agregados vêm como **string** (alias SQL) → normalizar com `Number()` no front.

## Frontend (`ez-call-frontend`)

- View: [`src/views/PbxRamaisResumo.tsx`](../src/views/PbxRamaisResumo.tsx) (self-contained — espelha o operador sem as seções acima).
- Rota: `src/app/(protected)/pbx/extensions/[extension]/summary/page.tsx` (gate `RequirePermission perm={PERMISSIONS.PBX}`).
- Hooks: [`src/hooks/use-pbx-extension-summary.ts`](../src/hooks/use-pbx-extension-summary.ts) — 4 hooks SWR via `swrFetcher` (overview com `refreshInterval` 30s; demais sob demanda). **Não há api-client dedicado** — o equivalente do operador é dead-code (os hooks batem direto no `swrFetcher`).
- Tipos: [`src/types/pbx.ts`](../src/types/pbx.ts) — `ExtensionSummaryOverview`, `ExtensionDeviceState`, `ExtensionCallsBlock`, `ExtensionCallsByType`, `ExtensionHourlyCall`, `ExtensionHistoric{Day,Week,Response}`.
- Modo apresentação (fake): [`factories/pbx-extension-summary.ts`](../src/lib/presentation/factories/pbx-extension-summary.ts) + [`handlers/extension-summary.ts`](../src/lib/presentation/handlers/extension-summary.ts) (registrado em `handlers/index.ts`; só captura paths com `/summary/` — o CRUD de ramais continua no handler genérico).
- Entrada: ação **"Resumo"** (ícone `BarChart3`, 1ª no `RowActionsMenu`) em [`extension-table.tsx`](../src/modules/pbx/extensions/extension-table.tsx) → `router.push` em [`PbxRamais.tsx`](../src/views/PbxRamais.tsx).

## Validação (2026-06-09)

- Backend: `php -l` ok; golden-diff do operador **byte-idêntico** (7 endpoints); endpoints do ramal ao vivo OK (overview/hourly/historic/404).
- Frontend: `tsc --noEmit` limpo; navegação real (localhost:88) nas duas abas com dados reais; ação "Resumo" navega; 0 erros de console da página.

## Ao alterar

- Nova métrica de chamada → o bloco `calls` é compartilhado (trait `CallSummaryShaping`); muda nos **dois** resumos de uma vez.
- **Nunca** mexer nas `App\Model\Call\*` (queries homologadas, replicadas em 3 serviços).
- Mudou endpoint/shape → atualizar este doc na mesma PR (convenção do projeto).
