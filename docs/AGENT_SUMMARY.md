# Agent Summary — Resumo do Operador (Call Center)

> Painel de detalhe de um operador de Call Center. Acessado via
> `/call-center/operadores/{id}/resumo` (item "Resumo" no `RowActionsMenu`
> da tabela de operadores).
>
> Equivalente a "Relatório Sintético CC filtrado por agente" + KPIs em
> tempo real (status atual, eventos abertos) + métricas de bloqueios.

Quando esta doc e o código divergirem, **o código vence** — mas atualize a
doc na mesma PR.

---

## 1. Estrutura da página

Duas abas (`Tabs variant="underline"`):

- **Dados do Dia** — KPIs do dia, gráficos do dia, eventos e bloqueios de hoje. ⚠️ Desde **F6/2026-06-12** os KPIs de **chamada** vêm de `call_processed` (lag ~10 min do tick), **não** mais tempo-real; só o **badge de status** do cabeçalho (`/live-status`, Redis) é tempo-real. Tempo-real ao vivo fica no Monitoramento.
- **Histórico** — janelas de 7 / 30 / 60 / 90 dias com 3 painéis empilhados.

Cabeçalho fixo no topo (ambas as abas) com nome, ramal, turno e a caixa
**Status atual** — desde 2026-06-11 alimentada pelo endpoint `/live-status`
(`useAgentLiveStatus`, polling ~8s), com **6 estados** (Deslogado / Disponível /
Em Pausa / Bloqueado / Em Ligação / Indisponível) e **controles inline** de
supervisão (Tirar de pausa · Desbloquear · Forçar logout). Detalhe na §10.

Botão "Atualizar" no `PageHeader` (icon-only `RefreshCw`) faz `globalMutate`
em todas as chaves SWR cujo prefixo começa com `/callcenter/agent/summary/{id}/`.

---

## 2. Estrutura "Dados do Dia"

Reorganizada em 2 blocos semânticos (Chamadas / Eventos), com Índices no topo
como leitura executiva:

```
┌──────────────────────────────────────────────────┐
│ Cabeçalho (nome, ramal, status atual)            │
├──────────────────────────────────────────────────┤
│ Índices                  ← 4 cards (sempre visíveis)
│   [% Logado] [% Produtivo] [Aderência] [Pausa Total]
├──────────────────────────────────────────────────┤
│ ◆ BLOCO CHAMADAS
│   KpiCalls               (4 cards)
│     [Total] [Atendidas] [Não Atend.] [Taxa]
│   HourlyArea             (linha cheia)
│   [CallsByDirection | CallsByTypeTable]  (2 cols)
│   KpiTimes               (4 cards)
│     [TMA] [TMO] [Falado] [Esperando]
├──────────────────────────────────────────────────┤
│ ◆ BLOCO EVENTOS
│   KpiJourney             (4 cards)
│     [Logado] [Livre] [Pausa Prod.] [Pausa Improd.]
│   [EventsTable (2 cols) | PausesPie (1 col)]
│   LocksTable             (linha cheia)
└──────────────────────────────────────────────────┘
```

### 2.1 — Os 16 KPIs (paridade com relatório sintético)

Cada seção tem 4 cards. Total 16 cards no painel diário.

| Seção | KPIs |
|---|---|
| **Chamadas** | Total · Atendidas · Não atendidas · Taxa de Atendimento |
| **Tempos de Atendimento** | TMA · TMO · Falado · Esperando (ring) |
| **Jornada** | Logado · Livre · Pausa Produtiva · Pausa Improdutiva |
| **Índices** | % Logado · % Produtivo · Aderência ao Turno · Pausa Total |

**Aderência ao Turno** = `login_sec / expected_shift_sec` (cap 100%).
`expected_shift_sec` vem de `Agent.exit_time − Agent.entry_time`; quando
ausentes, fallback por shift no demo (INTEGRAL=9h, MANHA=5h, TARDE=5h).
Quando o backend devolve `null` (sem turno cadastrado), o card mostra "—"
+ hint "turno não cadastrado".

Fórmulas espelham `ReportCallCenterController::synthetic`:

- `% Logado` = `duration * 100 / login_time`
- `% Produtivo` = `duration * 100 / GREATEST(duration, pause_produtivo)`
- `TMO` = `duration / call_total` (segundos por chamada)
- `Livre` = `login - GREATEST(duration, pause_produtivo)`

### 2.2 — Componentes do bloco Chamadas

- **HourlyArea** — AreaChart 3 séries (Recebidas/Originadas/Internas) por hora.
  Eixo X tem hora "HH:00" normalizada (backend devolve `YYYY-MM-DD HH:00:00`
  → extraída via regex em `indexHourly`).
- **CallsByDirection** — BarChart empilhado 3×2 (Recebidas/Originadas/Internas × Atendidas/Não atend).
- **CallsByTypeTable** — DataTable 3×7 com `total_calls` / `answered_calls` / `not_answered` / `tma_sec` / `billsec_sum` / `ringing_sec` por direção.

### 2.3 — Componentes do bloco Eventos

- **EventsTable** — card mostra os **6 eventos mais recentes** (`EVENTS_VISIBLE_LIMIT`), ordenados por `start` **desc** (o "Em andamento" sobe ao topo; backend devolve asc). Colunas Nome / Tipo (badge) / Duração / Status; "Em andamento" vira Badge primary, "Encerrado" texto muted, login vira "Login" + badge. Quando há >6, rodapé **"Ver todos (N eventos)"** (Button ghost) abre um modal (`Dialog maxWidth="3xl"`) com a lista completa rolável (`max-h-[60vh] overflow-y-auto`).
  - **Pills de filtro no modal** (`Tabs variant="pill"` controlado): **Login / Produtivas / Improdutivas** (derivadas de `alias` + `type` via `eventCategory`, com contagem). **Sem aba "Todos"** e default **Login** (sempre não-vazio — login existe para haver pausas). Trocar de pill filtra a lista completa.
  - No modal a coluna **Tipo sai** (redundante com a pill ativa) e entram **Início / Fim** (`fmtDateTime` → `HH:mm:ss`, local sem fuso; Fim/Duração = "—" quando "Em andamento"). Card e modal compartilham o sub-componente `EventsRows`, parametrizado por `showType` (card) e `showTimes` (modal).
- **PausesPie** — `DonutSummary` catalogado (mesmo da home), 2 fatias (Produtivas / Improdutivas), centro mostra `sec2time(total)`. `innerRadiusPct={62}`, **`height={220}`**. O card é `flex flex-col` e o conteúdo (donut / loading / vazio) fica num wrapper `flex-1 items-center justify-center` → **donut centralizado verticalmente** no espaço que o `h-full` estica para acompanhar a altura da `EventsTable` ao lado (senão o donut fica colado no topo, desproporcional).
- **LocksTable** — Bloqueios do dia (resolvidos + em curso). Header tem Badge "N em curso" quando há `IN_PROGRESS`. Colunas: Pausa / Início / Duração / Status / Supervisor.

---

## 3. Estrutura "Histórico"

Tabs 7d / 30d / 60d / 90d. Cada bucket renderiza:

```
┌──────────────────────────────────────────────────┐
│ HistoricKpis (4 cards agregados do período)     │
│   [Chamadas] [TMA médio] [Tempo Logado] [Ocupação%]
├──────────────────────────────────────────────────┤
│ Painel 1 — Volume de chamadas (LineChart)        │
│   Total × Atendidas                              │
├──────────────────────────────────────────────────┤
│ Painel 2 — Jornada (StackedBar)                  │
│   Em chamada / Pausa Prod. / Pausa Improd. / Livre
├──────────────────────────────────────────────────┤
│ Painel 3 — Produtividade (LineChart dual axis)   │
│   TMA / TMO (esq.)  ·  % Logado (dir., dashed)   │
├──────────────────────────────────────────────────┤
│ HistoricLocksPanel                               │
│   4 KPIs + tabela top 3 pausas                   │
└──────────────────────────────────────────────────┘
```

### Granularidade
- **7d** → dia-a-dia (`GET /historic/7d`)
- **30d / 60d / 90d** → semana ISO (`GET /historic/weeks/{days}`)

Cap de 90 dias respeita a retenção do pipeline `report_synthetic_cc`.

### Formatação de datas (pt-BR)
- Eixo X 7d: `DD/MM` (`fmtDayShort`)
- Eixo X weeks: `DD/MM` do início da semana
- Tooltip 7d: `DD/MM/AAAA` (`fmtDayFull`)
- Tooltip weeks: `DD/MM/AAAA – DD/MM/AAAA` (intervalo)

Dados continuam ISO no shape do gráfico (`date: "2026-05-19"`) — formatação
é apenas visual via `tickFormatter` / `labelFormatter` do recharts. Garante
sort cronológico estável em ranges que cruzam virada de ano.

---

## 4. Endpoints (backend)

Todos sob `/callcenter/agent/summary/{id}/*` em
[`ez-call-api/App/Controller/AgentSummaryController.php`](../../ez-call-api/App/Controller/AgentSummaryController.php).

| Método | Rota | Função |
|---|---|---|
| GET | `/overview` | Cabeçalho + 16 KPIs do dia + `by_type[]` + status atual (`status_now`, 4 estados — usado só p/ a ficha/`login_start`, **não** mais para o badge de status). **Bloco `calls` vem de `call_processed` via `EntitySummaryService` desde F6/2026-06-12** (era `cdr_recents`); jornada/eventos/locks INTOCADOS |
| GET | `/live-status` | **Status AO VIVO (só Redis, zero AMI)** — dirige o badge do cabeçalho + os controles inline. Ver §10. **Este é o único dado tempo-real do resumo** |
| GET | `/events` | Lista LOGIN + PAUSAs do dia (com `pause_name` em batch) |
| GET | `/locks/today` | Bloqueios resolvidos (`unlocks`) + em curso (eventos estourados) |
| GET | `/calls/` | Sumário por direção (**`call_processed` via `EntitySummaryService::extensionDaySummary`** desde F6; era `CdrRecentSynthetic`) |
| GET | `/calls/hourly-outgoing` | Volume por hora — saída (`call_processed` via `extensionHourly`) |
| GET | `/calls/hourly-incoming` | Volume por hora — entrada (`call_processed`) |
| GET | `/calls/hourly-internal` | Volume por hora — interna (`call_processed`) |
| GET | `/historic/7d` | Histórico dia-a-dia (7 dias) |
| GET | `/historic/weeks/{days}` | Histórico semanal, `days` em [7, 90] |
| GET | `/historic/locks/{days}` | KPIs agregados de bloqueios + top 3 pausas |

Aceita `?date_start=YYYY-MM-DD` nos endpoints diários (default = hoje).

### Cuidados ao implementar novos endpoints

**Naming canônico do `CdrRecentSynthetic`** (≠ `report_synthetic_cc`):
- CdrRecent → `total_calls`, `answered_calls`, `total_call_duration`, `total_talk_time`, `total_ring_time` (prefixo `total_`)
- Synthetic → `call_total_sum`, `call_answered_sum`, `duration_sum`, `billsec_sum` (sufixo `_sum`)

Frontend tem 2 famílias de tipos refletindo isso (`AgentCallsSummary` vs `AgentHistoricAggregates`). Ver [`src/types/call-center.ts`](../src/types/call-center.ts).

### Métricas derivadas — fórmulas únicas

Todas as derivadas espelham `ReportCallCenterController::synthetic`. Quando
adicionar nova derivada, **replicar tanto no `overview()` (per-day in-memory)
quanto em `historicAggregateFields()` (SQL no `Synthetic`)** para coerência
cross-view. Helper `historicAggregateFields()` já agrupa o SELECT comum entre
`historic7d` e `historicWeeks`.

---

## 5. Frontend — arquivos da feature

- **View**: [`src/views/CallCenterOperadoresResumo.tsx`](../src/views/CallCenterOperadoresResumo.tsx) (~1500 linhas)
- **Rota**: [`src/app/(protected)/call-center/operadores/[id]/resumo/page.tsx`](../src/app/(protected)/call-center/operadores/[id]/resumo/page.tsx)
- **Hooks**: [`src/hooks/use-call-center-agent-summary.ts`](../src/hooks/use-call-center-agent-summary.ts) — 10 hooks SWR (inclui `useAgentLiveStatus`, §10).
- **API client**: [`src/lib/api/call-center.ts`](../src/lib/api/call-center.ts) — métodos `getAgentSummary*`.
- **Tipos**: [`src/types/call-center.ts`](../src/types/call-center.ts) — `AgentSummaryOverview`, `AgentCallsByType`, `AgentDailyEvent`, `AgentHistoricDay/Week`, `AgentLock*`.

### Hooks SWR

Todos os hooks de overview são chamados por componentes filhos diferentes
(`KpiCalls`, `KpiTimes`, `KpiJourney`, `KpiIndices`, `AgentStatusHeader`,
`CallsByDirection`, `PausesPie`, `CallsByTypeTable`) — SWR **dedup'a a
chave** então isso resulta em **1 fetch** por mount, não 8.

`useAgentSummaryOverview` e `useAgentSummaryLocksToday` têm
`refreshInterval: 30_000`; `useAgentLiveStatus` tem `refreshInterval: 8_000`
(barato — só lê Redis); outros são sob demanda.

### Modo apresentação

- **Factory**: [`src/lib/presentation/factories/call-center-agent-summary.ts`](../src/lib/presentation/factories/call-center-agent-summary.ts)
- **Handler**: [`src/lib/presentation/handlers/agent-summary.ts`](../src/lib/presentation/handlers/agent-summary.ts) (registrado em `handlers/index.ts`)

Determinismo via FNV-1a do `agentId + dateStart` — mesmo agente no mesmo dia
gera mesmos números. Reaproveita `callCenterAgentsFactory()` para nome/ramal
coerentes com a tabela de operadores. Fórmulas das derivadas (TMO, % Produtivo,
Free) **espelham** as do backend — sem isso o demo mostraria números
incoerentes (% > 100%, TMO > TMA).

---

## 6. Padrão visual dos gráficos

**4 constantes canônicas** no topo da view, copiadas de
[`components/dashboard/TemporalCallChart.tsx`](../src/components/dashboard/TemporalCallChart.tsx):

```ts
CHART_TOOLTIP_PROPS  // popover HSL + border + shadow discreta + cursor dashed
CHART_AXIS_TICK      // fontSize 11, fill muted-foreground via HSL
CHART_LEGEND_STYLE   // fontSize 12, paddingTop 12, muted-foreground
CHART_GRID           // strokeDasharray "1 4", só horizontais, opacity 0.5
```

**Paleta** (de `@/lib/chart-colors`): `CHART_COLORS.inbound` (azul),
`success/answered` (verde), `total` (lavender), `lost` (rosa empoeirado),
`muted` (cinza). **Não usar** `transfer` (pink) ou `outbound`/`busy` (gold)
nesta view — destoam do padrão sóbrio frio.

**Margem** uniforme em todos os gráficos: `{ top: 10, right: 8, left: 0, bottom: 0 }`.

**Legenda** uniforme: `iconType="circle"`, `iconSize={8}`.

Se um 2º consumidor (fora desta view) precisar dessas constantes, extrair
para `@/lib/chart-styles.ts` e re-exportar — não dedupar antes do segundo
caso real (ver [[reference-chart-styles-canonical]] na memória).

---

## 7. Bloqueios (Unlocks) — semântica

A feature distingue duas situações:

| `kind` | Origem | Status |
|---|---|---|
| `RESOLVED` | linha em `unlocks` (supervisor desbloqueou) | `unlocked_at` + `reason` preenchidos |
| `IN_PROGRESS` | event ABERTO + duração > `limit+tolerance`, sem unlock | `unlocked_at` / `reason` null |

Lógica de "em curso" no controller usa **aproximação** da regra de
`Event::getEventStatus`: apenas valida `(NOW - start) > (limit + tolerance) * 60`
sem checar `validated`. Aceitável porque o painel é informativo, não decisório.

**Cuidado de deploy**: `unlocks.event_id` deveria ser preenchido sempre que
supervisor desbloqueia — se ficar NULL, o dedup `whereNotIn('id', $unlockedEventIds)`
falha e o evento aparece **duas vezes** (uma resolvido, uma em curso).
Solução defensiva existente, não implementada: cruzar por `pause_start + agent_id`
também. Anotar como follow-up se aparecer em prod.

---

## 8. Pegadinhas conhecidas

- **`hour` no hourly-***: backend devolve timestamp `YYYY-MM-DD HH:00:00`, não número 8-17. `indexHourly` extrai `HH` via regex; demo factory emite o mesmo formato.
- **`shift_adherence_pct: null`**: turno não cadastrado. Card deve mostrar "—", não "0%".
- **TMA: `AVG(duration)` (CdrRecent) ≠ TMA: `billsec/answered` (view)**: o frontend calcula sua versão própria; o `tma` cru do backend não é usado diretamente nos KPIs.
- **`free_sec` ≥ 0**: nunca negativo. Backend usa `max(0, login - GREATEST(...))`.
- **`/historic/months/{months}` removido** em favor de `/historic/weeks/{days}` parametrizado. Histórico unificado em 2 granularidades só: dia (7d) e semana (30/60/90).
- **`react-apexcharts` proibido nesta view**: stack v2 é recharts. Manter coerência com dashboard home.
- **Modal "Ver todos" fechava ao trocar de pill (fix 2026-06-12, no `Dialog`)**: com **poucos eventos** o modal não enche os 60vh, fica centralizado e **re-centraliza** ao filtrar; entre `mousedown` (na pill) e `mouseup` o conteúdo encolhe e o cursor cai no backdrop → o `click` (despachado no ancestral comum) resolvia no backdrop e fechava. Corrigido no **`components/Dialog.tsx`**: backdrop só fecha se o pointer-down também foi nele (`pointerDownTargetRef`). Não é específico desta view — ver CLAUDE.md "Componentes Radix em modais" §4 e [[ezcall-dialog-popover-interaction]].

---

## 9. Como rodar smoke tests

```bash
# Restart backend (bind mount + opcache exige restart, ver ../ez-call-api/CLAUDE.md):
docker restart ez-call-api

# Invalidar cache de agente (precaução):
docker exec ez-call-redis redis-cli -a "$REDIS_PASS" --scan --pattern 'Agent:*' \
  | xargs -r docker exec ez-call-redis redis-cli -a "$REDIS_PASS" DEL

# Smoke overview:
curl -s "http://localhost:88/ezcall/api/callcenter/agent/summary/{ID}/overview" \
  -H "Authorization: Bearer $TOKEN" \
  | jq '{tmo_sec, occupation_logged_pct, occupation_productive_pct, free_sec, shift_adherence_pct, by_type: .calls.by_type}'

# Smoke histórico (cada bucket):
for d in 7 30 60 90; do
  curl -s "http://localhost:88/ezcall/api/callcenter/agent/summary/{ID}/historic/weeks/$d" \
    -H "Authorization: Bearer $TOKEN" | jq "{$d: {total: (.data | length), days}}"
done

# Smoke bloqueios:
curl -s "http://localhost:88/ezcall/api/callcenter/agent/summary/{ID}/locks/today" \
  -H "Authorization: Bearer $TOKEN" | jq '{total, in_progress, resolved}'
```

UI: `http://localhost:88/call-center/operadores`, dropdown "Resumo" em
qualquer operador. Em modo apresentação (toggle no banner), os dados são
gerados em runtime sem hit no backend.

---

## 10. Status ao vivo + controle inline (2026-06-11)

Permite ao supervisor, no próprio cabeçalho do Resumo, **ver o estado ao vivo**
do agente e **agir** sobre ele — sem slideOver, inline na caixa "Status atual"
(design "Opção A"). Spec/plano:
[`docs/superpowers/specs/2026-06-11-agent-summary-live-status-control-design.md`](../../docs/superpowers/specs/2026-06-11-agent-summary-live-status-control-design.md)
· [`docs/superpowers/plans/2026-06-11-agent-summary-live-status-control.md`](../../docs/superpowers/plans/2026-06-11-agent-summary-live-status-control.md).

### 10.1 — Fonte do status: `/live-status` (só Redis, zero AMI)

`GET /callcenter/agent/summary/{id}/live-status` (`AgentSummaryController::liveStatus`)
lê **três chaves duráveis do Redis** e deriva o estado — **não toca a AMI** nem
o `overview` pesado, então pode ser pollado rápido:

| Insumo | Chave Redis (prefixo `app:`) |
|---|---|
| Login aberto | `Event:Agent:login:<ext>` |
| Pausa aberta | `Event:Agent:pause:<ext>` |
| Device SIP | `Device:State:<ext>` (escrita pelo `ez-server:start` no AMI `DeviceStateChange`, TTL=-1) |

LATE/LOCKED reusa **`Event::getEventStatus($event, $pause)`** (a fórmula canônica
espelhada pelo `server-ws`/`agent-events`; converte `limit`/`tolerance` de
minutos→segundos corretamente). **Por que Redis e não WebSocket:** os WS
(`server-ws` firehose sem sala por-agente; `agent-ws` auth agente-de-si + payload
sem device/lock; `agent-events` só agenda, não grava status durável) foram
descartados — as chaves acima já são a fonte-de-verdade de "estado agora" (o
dialer já as consome no `isAvailable`). Ver memória `project-agent-summary-live-status-control`.

> **GOTCHA:** `Event::getEventStatus` **muta `$event->status` in-place** (LATE/LOCKED).
> O objeto do cache é local à requisição — não re-ler `->status` depois (comentado no controller).

**Contrato:**

```json
{
  "agent_id": 2, "extension": "6666", "logged": true,
  "status": "BLOQUEADO",
  "pause": { "name": "Almoço", "is_productive": false, "status": "LOCKED",
             "start": "2026-06-11 06:00:00", "delay": 320, "limit": 3600, "tolerance": 600 },
  "device_state": "NOT_INUSE"
}
```

`pause` é `null` fora de pausa. `delay`/`limit`/`tolerance` em **segundos**.
Tipo TS: `AgentLiveStatusResponse` / `AgentLiveState` em
[`src/types/call-center.ts`](../src/types/call-center.ts).

### 10.2 — Cascata de estado (precedência)

1. Sem login → `DESLOGADO`.
2. Pausa aberta: `LOCKED` → `BLOQUEADO`; senão → `EM_PAUSA` (carrega `pause.status` ABERTO/LATE).
3. Login, sem pausa, device ∈ {`INUSE`,`BUSY`,`RINGING`} → `EM_LIGACAO`.
4. Login, sem pausa, device `UNAVAILABLE` → `INDISPONIVEL`.
5. Senão → `DISPONIVEL`.

### 10.3 — UI: caixa enriquecida + escalonamento de cor

`AgentStatusHeader` consome `useAgentLiveStatus` (a ficha — nome/ramal/turno +
skeleton — continua vindo do `overview`). Mapas `STATUS_LABEL`/`STATUS_DOT`/`STATUS_TEXT`
keyados por `AgentLiveState` (6 estados); helper `statusBoxClass()` escala a caixa:
**vermelha** em `BLOQUEADO`, **âmbar** em `EM_PAUSA` com `pause.status === "LATE"`,
neutra nos demais. Detalhe da pausa: `"{nome} ({produtiva|improdutiva})"` +
(se `delay>0`) `" • excedido {sec2time(delay)}"`.

> **Decisão:** NÃO há indicador "● ao vivo" — um 2º ponto colorido competia com o
> ponto de status e parecia presença (online/offline). O dado se atualiza pelo
> polling; o badge não precisa de selo. (Removido logo após a 1ª versão.)

### 10.4 — Controles inline (3 ações)

Reusam endpoints existentes (`/callcenter/events/*`, área `callcenter`) via
`monitoringApi` + `UnlockModal` (motivo ≥20 chars) + `Confirm`. Chaveados por
`agent_id` = o `id` da rota. Após a ação → `globalMutate(liveKey)` imediato
(sem patch otimista; `liveKey = /callcenter/agent/summary/${id}/live-status`).

| Estado | Desbloquear (`unlock`) | Tirar de pausa (`unpause`) | Forçar logout (`logout`) |
|---|---|---|---|
| `BLOQUEADO` (LOCKED) | ✅ primário | ✅ | — |
| `EM_PAUSA` (ABERTO/LATE) | — | ✅ | — |
| `EM_LIGACAO` | — | — | — (em chamada) |
| `DISPONIVEL` / `INDISPONIVEL` (logado) | — | — | ✅ |
| `DESLOGADO` | — | — | — |

`canLogout = logged && !emPausa && !emLigacao`. No `BLOQUEADO` aparecem **ambos**
Desbloquear (perdoa o atraso, mantém a pausa) e Tirar de pausa (encerra a pausa) —
incremento intencional sobre o `AgentProfileSheet` do monitoramento.

### 10.5 — Fora de escopo (v2/nunca)

**DND** (único que puxaria AMI por requisição), **hangup** (precisa do canal SIP
vivo = território de push, não polling), **escuta/sussurro (ChanSpy)**, e
**"ocioso há N min"** (idle-duration não está em chave durável).

### 10.6 — Como verificar (sem agente real)

Injetar estado no Redis (chaves com prefixo `app:`) e bater no endpoint /
recarregar a UI; **limpar depois** (são fakes que o monitoramento/dialer leem):

```bash
P="$REDIS_PASS"
# Bloqueado (vermelho): login + pausa improdutiva estourada (pause_id real de pauses, ex. 4 "Almoço")
docker exec ez-call-redis redis-cli -a "$P" SET 'app:Event:Agent:login:6666' '{"agent_id":2,"extension":"6666","alias":"LOGIN","status":"ABERTO","start":"2026-06-11 06:00:00","validated":false}'
docker exec ez-call-redis redis-cli -a "$P" SET 'app:Event:Agent:pause:6666' '{"id":999999,"agent_id":2,"extension":"6666","pause_id":4,"project_id":1,"type":"IMPRODUTIVO","alias":"PAUSA","name":"Almoço","status":"ABERTO","start":"2026-06-11 06:00:00","validated":false}'
# Em Pausa + atraso (âmbar): troque "type":"PRODUTIVO" (produtiva estoura p/ LATE, nunca LOCKED)
# Em chamada / Disponível: remova a pausa e SET 'app:Device:State:6666' '"INUSE"' | '"NOT_INUSE"'
# cleanup:
docker exec ez-call-redis redis-cli -a "$P" DEL 'app:Event:Agent:login:6666' 'app:Event:Agent:pause:6666'
docker exec ez-call-redis redis-cli -a "$P" SET 'app:Device:State:6666' '"UNAVAILABLE"'
```

Endpoint autenticado (browser logado): `fetch('/ezcall/api/callcenter/agent/summary/2/live-status', {headers:{Authorization:'Bearer '+localStorage.getItem('ezcall_token')}})`.
