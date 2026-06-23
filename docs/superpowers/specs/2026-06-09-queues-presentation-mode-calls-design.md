# Modo apresentação — simular chamadas no monitoramento de Filas — Design

> **Data:** 2026-06-09
> **Escopo:** modo apresentação (demo) do painel `/monitoring/queues`. Frontend apenas (`src/lib/presentation/monitoring-ws/*` + factory de membros). **Não** toca o WS real, o painel de Agentes, nem o backend.
> **Status:** aprovado para virar plano de implementação.

## 1. Problema

No modo apresentação, o painel de **Filas** (`/monitoring/queues`) mostra os membros (agentes), mas **nenhuma atividade de chamada** — diferente do painel de **Agentes**, que simula um lifecycle completo de chamada.

São dois motores de simulação independentes (endpoints WS distintos):

| | Agentes (`/monitoring-panel`) | Filas (`/queues`) |
|---|---|---|
| Motor | `mock-panel.ts` (máquina de estados `AVAILABLE→RINGING→IN_CALL→HANGUP`, tick 2s) | `mock-queues.ts` (só `initialize` + churn de espera) |
| Chamadas ativas | ✅ | ❌ |

### 1.1 Causa raiz (bug latente)

O `mock-queues.ts` emite `initialize` com `{ queues, waiting_calls }`, mas o hook `useQueuesMonitoring` ([src/hooks/use-monitoring.ts](../../../src/hooks/use-monitoring.ts)) **não lê esse shape**. O handler de `initialize` (linhas ~584-604) espera um `QueuesInitializePayload`:

```ts
interface QueuesInitializePayload {
  queuesDndExtensions?: unknown;
  idlesAgents?: unknown;
  agentsExtensions?: unknown;
  loggedExtensions?: unknown;
  eventStatus?: unknown;
  unlockedRequests?: unknown;
  queuesInfo?: {
    extension_status?: Record<string, Record<string, number>>; // queueId → ramal → QueueMemberStatus
    entries?: WaitingEntry[]; // normalizado p/ Record<queueId, WaitingEntry[]>
  };
}
```

Como nenhum campo bate, **todo o estado WS das filas fica vazio** (sem `extension_status`, sem espera, sem chamadas). Os membros vêm 100% do roster HTTP (`factories/queue-members.ts`, mockando `/queues/{id}/members/list/`) — estáticos. O `default` do switch do reducer é `break` mudo, então o payload errado é descartado em silêncio.

### 1.2 Como o card de fila deriva o estado de um membro

`deriveQueueMemberStatus` ([src/modules/monitoring/queues/queue-member-utils.ts](../../../src/modules/monitoring/queues/queue-member-utils.ts)) — cascata **device-first**:

1. **Call ativa** em `queueExtensionsCalls[ext]` → `status_id` 4=originando / 5=recebendo / 6=em ligação. **Sobrescreve tudo** e dá o cronômetro de conversa.
2. **Pausa** em `eventStatus[extNum]` → ABERTO/LATE/LOCKED.
3. **sipCode** em `queueExtensionStatus[queueId][ext]` (QueueMemberStatus do Asterisk): `1`=NOT_INUSE/disponível, `2`=INUSE/em uso, `3`=BUSY, `4`/`5`=indisponível, `6`=RINGING, `7`=ringinuse, `8`=onhold.
4. **DND** → indisponível.
5. Fallback → indisponível.

Logo, para "simular uma chamada acontecendo" basta produzir `queueExtensionStatus[queueId][ext]` e/ou `queueExtensionsCalls[ext]` coerentes.

## 2. Requisitos

1. No modo apresentação, o painel de Filas mostra atividade viva: filas com chamadas em **espera**, membros **tocando** / **em ligação** (com cronômetro), **desligamentos** e **abandonos** de espera — espelhando o realismo do painel de Agentes.
2. A simulação emite os subjects que `useQueuesMonitoring` realmente lê (corrige o bug do shape).
3. **Coordenação:** os status simulados são chaveados pelos mesmos ramais/filas do roster HTTP, senão não "colam" nos membros renderizados.
4. Estado inicial (`initialize`) já nasce "vivo": algumas filas com espera, alguns membros em ligação, 1-2 pausas.

### 2.1 Decisões tomadas

- **Lifecycle completo** (espera → atende → conversa → desliga → abandono).
- **Motores independentes** (não compartilhar núcleo com o painel de Agentes). Consequência aceita: um ramal (ex.: 1001) pode divergir entre os dois painéis (em ligação em Agentes, disponível em Filas) — irrelevante numa apresentação que mostra um painel por vez.
- **Não-objetivos:** não tocar `mock-panel.ts`, WS real ou backend; sem consistência cross-painel.

## 3. Arquitetura

Reescrever o `mock-queues.ts` como máquina de estados auto-contida (mesma forma do `mock-panel.ts`), alimentada por um seed alinhado ao contrato do hook.

### 3.1 Arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/lib/presentation/factories/queue-members.ts` | **Modificar** | Exportar `QUEUE_MEMBER_MAP` (hoje const privada) → fonte única de "ramal × fila". |
| `src/lib/presentation/monitoring-ws/_shared.ts` | **Criar** | Helpers puros compartilhados: `randomCallerId()`, `randomChannel(ext)`, `nextUniqueid()`, `isoNow(offsetSec)`. Hoje vivem privados no `mock-panel.ts`. |
| `src/lib/presentation/monitoring-ws/seed.ts` | **Modificar** | Reescrever `buildQueuesSeed()` para retornar o seed alinhado (ver §3.3). `buildPanelSeed()` permanece intacto. Importar helpers de `_shared.ts`. |
| `src/lib/presentation/monitoring-ws/mock-queues.ts` | **Reescrever** | Máquina de estados + tick (ver §3.4). |
| `src/lib/presentation/monitoring-ws/mock-panel.ts` | **Modificar (mínimo)** | Trocar os helpers locais pelos de `_shared.ts` (DRY). Lógica inalterada. |

> Reusar os helpers no `mock-panel.ts` é uma melhoria de baixo risco no arquivo que estamos tocando o ecossistema (DRY). Se preferir zero-toque no motor de agentes, os helpers podem ser duplicados no `mock-queues.ts` — mas a recomendação é extrair.

### 3.2 Contrato com o hook (subjects)

**`initialize`** → `QueuesInitializePayload`:
```
{
  queuesDndExtensions,   // {ramal: tipoDnd} ou number[]
  idlesAgents,           // {ramal: segundos}
  agentsExtensions,      // ramais de agentes ativos
  loggedExtensions,      // ramais logados
  eventStatus,           // {ramal: AgentEventStatus} (pausas)
  unlockedRequests,      // []
  queuesInfo: {
    extension_status,    // { queueId: { ramal: QueueMemberStatus } }
    entries,             // { queueId: WaitingEntry[] }  (normalizeWaitingByQueue aceita esse shape)
  }
}
```
Logo após o `initialize`, emitir um **`queues-extensions-calls`** com os membros já em ligação no seed (o handler de `initialize` não lê calls).

**Tick (2s)** — snapshots completos (o reducer sobrescreve, igual ao `mock-panel`):
- **`queues-info`** → `{ extension_status, entries }` (status dos membros + espera por fila). Cobre os dois numa mensagem (handler em ~608-620 seta ambos).
- **`queues-extensions-calls`** → `{ queueId: { ramal: callObj } }` (chamadas conectadas; flatten no handler ~629-644).
- Ocasionais: `agent-event-added` / `agent-event-update` / `agent-event-removed` (pausas), `agents-idle`, `queues-extensions-dnd`.

`callObj` (mesmo shape do `mock-panel`): `{ uniqueid, status_id: "4"|"5"|"6", duration, calleridnum, incoming, channel, linkedid, ringing }`.
`WaitingEntry`: `{ channel, wait, position, caller_id }` (shape já usado hoje no seed).

### 3.3 Seed (`buildQueuesSeed`)

Itera o `QUEUE_MEMBER_MAP` (filas 5001-5010 → ramais 1001-1020). Para cada fila:
- Estado inicial dos membros: maioria `1` (disponível), alguns `2` (em ligação, com callObj `status_id:"6"`), eventualmente `6` (recebendo), e 1-2 ramais em pausa via `eventStatus`.
- `entries[queueId]`: 0-3 chamadas em espera (algumas filas lotadas, outras vazias — para variar a tela).
- `agentsExtensions` = união dos ramais agentes do mapa; `loggedExtensions` idem; `idlesAgents` com alguns ociosos; `queuesDndExtensions` com 0-1 ramal.

Retorno: `{ initialize: QueuesInitializePayload, initialCalls: Record<queueId, Record<ramal, callObj>> }` (ou estrutura equivalente que o `mock-queues` use para emitir o initialize + o primeiro `queues-extensions-calls`).

### 3.4 Máquina de estados (`mock-queues.ts`)

Estado em memória por **(fila, ramal)** e por **fila** (lista de espera). Tick de 2s (`TICK_MS = 2000`).

Fase por membro: `available` (sip 1) · `ringing` (sip 6, recebendo) · `in_call` (sip 2 + callObj `status_id:"6"`). Pausa/DND são ortogonais (vêm do `eventStatus`/`dnd`, e nesses casos o membro não atende).

Por tick, por fila:
1. **Chegada de espera:** com prob. `P_NEW_WAITING_PER_TICK`, push em `entries[queueId]` (recalcula `position`); incrementa `wait += TICK_SEC` nas existentes.
2. **Abandono:** cada espera tem `P_ABANDON_PER_TICK` de sair sem atendimento (remove + recalcula posições).
3. **Atendimento:** se há espera e existe membro `available` (sip 1, sem pausa/DND), com prob. `P_ANSWER_PER_TICK`: membro → `ringing` (sip 6) por alguns segundos; ao atender, remove a 1ª espera, membro → `in_call` (sip 2 + callObj `status_id:"6"`, `incoming:true`, `duration:0`).
4. **Conversa:** `in_call` → `callObj.duration += TICK_SEC`.
5. **Desligamento:** `in_call` com `P_HANGUP_PER_TICK` → remove callObj, membro → `available` (sip 1), zera `idlesAgents[ramal]`.
6. **Pausa/DND ocasional:** baixas probabilidades, emitindo `agent-event-*` / `queues-extensions-dnd`.

Ao final do tick, montar e emitir os snapshots completos (`queues-info`, `queues-extensions-calls`, e os ocasionais).

Constantes tunáveis no topo: `P_NEW_WAITING_PER_TICK`, `P_ABANDON_PER_TICK`, `P_ANSWER_PER_TICK`, `RING_DURATION_MIN/MAX`, `P_HANGUP_PER_TICK`, `P_ENTER_PAUSE_PER_TICK`, `P_TOGGLE_DND`. Alvo inicial: ~1-3 filas com espera a qualquer momento e rotatividade visível.

Retorna função de cleanup que limpa `setTimeout`/`setInterval` (igual ao mock atual).

### 3.5 Coordenação roster × simulação

`QUEUE_MEMBER_MAP` (exportado da factory) é a fonte única. Tanto o roster HTTP quanto o seed/tick derivam os ramais de cada fila dele. Assim o `extension_status[queueId][ramal]` e `queueExtensionsCalls[ramal]` sempre casam com um membro renderizado. Elimina o desalinhamento atual (seed inventava 7001-7010).

## 4. Casos de borda

- **Mesmo ramal em várias filas:** `QUEUE_MEMBER_MAP` repete ramais (ex.: 1001 em 5001/5005/5010). `queueExtensionsCalls` é achatado por ramal no hook (`{ramal: callObj}`, último vence) — então um ramal em ligação aparece "em ligação" em todas as suas filas. Aceitável (espelha o real: o ramal está fisicamente em uma chamada). O `extension_status` é por fila, então o sipCode pode ser setado por fila; manter coerente (se em ligação, sip 2 em todas as filas do ramal).
- **Membro em pausa/DND não atende:** o passo de atendimento pula membros com `eventStatus`/`dnd`.
- **Fila sem membros disponíveis:** espera acumula (realista) até abandono ou liberação de um membro.
- **Cleanup:** trocar de painel / sair do modo apresentação desmonta o mock e limpa timers.

## 5. Verificação

Projeto **sem test runner** — gate = `npx tsc --noEmit` limpo + `npm run lint` + validação visual.

Validação visual (modo apresentação ON, `http://localhost:88/monitoring/queues`):
1. Filas nascem com espera e membros em ligação (cronômetro correndo).
2. Ao longo de ~30-60s: chamadas em espera são atendidas (membro vai a "Em ligação"), conversas terminam (volta a "Disponível"), novas esperas chegam, algumas abandonam.
3. Membros em pausa/DND aparecem e não atendem.
4. Os status colam nos membros corretos (mesmos ramais do roster).
5. Painel de **Agentes** continua igual (não regrediu); modo apresentação OFF volta ao WS real sem erro.
6. Sem erros no console.

## 6. Riscos

- **Acoplamento de shape com o hook:** se o contrato do `useQueuesMonitoring` mudar, o mock quebra de novo silenciosamente. Mitigação: tipar o seed/emit com os tipos do hook (`QueuesInitializePayload`, `WaitingEntry`) para o tsc pegar divergência.
- **Volume de re-render:** snapshots completos a cada 2s × 10 filas. É o mesmo padrão do `mock-panel` (15 ramais), sem problema observado; manter tick em 2s.
- **Helpers compartilhados:** extrair de `mock-panel.ts` exige re-teste visual do painel de Agentes (baixo risco, troca mecânica).
