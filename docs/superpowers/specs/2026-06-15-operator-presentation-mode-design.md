# Modo Apresentação no Painel do Operador (versão estática / Cenário 1)

> **Data:** 2026-06-15
> **Status:** Design aprovado — pronto para plano de implementação
> **Base:** implementa a **Fase 2** antecipada em
> [`2026-06-12-presentation-mode-standalone-container-design.md`](2026-06-12-presentation-mode-standalone-container-design.md) §6,
> porém no **Cenário 1 (toggle runtime, admin-only)** e em forma **estática**
> (sem o `createMockAgentSocket`/call bus das Fases 2-viva/3, que ficam como
> evolução futura). A Fase 1 (container standalone / `isDemoBuild()`) **não foi
> implementada** e **não** é pré-requisito desta entrega.

## 1. Contexto e problema

O EzCall tem um modo apresentação maduro (`src/lib/presentation/`): o gate
`isPresentationActive()` (localStorage `ezcall_presentation_mode`), interceptação
no seam de dados (`swrFetcher` em `lib/swr.ts` + `withPresentation()` em
`lib/api/base.ts`), roteamento para handlers dedicados (14 handlers) ou CRUD
genérico sobre IndexedDB, fixtures canônicas determinísticas
(`factories/_canonical.ts`: 40 pessoas, 8 departamentos, 12 projetos), query
engine, banner global e reset. Ele cobre **toda a área admin/supervisor**.

O **painel do operador** (`/operator/dashboard`, rotas `/painel-agentes/*` +
`use-agent-socket.ts`) está **0% coberto**. Hoje, com o modo ligado e navegando
para o operador, acontece o seguinte:

- O `swrFetcher` **já** intercepta as rotas `/painel-agentes/*` e chama
  `presentationClient.get()` — mas como **não há handler nem dataset** para esses
  paths, o client devolve `{error}` (404) e o fetcher cai em `undefined`
  (`swr.ts:15-24`). Resultado: **o painel inteiro fica vazio**, não com dados
  reais. (Fail-closed: nada vaza para o backend.)
- O **seam de auth do agente NÃO passa pelo gate**: `agentAuthApi.login`/`check`
  usam `ApiService.request()` direto (`agent-auth.ts:8-22`), que — diferente do
  `swrFetcher` — não checa `isPresentationActive()`. Então o operador nem entra:
  sem token válido do backend, `AgentRequireAuth` redireciona para
  `/operator/login`.
- O **WebSocket** (`use-agent-socket.ts`) é o único canal que escapa do seam de
  dados (não passa por fetch/SWR); conecta no `ez-call-agent-ws` real via cookie
  `EZCALL`.

**Objetivo:** com o modo apresentação ligado, o apresentador loga no painel do
operador com qualquer credencial e vê **todas** as seções populadas com dados
sintéticos coerentes, sem backend, sem WebSocket e sem dados reais de clientes.

## 2. Decisões tomadas no brainstorming

| Decisão | Escolha |
|---|---|
| **Fidelidade** | **Estática (HTTP-only).** Telas populadas; estado "vivo" sintético fixo; **sem** simulação de WebSocket. |
| **Entrada / auth** | **Login mock** — `/operator/login` aceita qualquer credencial e entra como operador demo. |
| **Mutações** | **Bloquear tudo com toast** ("Indisponível no modo apresentação"). Leitura funciona (navegar, abrir modais, ver o form de tabulação preenchido). |
| **Escopo de dados** | **Completo** — núcleo do dashboard + chamadas (rail) + discador/tabulação + perfil/lista telefônica. |
| **Toggle no operador** | **Não.** Mantém admin-only (liga no sidebar admin; persiste via localStorage global; o banner global já aparece no operador). |
| **Coerência** | Reusar `factories/_canonical.ts` e as **4 campanhas** que `handlers/dialer.ts` já inventa. |

### Não-objetivos

- **Não** simular o WebSocket do agente (sem `createMockAgentSocket`, sem call
  bus). Chamada do discador tocando ao vivo, pausa correndo em tempo real e
  device-state dinâmico ficam para uma evolução futura (Fase 3 do spec base).
- **Não** persistir mutações (pausar/tabular/discar não alteram estado).
- **Não** adicionar toggle/UI nova no painel do operador.
- **Não** tocar no container standalone / `isDemoBuild()` (Fase 1, fora de escopo).
- **Não** alterar componentes/views do operador além do necessário para o
  early-return do socket e os guards de mutação — o valor é demonstrar a UI real.

## 3. Arquitetura: 4 peças de mudança

O operador herda a infra existente (gate, banner, IndexedDB, reset). As mudanças
são quatro, espelhando o padrão do `handlers/dialer.ts` e do `handlers/auth.ts`
sketch da Fase 1.

```
(1) AUTH MOCK        agent-auth.ts ── withPresentation ──┐
(2) HTTP MOCK        handlers/operator.ts (GET+POST)     ├─► presentationClient
(3) WS OPT-OUT       use-agent-socket.ts (early-return)  │   (handleSpecialGet/Post)
(4) MUTATION GUARDS  operator.ts + tabulation-modal.tsx ─┘   └─► factories/operator-*.ts
```

### 3.1 Auth do operador demo — `src/lib/api/agent-auth.ts`

Envolver os métodos com roteamento de apresentação (espelha o seam de auth admin
planejado na Fase 1 §5.2):

- **`check()`** → `withPresentation(() => this.get(...), "/painel-agentes/check/", "get")`.
  O `handleOperatorGet` devolve o operador demo; o desembrulho de envelope
  existente (`result.data?.data ?? result.data`) continua válido (mock devolve o
  mesmo shape).
- **`login(creds)`** → `withPresentation(() => this.post(...), "/painel-agentes/login/", "post", creds)`.
  O `handleOperatorPost` devolve `{ token: "demo-agent-token", data: AgentUser }`
  para **qualquer** credencial (inclusive vazia). O `setEzcallAgentToken` existente
  (`agent-auth.ts:18-20`) grava o token sintético. O fluxo do
  `AgentAuthProvider` (`login()` → `check()` → `setUser`) fecha sozinho, **sem
  tocar no provider nem no `AgentRequireAuth`**.
- **`getProfile()`** → `withPresentation(..., "get")` (leitura mock; reusa o
  operador demo).
- **`updateProfile(data)`** → guard `blockMutationInDemo("Salvar perfil")` no topo.
- **`logout()`** → em demo: `clearEzcallAgentToken()` + retorno no-op `{}` (não
  bate no backend). O `AgentAuthProvider.logout` já faz `window.location.href =
  "/operator/login"` → reaparece a tela de login mock.
- **`removeDND()`** → guard `blockMutationInDemo("Remover DND")`.

> **Por que login/getProfile precisam de roteamento explícito e os GETs de dados
> não:** os hooks de dados (`useLastCalls`, `useMyCallsToday`, etc.) usam o
> `swrFetcher`, que já intercepta. Já `agent-auth.ts` usa `ApiService.request()`
> direto, que não passa pelo gate. Daí o `withPresentation` explícito aqui.

### 3.2 Estado "vivo" sem WebSocket — `src/hooks/use-agent-socket.ts`

Early-return logo após `const { user, logout } = useAgentAuth();`, quando
`isPresentationActive()`:

```ts
if (isPresentationActive()) {
  return {
    connectionStatus: "connected",   // ws-status-indicator some quando "connected"
    deviceState: "NOT_INUSE",
    eventStatus: false,
    pageLocked: false,
    eventLocked: false,
    eventLate: false,
    dndAlert: false,
    dismissDndAlert: () => {},
    dialerRingingCall: null,
    dialerAnsweredCall: null,
    clearDialerAnsweredCall: () => {},
  };
}
```

**Nenhuma conexão WS é aberta** (o `useReconnectingWebSocket` na linha ~223 não é
alcançado). O `ws-status-indicator.tsx` não renderiza nada quando
`connectionStatus === "connected"`. O objeto devolvido **deve bater exatamente**
com o tipo de retorno atual do hook (12 campos) — ver inventário em §4.

> ⚠️ **Regra dos Hooks:** o early-return tem que vir **antes** de qualquer
> `useState`/`useEffect`/`useRef`/`useReconnectingWebSocket` do hook, senão a
> contagem de hooks muda entre renders. Como `isPresentationActive()` é estável
> durante a sessão do operador (o toggle vive na área admin), não há violação na
> prática. Se houver hooks antes do ponto de inserção atual, mover o branch para
> o topo absoluto do corpo do hook.

### 3.3 Handler HTTP — `src/lib/presentation/handlers/operator.ts` (novo)

`handleOperatorGet<T>(path)` e `handleOperatorPost<T>(path, body)` casam
`path.startsWith("/painel-agentes")` e cobrem (namespace exclusivo — sem colisão
com `/dialer/*`, que é prefixo diferente):

**GET:**
- `/painel-agentes/check/` → operador demo (`AgentUser`).
- `/painel-agentes/profile/` → operador demo.
- `/painel-agentes/last-calls/` → `OperatorLastCallsRaw` (Record `[ts][tipo]`).
- `/painel-agentes/last-events/` → `OperatorLastEvent[]`.
- `/painel-agentes/pause-list/{projectId}/` → `PauseOption[]` (reusa
  `factories/call-center-pauses` se o shape casar; senão pool próprio).
- `/painel-agentes/phone-list` (sem barra) → `PhoneContact[]` (reusa
  `factories/phone-list` / `_canonical`).
- `/painel-agentes/calls/today` → `{ data: OperatorTodayCall[], pagination }`
  (respeita `?origin=all|dialer|manual&page&limit`).
- `/painel-agentes/dialer/my-calls` → `{ data: DialerAgentCall[], pagination, pending_count }`.
- `/painel-agentes/dialer/my-scheduled` → `{ data: DialerAgentScheduledCall[], pagination }`.
- `/painel-agentes/dialer/pending-tabulations` → `{ data: PendingTabulation[], count }`.
- `/painel-agentes/dialer/attempts/{id}/tabulation` → `TabulationFormResponse`.
- `/painel-agentes/dialer/callbacks/{id}/tabulation` → `CallbackTabulationFormResponse`.
- `/painel-agentes/dialer/attempts/{id}/history` → `TabulationHistoryResponse`.
- `/painel-agentes/dialer/callbacks/{id}/history` → `TabulationHistoryResponse`.

**POST:**
- `/painel-agentes/login/` → `{ token: "demo-agent-token", data: AgentUser }`
  (qualquer credencial).

**Registro** (`handlers/index.ts`):
- `handleOperatorGet` no `handleSpecialGet` — pode ser **primeiro** (namespace
  `/painel-agentes` é exclusivo; ordem não conflita com os demais).
- `handleOperatorPost` no `handleSpecialPost` (que hoje retorna `null` —
  `index.ts:71-76`). Não é preciso `handleSpecialPut`/`Delete` (updateProfile e
  logout são tratados inline em `agent-auth.ts`, §3.1).

### 3.4 Bloqueio de mutações

`blockMutationInDemo` hoje é **privado** em `monitoring.ts:35`. **Promover** para
util compartilhado em `src/lib/presentation/` (ex.: `mutations.ts`, junto do
gate) e fazer `monitoring.ts` importar de lá — refator focado, sem mudar
comportamento. Depois aplicar o guard em:

- **`src/lib/api/operator.ts`** — todos os métodos de mutação:
  `startPause`, `stopPause`, `unlock`, `unlockRequest`, `removeDND`, `makeCall`,
  `hangupCall` → `if (isPresentationActive()) return blockMutationInDemo("<label PT>")`.
- **`src/lib/api/agent-auth.ts`** — `updateProfile`, `removeDND` (§3.1).
- **`src/modules/operator/tabulation-modal.tsx`** — o `postTabulation` inline
  (`tabulation-modal.tsx:59-72`) ganha o guard no topo → o form abre e exibe os
  campos (GET mockado), mas **Salvar** mostra o toast.

## 4. Inventário de tipos (fonte para as factories)

Tipos exatos consumidos (arquivo de origem entre parênteses). As factories devem
reproduzir cada campo.

**`AgentUser`** (`types/auth.ts:118-133`): `id`, `name`, `extension`,
`project:{id,name}`, `project_id?`, `shift?:"INTEGRAL"|"MANHA"|"TARDE"`,
`logintime?`, `device_state?`, `breaks?:AgentBreaks`, `event_status?`.
`AgentBreaks` = `{entry_time, break1_time, lunch_time, break2_time, exit_time}`
(strings `"HH:MM:SS"`).

**`OperatorLastCallsRaw`** (`types/operator.ts:35-82`):
`Record<string /*ts segundos*/, Partial<Record<OperatorCallType, OperatorCallStatsBucket>>>`.
`OperatorCallStatsBucket` = `{total_calls, total_answered_calls,
total_no_answered_calls, sum_billsec, sum_duration}`.
`OperatorCallType` = `"INCOMING"|"OUTGOING"|"ANSWEREDINQUEUE"|"ABANDONEDINQUEUE"|"INTERNALIN"|"INTERNALOUT"`.
O hook `useLastCalls` achata via `aggregateLastCalls`/`buildSummary`/
`buildCallSecondsByHour` — a factory só precisa devolver o Record cru coerente.

**`OperatorLastEvent`** (`types/operator.ts:84-104`): `id, extension, agent_id,
alias:"LOGIN"|"PAUSA", type:"PRODUTIVO"|"IMPRODUTIVO", pause_id, start,
end:string|null, duration:number|null, status:"ABERTO"|"FECHADO", validated?,
parent_id:number|null, project_id`.

**`PauseOption`** (`hooks/use-operator.ts:20-25`): `{id, name, description?, isProductive?}`.

**`PhoneContact`** (`hooks/use-operator.ts:27-31`): `{name, extension, phone}`.

**`OperatorTodayCall`** (`types/dialer.ts:885-900`): `id:string /*uniqueid*/,
type, direction:"in"|"out", calldate, peer_number:string|null, duration, billsec,
disposition:string|null, from_dialer:boolean, campaign_name:string|null,
lead_name:string|null, attempt_id:number|null, needs_tabulation:boolean,
recording_file_id:string|null`. Resposta paginada `{data, pagination}`.

**`DialerAgentCall`** (`types/dialer.ts:633-646`): `attempt_id, campaign_id,
campaign_name, lead_id, lead_name, external_reference, phone, status:"ANSWERED"|"FINISHED",
answered_at, talk_seconds, needs_tabulation, disposition_name`. Resposta
`{data, pagination, pending_count}`.

**`DialerAgentScheduledCall`** (`types/dialer.ts:653-669`): `callback_id,
campaign_id, campaign_name, lead_id, lead_name, external_reference, phone_id,
phone, scheduled_at, status, disposition_id, disposition_name, overdue:boolean`.
Resposta `{data, pagination}`.

**`PendingTabulation`** (`types/dialer.ts:677-685`): `attempt_id, lead_id,
campaign_id, campaign_name, phone, status, answered_at`. Resposta `{data, count}`.

**`TabulationFormResponse`** (`types/dialer.ts:758-806`): `{success, attempt:{id,
phone, status, answered_at, tabulated?}, campaign:{id,name}, lead:{id, name,
document?, email?, external_reference?}, fields:TabulationField[],
dispositions:TabulationDisposition[]}`. `CallbackTabulationFormResponse` = idem
com `callback:{id, lead_id, campaign_id, phone_id, phone, status, scheduled_at,
tabulated?}` no lugar de `attempt`.
`TabulationField` = `{id, label, type:"TEXT"|"TEXTAREA"|"NUMBER"|"DATE"|"DATETIME"|"BOOLEAN"|"EMAIL"|"DOCUMENT"|"SELECT",
source:"IMPORTED"|"CUSTOM", visible, editable, required, options:string[]|null,
value:string|null}`.
`TabulationDisposition` = `{id, name, is_success, is_final, requires_callback,
blocks_lead, blocks_phone, skip_required_fields?}`.

**`TabulationHistoryResponse`** (`types/dialer.ts:909-932`): `{success, lead_id,
total, items:TabulationHistoryItem[]}`. `TabulationHistoryItem` = `{id,
disposition:{id, name, is_success, is_final, requires_callback, blocks_lead,
blocks_phone}, agent:{name}, notes:string|null, source:"attempt"|"callback",
created_at}`.

**Retorno de `useAgentSocket()`** (`use-agent-socket.ts:455-467`) — 12 campos a
espelhar no early-return: `connectionStatus` (`"connected"|"connecting"|"disconnected"`),
`deviceState`, `eventStatus` (`AgentSocketEventStatus|false`), `pageLocked`,
`eventLocked`, `eventLate`, `dndAlert`, `dismissDndAlert`, `dialerRingingCall`,
`dialerAnsweredCall`, `clearDialerAnsweredCall`.

**Envelope de paginação** (`types/common.ts:22-29`): `PaginationState =
{page, limit, total, totalPages, hasNext, hasPrev}`.

## 5. Coerência e determinismo dos dados sintéticos

- **Operador demo** = `CANONICAL_PEOPLE[0]` (Ana Silva, ramal `1001`), projeto
  fixo de `CANONICAL_PROJECTS`, jornada `breaks` plausível
  (`entry_time:"08:00:00"`, `break1_time:"10:00:00"`, `lunch_time:"12:00:00"`,
  `break2_time:"15:00:00"`, `exit_time:"18:00:00"`), `shift:"INTEGRAL"`.
- **Campanhas**: callbacks (`my-scheduled`), chamadas do discador (`my-calls`),
  pendências (`pending-tabulations`), forms e histories referenciam os **mesmos
  ids/nomes** das 4 campanhas de `handlers/dialer.ts`
  (`1`=Cobrança — Cartão de Crédito, `2`=Pesquisa de Satisfação (URA),
  `3`=Renovação — Seguro Auto, `4`=Black Friday — Ofertas). Assim o que o
  operador vê "fecha" com o que o admin vê na demo.
- **Nomes/telefones de leads** vêm de `factories/common.ts` (`makeName`,
  `makePhoneBR`) e/ou `_canonical.ts` — nada inventado fora desse vocabulário.
- **Determinismo**: snapshot `BASE_NOW` capturado no import do módulo + `makeRng`
  seedado (por índice/id), exatamente como `handlers/dialer.ts`. Contagens e
  listas **não tremem** entre os polls SWR (20-30s).
- **`calls/today` × `pending-tabulations` × `my-scheduled` devem ser
  consistentes**: as chamadas do discador marcadas `needs_tabulation:true` em
  `calls/today` correspondem a entradas de `pending-tabulations`; os callbacks de
  `my-scheduled` têm `disposition_name` coerente com o histórico retornado por
  `/callbacks/{id}/history`.

## 6. Tratamento de erros / fail-closed

- Path `/painel-agentes/*` não coberto → `presentationClient` devolve 404 e o
  `swrFetcher` cai em `undefined` → empty-state controlado (nunca vaza para o
  backend). A cobertura de §3.3 é o que evita telas vazias.
- O redirect-em-401 não é acionado (auth mockada); `/operator/login` é rota
  pública na regex `isPublicRoute` → sem loop.
- `isPresentationActive()` é estável durante a sessão do operador → early-return
  do socket não viola a Regra dos Hooks.

## 7. Verificação (gate obrigatório)

1. **TypeScript:** `npx tsc --noEmit` sem erro (gate do projeto).
2. **Playwright via `localhost:88`** (cookie `EZCALL` exige porta 88, não 3000):
   - logar como admin → ligar o modo apresentação no sidebar → navegar para
     `/operator/login`;
   - logar com credencial **arbitrária** → entra no `/operator/dashboard`;
   - conferir populado: Resumo do dia (KPIs + gráfico), Jornada de trabalho,
     Últimos eventos, lista de pausas, rail "Chamadas de hoje" + "Ver todas"
     (filtro Discador/Manuais), "Agendadas", "A tabular", modal de tabulação
     (campos + histórico), Lista telefônica, modal de perfil;
   - **aba Network: zero requisições a `/ezcall/api` e zero conexão WS** vindas do
     painel do operador;
   - clicar Pausar / Discar / Desligar / Salvar tabulação / Salvar perfil /
     Remover DND → **toast** "Indisponível no modo apresentação", sem efeito.
3. **Não-regressão do Cenário 1 (modo desligado):** o painel do operador funciona
   exatamente como hoje (auth real, WS real, mutações reais). O early-return e os
   guards só agem sob `isPresentationActive()`.

## 8. Arquivos (resumo)

| Arquivo | Ação |
|---|---|
| `src/lib/presentation/mutations.ts` | **novo** — `blockMutationInDemo` promovido (util compartilhado) |
| `src/lib/api/monitoring.ts` | importar `blockMutationInDemo` do novo util (remover cópia local) |
| `src/lib/api/agent-auth.ts` | `withPresentation` em `check`/`login`/`getProfile`; guards em `updateProfile`/`removeDND`; `logout` no-op em demo |
| `src/lib/presentation/handlers/operator.ts` | **novo** — `handleOperatorGet` + `handleOperatorPost` (todos os `/painel-agentes/*`) |
| `src/lib/presentation/handlers/index.ts` | registrar `handleOperatorGet` no `handleSpecialGet`; `handleOperatorPost` no `handleSpecialPost` |
| `src/lib/presentation/factories/operator.ts` | **novo** — `buildDemoAgentUser()` + builders dos dados do operador (ou dividir em `operator-*.ts`) |
| `src/lib/presentation/factories/index.ts` | registrar factory(ies) + versão, se forem expostas como dataset (senão builders internos do handler) |
| `src/lib/api/operator.ts` | guards `blockMutationInDemo` nos 7 métodos de mutação |
| `src/modules/operator/tabulation-modal.tsx` | guard `blockMutationInDemo` no `postTabulation` |
| `src/hooks/use-agent-socket.ts` | early-return com estado sintético fixo sob `isPresentationActive()` |

## 9. Evolução futura (fora de escopo)

- **WS vivo / chamada ao vivo** (Fase 2-viva + Fase 3 do spec base): trocar o
  early-return do socket por `createMockAgentSocket` plugado num `call-bus.ts`
  in-memory, coerente com `monitoring-ws/mock-panel.ts` + `mock-queues.ts`; painel
  do apresentador com botões de roteiro; religar mutações ao bus em vez do toast.
- **Container standalone** (Fase 1 do spec base): `NEXT_PUBLIC_DEMO_MODE` +
  `isDemoBuild()` + auth mock do admin + Docker — independente desta entrega.
