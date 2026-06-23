# Eventos do Painel do Operador (WebSocket)

> Catálogo canônico dos eventos que o **painel do operador** (`/operator/dashboard`) consome em tempo real. Consumidor: [`src/hooks/use-agent-socket.ts`](../src/hooks/use-agent-socket.ts). Relay: container [`ez-call-agent-ws`](../../ez-call-agent-ws/CLAUDE.md). Leia antes de adicionar/alterar qualquer mensagem ao painel do agente.

> **Modo apresentação (demo):** quando `isPresentationActive()`, o `use-agent-socket.ts` faz **early-return com estado sintético fixo** (`connectionStatus:"connected"`, `deviceState:"NOT_INUSE"`, sem pausa/chamada) e **NÃO abre conexão WebSocket** — nenhum dos eventos abaixo é exercitado. O painel do operador em demo é estático (dados via handlers HTTP `/painel-agentes/*`); a simulação ao vivo do WS (`createMockAgentSocket` + call bus) é evolução futura. Ver `docs/superpowers/specs/2026-06-15-operator-presentation-mode-design.md`.

## Visão geral

O painel mantém **1 conexão WebSocket por agente** (não é broadcast — cada mensagem é dirigida ao ramal). Os eventos nascem em vários serviços, são publicados em canais **Redis pub/sub**, o `ez-call-agent-ws` (Node) identifica o ramal-alvo e repassa **só para o cliente daquele ramal** como uma mensagem WS.

```
┌─────────────────┐   publica    ┌──────────────────┐   WS dirigido   ┌──────────────────────┐
│ ez-call-api      │──────────────▶│                  │                │ Painel do operador    │
│ ez-call-server-ws│   (Redis      │  ez-call-agent-ws │────────────────▶│ use-agent-socket.ts   │
│ ez-call-agent-   │    pub/sub)   │  (1 conn/ramal)   │  {subject,      │ (switch por subject)  │
│   events         │              │                  │   content}      │                       │
│ ez-call-dialer   │              └──────────────────┘                 └──────────────────────┘
└─────────────────┘
```

### Conexão e autenticação

| Aspecto | Valor |
|---|---|
| URL | `${WS_AGENT_URL}/` → em dev `ws://localhost:88/ezcall/ws/ez-call-agent-ws/` (nginx proxia o container) |
| Auth | **Cookie `EZCALL`** (sessão Redis); o handshake valida `auth.role === 'AGENT'`. **Sem Bearer** — o WS é same-origin, o cookie viaja no upgrade |
| Acesso em dev | **Sempre via `localhost:88`** (cookie `SameSite=Lax` bloqueia cross-port no Chrome; `localhost:3000` entra em loop de reconnect) |
| Keepalive | O **servidor** faz `ws.ping()` a cada 15s; o browser responde PONG automático (sem disparar `onmessage`). Por isso o hook usa **`disableStaleTimer: true`** no `useReconnectingWebSocket` — senão derrubaria a conexão indevidamente |
| Reconnect | `useReconnectingWebSocket` (backoff + jitter + reconnect-on-online + toast de reconexão) |

### Envelope da mensagem

Toda mensagem é JSON no formato:

```jsonc
{ "subject": "<nome do evento>", "content": <payload> }   // content varia por subject (objeto, string ou true)
```

O hook faz `JSON.parse` + `switch (subject)`. Subject desconhecido é ignorado silenciosamente (`default: break`).

---

## Catálogo de subjects

Coluna **Origem** = serviço publicador → canal Redis → handler no `ez-call-agent-ws`. Coluna **Reação no painel** = o que o `use-agent-socket.ts` faz.

| Subject | Origem (serviço → canal Redis) | `content` | Reação no painel |
|---|---|---|---|
| `initialize` | `ez-call-agent-ws` (no connect — `ExtensionController.sendInitialData`) | `{ deviceState }` | Seta `deviceState` inicial. Se houver pausa aberta, segue um `event-status` logo depois |
| `event-status` | `ez-call-agent-events` → `event-status` (tick `event-update`) **e** `ez-call-api`/`agent-event` (`agent-pause`, `agent-pause-locked`) | `AgentEventStatus` (ver abaixo) | Atualiza `eventStatus`; deriva `pageLocked`/`eventLocked`/`eventLate` |
| `pause-start` | `ez-call-api` → `agent-event` (`agent-pause`) | `AgentEventStatus` | Igual a `event-status` (alias) |
| `pause-end` | `ez-call-api` → `agent-event` (`agent-unpause`) | `true` | Limpa `eventStatus` + toast "Pausa removida" + notificação nativa |
| `agent-login-unlocked` / `agent-pause-unlocked` | `ez-call-api` → `agent-event` (`agent-login-unlocked`/`agent-pause-unlocked`) | `true` | Limpa `eventStatus` + notificação "Desbloqueado pelo supervisor" |
| `agent-login-locked` / `agent-pause-locked` | `ez-call-api` → `agent-event` | `AgentEventStatus` | Atualiza `eventStatus` + notificação "Operador bloqueado". **Nota:** hoje o LOCKED chega na prática via `event-status` (status=`LOCKED`); estes casos no front são defensivos (`onAgentLoginLocked` no relay é NO-OP; `onAgentPauseLocked` emite `event-status`) |
| `agent-logout` | `ez-call-api` → `agent-event` (`agent-logout`) | `true` | `logout()` — encerra a sessão do painel (logout forçado pelo supervisor) |
| `device-state-change` | `ez-call-server-ws` → `device-state-change` | `"NOT_INUSE" \| "INUSE" \| "BUSY" \| "RINGING" \| "UNAVAILABLE" \| "ONHOLD" \| "INVALID"` (string) | Seta `deviceState`. Transição `RINGING → !RINGING` auto-dispensa o popup `notification-call` |
| `notification` | supervisor (`ez-call-api` `NotificationController`) → `agent-notification`; **e** `service-status` (`stats-update`) → broadcast | `{ type?: "success"\|"error"\|"warning"\|"info", body }` | Toast + notificação nativa "Mensagem do supervisor" |
| `notification-call` | `ez-call-server-ws` (AMI `DialBegin`) → `agent-notification` | `{ phoneNumber, body, uniqueid?, linkedid?, queueId?, queueName? }` | Popup persistente de chamada entrante (`toastCallNotification`) + notificação nativa. **Suprimido enquanto há toque do discador ativo** (ver `dialer-call`) |
| `dialer-call` | `ez-call-dialer` → `dialer-call` (passthrough) | `DialerCallContent` (ver abaixo) | Máquina de 3 fases por `attemptId`: `ringing`→card, `answered`→modal de tabulação, `cancelled`→fecha card |
| `dnd-call-hangup` | `ez-call-server-ws` → `dnd-call-hangup` | `{ cause, causeTxt }` (o front ignora o payload) | `dndAlert=true` → Confirm "Desativar DND?" + notificação "Chamada perdida" |
| `duplicate-login` | `ez-call-api` (login de outro ramal igual) | `{ message }` | Toast de erro + `logout()` (o ramal logou em outro lugar) |
| `reload` | `ez-call-*` (forçar refresh) | — | `window.location.reload()` |
| `error` | `ez-call-agent-ws` (falha de auth/init) | `{ message, redirect? }` | Toast de erro; se `redirect`, `window.location.href = redirect` após 5s (alvo = login do operador, ciente do `basePath`) |

> **`agent-forward`** é um canal Redis genérico (`onAgentForwardListener`) que repassa `{subject, extension, content}` cru ao ramal — usado por mensagens de encaminhamento (`NotificationController::sendAgentForwardMessage`). O subject final entregue depende do que foi publicado.

---

## Detalhes que importam

### `AgentEventStatus` (event-status / pause-start / *-locked)

Shape consumido (`readEventStatus`):

```ts
interface AgentSocketEventStatus {
  name: string;                                    // nome da pausa/evento
  status: "ABERTO" | "LATE" | "LOCKED" | "PRODUTIVO";
  eventTime: number;                               // segundos decorridos
  delay?: number;
  isLogin: boolean;                                // evento é o LOGIN
  isProductive?: boolean;                          // pausa produtiva (não trava a tela)
  pauseLimit?: number;                             // ⚠️ vem em content.eventLate
  totalLimit?: number;                             // ⚠️ vem em content.eventLimit (já inclui tolerance)
}
```

**⚠️ Mapeamento confuso do contrato (não renomear sem cuidado):**
- `wire.eventLate`  → `pauseLimit`  (segundos até virar **LATE**)
- `wire.eventLimit` → `totalLimit`  (segundos até virar **LOCKED**, já com tolerance)

Origem do nome em `ez-call-agent-events/src/controllers/EventController.js` e `ez-call-api/App/Model/EzCall/Event.php`.

**Flags derivadas no hook** (não vêm na wire — são calculadas do `eventStatus`):
- `pageLocked` = pausa improdutiva ABERTA/LATE (`!isLogin && !isProductive && status !== "LOCKED"`) → `PageLockModal` (CPF+senha do agente). Pausa produtiva **nunca** trava.
- `eventLocked` = `status === "LOCKED"` → `EventLockModal` (unlock-request ao supervisor).
- `eventLate` = `status === "LATE"` → muda o visual do `PageLockModal` para alerta.

### `dialer-call` — máquina de 3 fases (discador → painel)

Canal **exclusivo do discador**, distinto do `notification-call` genérico. Payload (`DialerCallContent`): `{ phase, extension, attemptId, leadId?, campaignId?, campaignName?, phoneNumber?, lead?, displayFields? }`.

| `phase` | Reação |
|---|---|
| `ringing` | Abre o `DialerIncomingCard` (canto sup. direito, fixo, não trava). Marca `dialerRingActiveRef` → **suprime** o `notification-call` genérico desta chamada (o marcador `DISC_<id>` seria inútil) |
| `answered` | Fecha o card e seta `dialerAnsweredCall` → abre automaticamente o `TabulationModal` (fonte `attempt`). `campaign_id`/`lead_id` chegam como `0` (sentinela): o modal navega por `attempt_id` |
| `cancelled` | Fecha o card; nenhum modal |

> A trava da tela durante a chamada do discador é **server-side** (DND no atendimento), não vem por este evento. Detalhe na memória `project_dialer_incoming_call_notification`.

> **Agendadas (callbacks):** a seção "Agendadas" do painel **não usa WebSocket** — é polling HTTP (`GET /painel-agentes/dialer/my-scheduled`, SWR 30s). A rediscagem do callback é manual (botões Discar/Desligar no `TabulationModal`, fonte `callback`). Ver memória `project_operator_scheduled_calls_agendadas`.

### `device-state-change` auto-dispensa o popup de chamada

Quando o softphone sai de `RINGING` (atendeu → `INUSE`, recusou/desligou → `NOT_INUSE`, caiu → `UNAVAILABLE`), o hook dispensa o toast `notification-call` ativo — a notificação visual deixou de ser útil.

---

## Como adicionar/alterar um subject

1. **Publicador** publica `{subject, content}` no canal Redis adequado (geralmente `agent-event` via `Controller::sendAgentEvent`, ou um canal dedicado).
2. **Relay** [`ez-call-agent-ws/src/index.js`](../../ez-call-agent-ws/src/index.js): garantir que o canal está em `subscriber.subscribe(...)` e que o handler chama `sendMessageToExtension(extension, subject, content)` para o ramal certo. Para subjects dentro de `agent-event`, adicionar `case` em `onAgentEventListener`.
3. **Consumidor** [`use-agent-socket.ts`](../src/hooks/use-agent-socket.ts): adicionar `case "<subject>"` no `switch`, atualizar `AgentSocketState` se precisar expor estado novo.
4. **Restart** do `ez-call-agent-ws` (`docker restart ez-call-agent-ws`) — o Node carrega tudo no boot, não recarrega em runtime.
5. Atualizar **este doc** e a tabela do [`ez-call-agent-ws/CLAUDE.md`](../../ez-call-agent-ws/CLAUDE.md).

**Debug "cliente não recebe X":** (1) o publicador publicou no canal certo? (2) há `subscribe` no relay? (3) o handler resolveu a extension certa e chamou `sendMessage`? (4) o ramal está conectado (`getConnectionByExtension`)?

## Referências

- Consumidor: [`src/hooks/use-agent-socket.ts`](../src/hooks/use-agent-socket.ts) · reconexão [`src/hooks/use-reconnecting-ws.ts`](../src/hooks/use-reconnecting-ws.ts)
- Relay: [`ez-call-agent-ws/CLAUDE.md`](../../ez-call-agent-ws/CLAUDE.md) · [`ez-call-agent-ws/src/index.js`](../../ez-call-agent-ws/src/index.js)
- Publicadores: `ez-call-api` (`Controller::sendAgentEvent`, `EventController`, `NotificationController`, `AgentPanelController`) · `ez-call-server-ws` (`notification-call`, `device-state-change`, `dnd-call-hangup`) · `ez-call-agent-events` (`event-status` ticks) · `ez-call-dialer` (`dialer-call`)
- Comunicação entre serviços: [`../../docs/COMMUNICATION.md`](../../docs/COMMUNICATION.md)
