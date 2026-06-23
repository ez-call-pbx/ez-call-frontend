# Simular chamadas no monitoramento de Filas (modo apresentação) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o painel `/monitoring/queues` em modo apresentação simular o lifecycle de chamada (espera → atende → conversa → desliga → abandono), corrigindo o shape WS que o `useQueuesMonitoring` lê.

**Architecture:** Reescrever `mock-queues.ts` como máquina de estados (tick 2s) que emite os subjects corretos (`initialize` no shape `QueuesInitializePayload`, `queues-info`, `queues-extensions-calls`, etc.). `buildQueuesSeed()` passa a derivar do `QUEUE_MEMBER_MAP` (fonte única do roster HTTP). Helpers puros extraídos para `_shared.ts`. Motor independente do painel de Agentes.

**Tech Stack:** TypeScript, React (hook `useQueuesMonitoring`), mocks de WS em `src/lib/presentation/monitoring-ws/*`.

**Spec:** [docs/superpowers/specs/2026-06-09-queues-presentation-mode-calls-design.md](../specs/2026-06-09-queues-presentation-mode-calls-design.md)

---

## Verificação neste projeto (ler antes de começar)

- **SEM git** (decisão do usuário): nunca `git add`/`commit`. Só editar arquivos.
- **SEM test runner.** Gate = `npx tsc --noEmit` limpo + `npm run lint` (ignorar erros pré-existentes em arquivos não tocados — são resíduo da versão antiga) + **validação visual** em `http://localhost:88/monitoring/queues` com **modo apresentação ON** (dev server já roda; não subir `next dev`).
- Baseline atual: `npx tsc --noEmit` = **0 erros**.

## Contrato com o hook (referência — já verificado no código)

`useQueuesMonitoring` ([src/hooks/use-monitoring.ts](../../../src/hooks/use-monitoring.ts)) processa:
- `initialize` → lê `p.queuesDndExtensions`, `p.idlesAgents`, `p.agentsExtensions`, `p.loggedExtensions`, `p.eventStatus`, `p.unlockedRequests`, `p.queuesInfo.extension_status` (`{queueId:{ramal:code}}`), `p.queuesInfo.entries` (`{queueId: WaitingEntry[]}`).
- `queues-info` → `{ extension_status, entries }` (atualiza status + espera).
- `queues-extensions-calls` → `{queueId:{ramal:callObj}}` (achata por ramal).
- `agents-event-status` → snapshot `{ramal: AgentEventStatus}` (pausas).
- `agents-idle` → `{ramal: segundos}`.
- `queues-extensions-dnd` → `number[]` ou `{ramal:tipo}`.

Tipos (de `@/types/monitoring`):
- `WaitingEntry = { calleridnum: string; calleridname: string; position: number|string; duration: number|string }`
- `AgentEventStatus = { extension, name, status: "ABERTO"|"LATE"|"LOCKED", eventTime, eventLate, eventLimit, delay, start, isLogin, isProductive? }`
- `MonitoringWsMessage = { subject: WsSubject; content: unknown }`

Derivação do card ([queue-member-utils.ts](../../../src/modules/monitoring/queues/queue-member-utils.ts) + [agent-cell-derive.ts](../../../src/modules/monitoring/agents/agent-cell-derive.ts)):
- status: call (`status_id` 5=recebendo / 6=emuso) > pausa > sipCode (QueueMemberStatus 1=disp, 2=em uso, 6=ringing, 4/5=indisp) > DND.
- Tempo/Número: `call.duration` (segundos) + `call.calleridnum` + `call.incoming` (R/O).

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/lib/presentation/factories/queue-members.ts` | Modificar | Exportar `QUEUE_MEMBER_MAP`. |
| `src/lib/presentation/monitoring-ws/_shared.ts` | Criar | Helpers puros: `randomCallerId`, `randomChannel`, `nextUniqueid`, `isoNow`. |
| `src/lib/presentation/monitoring-ws/mock-panel.ts` | Modificar (mín.) | Usar helpers de `_shared.ts` (DRY); lógica inalterada. |
| `src/lib/presentation/monitoring-ws/seed.ts` | Modificar | Reescrever `buildQueuesSeed()` + tipos `QueueCall`/`QueueMemberSeed`/`QueuesSeed` + factories `makeIncomingCall`/`makeWaitingEntry`/`makePause`. `buildPanelSeed()` intacto. |
| `src/lib/presentation/monitoring-ws/mock-queues.ts` | Reescrever | Máquina de estados + tick. |

---

### Task 1: Exportar `QUEUE_MEMBER_MAP`

**Files:**
- Modify: `src/lib/presentation/factories/queue-members.ts:17`

- [ ] **Step 1: Adicionar `export` à const**

Trocar a linha 17 de:
```ts
const QUEUE_MEMBER_MAP: Array<{ queueExt: string; agentExts: number[] }> = [
```
para:
```ts
export const QUEUE_MEMBER_MAP: Array<{ queueExt: string; agentExts: number[] }> = [
```

- [ ] **Step 2: Verificar tsc**

Run: `npx tsc --noEmit`
Expected: 0 erros.

---

### Task 2: Helpers compartilhados (`_shared.ts`) + refactor do `mock-panel`

**Files:**
- Create: `src/lib/presentation/monitoring-ws/_shared.ts`
- Modify: `src/lib/presentation/monitoring-ws/mock-panel.ts`

- [ ] **Step 1: Criar `_shared.ts`**

```ts
/**
 * Helpers puros compartilhados pelos mocks de WS de monitoramento
 * (mock-panel, mock-queues, seed). Sem estado.
 *
 * @module lib/presentation/monitoring-ws/_shared
 */

export function randomCallerId(): string {
  const ddd = 11;
  const num = Math.floor(900000000 + Math.random() * 99999999);
  return `${ddd}${num}`;
}

export function randomChannel(ext: string): string {
  const id = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, "0");
  return `SIP/${ext}-${id}`;
}

export function nextUniqueid(): string {
  const sec = Math.floor(Date.now() / 1000);
  const tail = Math.floor(Math.random() * 100000)
    .toString()
    .padStart(5, "0");
  return `${sec}.${tail}`;
}

export function isoNow(offsetSec = 0): string {
  return new Date(Date.now() + offsetSec * 1000).toISOString();
}
```

- [ ] **Step 2: `mock-panel.ts` — importar helpers de `_shared` e remover os locais**

Adicionar o import (logo após o import de `./seed`, perto da linha 33):
```ts
import {
  isoNow,
  nextUniqueid,
  randomCallerId,
  randomChannel,
} from "./_shared";
```

Remover as 4 funções locais (atualmente linhas ~83-106): `randomCallerId`, `randomChannel`, `nextUniqueid`, `isoNow`. Apagar exatamente estes blocos:
```ts
function randomCallerId(): string {
  const ddd = 11;
  const num = Math.floor(900000000 + Math.random() * 99999999);
  return `${ddd}${num}`;
}

function randomChannel(ext: string): string {
  const id = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, "0");
  return `SIP/${ext}-${id}`;
}

function nextUniqueid(): string {
  const sec = Math.floor(Date.now() / 1000);
  const tail = Math.floor(Math.random() * 100000)
    .toString()
    .padStart(5, "0");
  return `${sec}.${tail}`;
}

function isoNow(offsetSec = 0): string {
  return new Date(Date.now() + offsetSec * 1000).toISOString();
}
```

- [ ] **Step 3: Verificar tsc + lint**

Run: `npx tsc --noEmit && npx eslint src/lib/presentation/monitoring-ws/_shared.ts src/lib/presentation/monitoring-ws/mock-panel.ts`
Expected: tsc 0 erros; eslint sem erros novos nesses 2 arquivos (atenção: imports devem estar todos usados — `isoNow`, `nextUniqueid`, `randomCallerId`, `randomChannel` são todos usados no mock-panel).

---

### Task 3: Reescrever `buildQueuesSeed` + `mock-queues.ts`

> Os dois andam juntos (mock-queues consome o novo shape do seed). Escrever os dois e só então rodar o gate.

**Files:**
- Modify: `src/lib/presentation/monitoring-ws/seed.ts`
- Rewrite: `src/lib/presentation/monitoring-ws/mock-queues.ts`

- [ ] **Step 1: `seed.ts` — trocar o bloco de imports do topo**

Substituir o import block atual (linhas ~11-19):
```ts
import type {
  AgentEventStatus,
  QueueMonitoringState,
  WaitingCall,
} from "@/types/monitoring";
import {
  CANONICAL_PEOPLE,
  CANONICAL_PROJECTS,
} from "@/lib/presentation/factories/_canonical";
```
por:
```ts
import type { AgentEventStatus, WaitingEntry } from "@/types/monitoring";
import { CANONICAL_PEOPLE } from "@/lib/presentation/factories/_canonical";
import { QUEUE_MEMBER_MAP } from "@/lib/presentation/factories/queue-members";
import { isoNow, nextUniqueid, randomCallerId } from "./_shared";
```
> `CANONICAL_PROJECTS` e `QueueMonitoringState`/`WaitingCall` deixam de ser usados pela função reescrita. `CANONICAL_PEOPLE` continua sendo usado por `buildPanelSeed`? **Não** — `buildPanelSeed` não usa `CANONICAL_PEOPLE`. Conferir: se após a reescrita `CANONICAL_PEOPLE` ficar sem uso, removê-lo do import (o `npm run lint` acusa import não usado). Manter o import só se algum uso remanescer.

- [ ] **Step 2: `seed.ts` — remover o `isoNow` local**

Remover (linhas ~36-38):
```ts
function isoNow(offsetSeconds = 0): string {
  return new Date(Date.now() + offsetSeconds * 1000).toISOString();
}
```
(Agora vem de `./_shared`. `buildPanelSeed` segue chamando `isoNow(...)` igual.)

- [ ] **Step 3: `seed.ts` — substituir a interface `QueuesInitializeSeed`, o helper `ramalForQueue` e a função `buildQueuesSeed`**

Apagar a interface `QueuesInitializeSeed` (linhas ~31-34), o helper `ramalForQueue` (linhas ~167-169) e a função `buildQueuesSeed` inteira (linhas ~171-230). Inserir no lugar (no fim do arquivo):

```ts
// ─── Filas (modo apresentação) ────────────────────────────────────────────

/** Chamada de fila no shape que o card consome (deriveQueueMemberStatus + deriveCellState). */
export interface QueueCall {
  uniqueid: string;
  /** "5" = recebendo (tocando), "6" = em ligação. */
  status_id: "5" | "6";
  duration: number;
  calleridnum: string;
  incoming: true;
}

export type QueuePhase = "available" | "ringing" | "in_call";

/** Estado inicial de um membro (único por ramal). */
export interface QueueMemberSeed {
  ext: string;
  /** Filas das quais o ramal é membro (do QUEUE_MEMBER_MAP). */
  queueIds: string[];
  phase: QueuePhase;
  call?: QueueCall;
  pause?: AgentEventStatus;
  dnd: boolean;
  idle: number;
}

export interface QueuesSeed {
  members: QueueMemberSeed[];
  /** Espera inicial por fila. */
  waitingByQueue: Record<string, WaitingEntry[]>;
}

/** Cria uma chamada de fila (sempre entrante). `answered=false` → tocando ("5"). */
export function makeIncomingCall(
  answered: boolean,
  durationSec: number,
  calleridnum: string = randomCallerId(),
): QueueCall {
  return {
    uniqueid: nextUniqueid(),
    status_id: answered ? "6" : "5",
    duration: durationSec,
    calleridnum,
    incoming: true,
  };
}

/** Cria uma entry de espera no shape WaitingEntry. */
export function makeWaitingEntry(
  position: number,
  durationSec: number,
): WaitingEntry {
  const num = randomCallerId();
  return {
    calleridnum: num,
    calleridname: num,
    position,
    duration: durationSec,
  };
}

const SEED_PAUSES: Array<{ name: string; productive: boolean; limit: number }> = [
  { name: "Almoço", productive: false, limit: 3600 },
  { name: "Banheiro", productive: false, limit: 600 },
  { name: "Reunião", productive: true, limit: 1800 },
];

/** Cria uma pausa já com tempo decorrido (para o seed nascer "vivo"). */
export function makePause(ext: string, i: number): AgentEventStatus {
  const p = SEED_PAUSES[i % SEED_PAUSES.length];
  const elapsed = 120 + ((i * 37) % 900);
  const late = Math.max(0, elapsed - p.limit);
  return {
    extension: ext,
    name: p.name,
    status: late > 0 ? "LATE" : "ABERTO",
    eventTime: elapsed,
    eventLate: late,
    eventLimit: p.limit,
    delay: 0,
    start: isoNow(-elapsed),
    isLogin: false,
    isProductive: p.productive,
  };
}

/**
 * Seed das filas para o modo apresentação. Deriva os membros do
 * QUEUE_MEMBER_MAP (fonte única do roster HTTP) para os status colarem nos
 * membros renderizados. Distribuição inicial determinística por índice.
 */
export function buildQueuesSeed(): QueuesSeed {
  // ramal → filas das quais é membro
  const queuesByExt = new Map<string, string[]>();
  for (const { queueExt, agentExts } of QUEUE_MEMBER_MAP) {
    for (const n of agentExts) {
      const ext = String(n);
      const arr = queuesByExt.get(ext) ?? [];
      arr.push(queueExt);
      queuesByExt.set(ext, arr);
    }
  }

  const members: QueueMemberSeed[] = [];
  let i = 0;
  for (const [ext, queueIds] of queuesByExt.entries()) {
    let phase: QueuePhase = "available";
    let call: QueueCall | undefined;
    let pause: AgentEventStatus | undefined;
    let idle = 0;
    const r = i % 12;
    if (r === 0 || r === 6) {
      phase = "in_call";
      call = makeIncomingCall(true, 30 + ((i * 17) % 180));
    } else if (r === 3) {
      phase = "ringing";
      call = makeIncomingCall(false, 1 + (i % 5));
    } else if (r === 9) {
      pause = makePause(ext, i);
    } else if (r === 1 || r === 7) {
      idle = 30 + ((i * 13) % 300);
    }
    members.push({
      ext,
      queueIds,
      phase,
      call,
      pause,
      dnd: i % 23 === 0,
      idle,
    });
    i++;
  }

  // Espera inicial: filas 0-2 com 2-3, 3-5 com 1, resto 0.
  const waitingByQueue: Record<string, WaitingEntry[]> = {};
  QUEUE_MEMBER_MAP.forEach(({ queueExt }, idx) => {
    const count = idx < 3 ? 2 + (idx % 2) : idx < 6 ? 1 : 0;
    waitingByQueue[queueExt] = Array.from({ length: count }, (_, k) =>
      makeWaitingEntry(k + 1, 20 + idx * 15 + k * 25),
    );
  });

  return { members, waitingByQueue };
}
```

- [ ] **Step 4: Reescrever `mock-queues.ts` por completo**

```ts
/**
 * Mock /queues — máquina de estados que simula o lifecycle de chamada nas
 * filas em modo apresentação. Emite os subjects que `useQueuesMonitoring`
 * lê de fato (`initialize` no shape QueuesInitializePayload, `queues-info`,
 * `queues-extensions-calls`, `agents-event-status`, `agents-idle`,
 * `queues-extensions-dnd`).
 *
 * Estado por RAMAL (um ramal é um device físico — fica ocupado em todas as
 * suas filas ao atender). Lista de espera por FILA. Tick global de 2s avança
 * o lifecycle: chega espera → membro livre atende → conversa → desliga;
 * esperas também abandonam.
 *
 * Motor independente do mock-panel (agentes) — sem consistência cross-painel.
 *
 * @module lib/presentation/monitoring-ws/mock-queues
 */

import type {
  AgentEventStatus,
  MonitoringWsMessage,
  WaitingEntry,
} from "@/types/monitoring";
import { QUEUE_MEMBER_MAP } from "@/lib/presentation/factories/queue-members";
import { isoNow } from "./_shared";
import {
  buildQueuesSeed,
  makeIncomingCall,
  makeWaitingEntry,
  type QueueCall,
  type QueuePhase,
} from "./seed";

type Listener = (msg: MonitoringWsMessage) => void;

interface MemberState {
  ext: string;
  queueIds: string[];
  phase: QueuePhase;
  phaseElapsed: number;
  call?: QueueCall;
  pause?: AgentEventStatus;
  dnd: boolean;
  idle: number;
  /** Fila que o ramal está atendendo (onde a call aparece). */
  servingQueueId?: string;
}

const TICK_MS = 2000;
const TICK_SEC = TICK_MS / 1000;
const RING_MIN = 2;
const RING_MAX = 8;
const P_ANSWER_PER_TICK = 0.3; // por fila com espera + membro livre
const P_NEW_WAITING_PER_TICK = 0.22; // por fila
const P_ABANDON_PER_TICK = 0.04; // por chamada em espera
const P_HANGUP_PER_TICK = 0.06; // por membro em ligação
const P_ENTER_PAUSE_PER_TICK = 0.004;
const P_LEAVE_PAUSE_PER_TICK = 0.02;
const P_TOGGLE_DND = 0.003;

const TICK_PAUSES: Array<{ name: string; productive: boolean; limit: number }> = [
  { name: "Almoço", productive: false, limit: 3600 },
  { name: "Banheiro", productive: false, limit: 600 },
  { name: "Reunião", productive: true, limit: 1800 },
  { name: "Particular", productive: false, limit: 600 },
];

function makeTickPause(ext: string): AgentEventStatus {
  const p = TICK_PAUSES[Math.floor(Math.random() * TICK_PAUSES.length)];
  return {
    extension: ext,
    name: p.name,
    status: "ABERTO",
    eventTime: 0,
    eventLate: 0,
    eventLimit: p.limit,
    delay: 0,
    start: isoNow(0),
    isLogin: false,
    isProductive: p.productive,
  };
}

export function createMockQueues(onMessage: Listener): () => void {
  const seed = buildQueuesSeed();
  let stopped = false;

  // ─── Estado de trabalho ───────────────────────────────────────────────
  const byExt = new Map<string, MemberState>();
  for (const m of seed.members) {
    byExt.set(m.ext, {
      ext: m.ext,
      queueIds: m.queueIds,
      phase: m.phase,
      phaseElapsed: 0,
      call: m.call,
      pause: m.pause,
      dnd: m.dnd,
      idle: m.idle,
      servingQueueId: m.phase === "available" ? undefined : m.queueIds[0],
    });
  }
  const waiting = new Map<string, WaitingEntry[]>();
  for (const { queueExt } of QUEUE_MEMBER_MAP) {
    waiting.set(queueExt, [...(seed.waitingByQueue[queueExt] ?? [])]);
  }
  const agentExtensions = Array.from(byExt.keys()).map(Number);

  // ─── Builders de snapshot ─────────────────────────────────────────────
  function sipCodeFor(st: MemberState): number {
    if (st.phase === "in_call") return 2;
    if (st.phase === "ringing") return 6;
    if (st.pause || st.dnd) return 5;
    return 1;
  }

  function buildExtensionStatus(): Record<string, Record<string, number>> {
    const out: Record<string, Record<string, number>> = {};
    for (const { queueExt, agentExts } of QUEUE_MEMBER_MAP) {
      const m: Record<string, number> = {};
      for (const n of agentExts) {
        const st = byExt.get(String(n));
        m[String(n)] = st ? sipCodeFor(st) : 1;
      }
      out[queueExt] = m;
    }
    return out;
  }

  function buildEntries(): Record<string, WaitingEntry[]> {
    const out: Record<string, WaitingEntry[]> = {};
    for (const [q, list] of waiting) out[q] = list;
    return out;
  }

  function buildCalls(): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {};
    for (const st of byExt.values()) {
      if (st.call && st.servingQueueId) {
        (out[st.servingQueueId] ??= {})[st.ext] = st.call;
      }
    }
    return out;
  }

  function buildEventStatus(): Record<string, AgentEventStatus> {
    const out: Record<string, AgentEventStatus> = {};
    for (const st of byExt.values()) if (st.pause) out[st.ext] = st.pause;
    return out;
  }

  function buildIdle(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const st of byExt.values()) if (st.idle > 0) out[st.ext] = st.idle;
    return out;
  }

  function buildDnd(): number[] {
    const out: number[] = [];
    for (const st of byExt.values()) if (st.dnd) out.push(Number(st.ext));
    return out;
  }

  function freeMembersOf(queueId: string): MemberState[] {
    const exts =
      QUEUE_MEMBER_MAP.find((q) => q.queueExt === queueId)?.agentExts ?? [];
    return exts
      .map((n) => byExt.get(String(n)))
      .filter(
        (st): st is MemberState =>
          !!st && st.phase === "available" && !st.pause && !st.dnd,
      );
  }

  // ─── Initialize ───────────────────────────────────────────────────────
  const initTimer = setTimeout(() => {
    if (stopped) return;
    onMessage({
      subject: "initialize",
      content: {
        queuesDndExtensions: buildDnd(),
        idlesAgents: buildIdle(),
        agentsExtensions: agentExtensions,
        loggedExtensions: agentExtensions,
        eventStatus: buildEventStatus(),
        unlockedRequests: [],
        queuesInfo: {
          extension_status: buildExtensionStatus(),
          entries: buildEntries(),
        },
      },
    });
    // initialize não lê calls — emite num subject dedicado logo após.
    onMessage({ subject: "queues-extensions-calls", content: buildCalls() });
  }, 50);

  // ─── Tick global ──────────────────────────────────────────────────────
  const tickTimer = setInterval(() => {
    if (stopped) return;
    tick();
  }, TICK_MS);

  function tick(): void {
    // 1. Avança lifecycle de cada membro
    for (const st of byExt.values()) {
      st.phaseElapsed += TICK_SEC;

      if (st.phase === "ringing" && st.call) {
        st.call.duration += TICK_SEC;
        if (
          st.phaseElapsed >= RING_MIN &&
          (st.phaseElapsed >= RING_MAX || Math.random() < 0.5)
        ) {
          st.phase = "in_call";
          st.phaseElapsed = 0;
          st.call.status_id = "6";
        }
      } else if (st.phase === "in_call" && st.call) {
        st.call.duration += TICK_SEC;
        if (st.phaseElapsed >= 5 && Math.random() < P_HANGUP_PER_TICK) {
          st.phase = "available";
          st.phaseElapsed = 0;
          st.call = undefined;
          st.servingQueueId = undefined;
          st.idle = 0;
        }
      } else if (st.phase === "available" && !st.pause && !st.dnd) {
        st.idle += TICK_SEC;
      }
    }

    // 2. Por fila: envelhece espera, chegada, abandono, atendimento
    for (const { queueExt } of QUEUE_MEMBER_MAP) {
      const list = waiting.get(queueExt)!;
      for (const e of list) e.duration = Number(e.duration) + TICK_SEC;

      if (Math.random() < P_NEW_WAITING_PER_TICK) {
        list.push(makeWaitingEntry(list.length + 1, 0));
      }

      for (let k = list.length - 1; k >= 0; k--) {
        if (Math.random() < P_ABANDON_PER_TICK) list.splice(k, 1);
      }

      if (list.length > 0 && Math.random() < P_ANSWER_PER_TICK) {
        const free = freeMembersOf(queueExt);
        if (free.length > 0) {
          const member = free[Math.floor(Math.random() * free.length)];
          const entry = list.shift()!;
          member.phase = "ringing";
          member.phaseElapsed = 0;
          member.servingQueueId = queueExt;
          member.idle = 0;
          member.call = makeIncomingCall(false, 0, String(entry.calleridnum));
        }
      }

      list.forEach((e, idx) => (e.position = idx + 1));
    }

    // 3. Pausas: aging, sair, entrar (raro)
    for (const st of byExt.values()) {
      if (st.pause) {
        st.pause.eventTime += TICK_SEC;
        if (
          st.pause.status === "ABERTO" &&
          st.pause.eventTime > st.pause.eventLimit
        ) {
          st.pause.status = "LATE";
          st.pause.eventLate = st.pause.eventTime - st.pause.eventLimit;
        } else if (st.pause.status === "LATE") {
          st.pause.eventLate = st.pause.eventTime - st.pause.eventLimit;
        }
        if (st.pause.status !== "LOCKED" && Math.random() < P_LEAVE_PAUSE_PER_TICK) {
          st.pause = undefined;
          st.idle = 0;
        }
      } else if (
        st.phase === "available" &&
        !st.dnd &&
        Math.random() < P_ENTER_PAUSE_PER_TICK
      ) {
        st.pause = makeTickPause(st.ext);
      }
    }

    // 4. DND toggle raro
    if (Math.random() < P_TOGGLE_DND) {
      const avail = Array.from(byExt.values()).filter(
        (s) => s.phase === "available" && !s.pause,
      );
      if (avail.length > 0) {
        const t = avail[Math.floor(Math.random() * avail.length)];
        t.dnd = !t.dnd;
      }
    }

    // 5. Emite snapshots completos (o reducer sobrescreve o estado inteiro)
    onMessage({
      subject: "queues-info",
      content: {
        extension_status: buildExtensionStatus(),
        entries: buildEntries(),
      },
    });
    onMessage({ subject: "queues-extensions-calls", content: buildCalls() });
    onMessage({ subject: "agents-event-status", content: buildEventStatus() });
    onMessage({ subject: "agents-idle", content: buildIdle() });
    onMessage({ subject: "queues-extensions-dnd", content: buildDnd() });
  }

  return () => {
    stopped = true;
    clearTimeout(initTimer);
    clearInterval(tickTimer);
  };
}
```

- [ ] **Step 5: Verificar tsc + lint**

Run: `npx tsc --noEmit && npx eslint src/lib/presentation/monitoring-ws/seed.ts src/lib/presentation/monitoring-ws/mock-queues.ts`
Expected: tsc 0 erros; eslint sem erros novos. Se acusar import não usado em `seed.ts` (ex.: `CANONICAL_PEOPLE`), remover do import. Se `WsSubject` reclamar de algum subject string não estar no union de `WsSubject`, conferir `src/types/monitoring.ts` — todos os subjects usados (`initialize`, `queues-info`, `queues-extensions-calls`, `agents-event-status`, `agents-idle`, `queues-extensions-dnd`) já são processados pelo hook, então devem existir; se `WsSubject` for `string`, não há problema.

---

### Task 4: Validação visual

**Files:** nenhum.

> Modo apresentação ON. Acessar via `http://localhost:88` (porta 88, não 3000).

- [ ] **Step 1: Ligar o modo apresentação**

No dropdown do usuário (canto superior direito) → "Modo apresentação" → ON. (Ou confirmar que já está ON.)

- [ ] **Step 2: Abrir o painel de Filas**

Navegar `http://localhost:88/monitoring/queues`. Verificar (screenshot):
- Filas nascem "vivas": algumas com chamadas em **espera** (contador + linhas com cronômetro), membros em **Em ligação** (cronômetro de conversa correndo) e **Recebendo**.
- Os status batem com membros reais (ramais 1001-1020), não somem.

- [ ] **Step 3: Observar a evolução (~30-60s)**

- Chamadas em espera são **atendidas** (some da espera; um membro vai para "Em ligação").
- Conversas **terminam** (membro volta a "Disponível").
- Novas esperas **chegam**; algumas **abandonam** (somem sem atender).
- Eventual membro em **pausa** (badge) e **DND** (bullet laranja) — e esses não atendem.

- [ ] **Step 4: Não-regressão**

- Painel de **Agentes** (`/monitoring/agents`) continua simulando igual (não regrediu).
- Modo apresentação **OFF** → volta ao WS real sem erro de console.
- Console sem erros.

---

## Self-Review

**Spec coverage:**
- §1.1 bug do shape → Task 3 (initialize no shape `QueuesInitializePayload` + subjects corretos). ✅
- §2 lifecycle completo (espera→atende→conversa→desliga→abandono) → `tick()` na Task 3 Step 4. ✅
- §3.1 arquivos (export map, _shared, seed, mock-queues, mock-panel refactor) → Tasks 1-3. ✅
- §3.2 subjects → `initialize` + `queues-extensions-calls` (init) + `queues-info`/`queues-extensions-calls`/`agents-event-status`/`agents-idle`/`queues-extensions-dnd` (tick). ✅
- §3.5 coordenação roster → `QUEUE_MEMBER_MAP` é fonte única (Task 1 exporta; seed + mock derivam dele). ✅
- §4 borda: ramal em N filas (estado por ramal, `servingQueueId`); pausa/dnd não atende (`freeMembersOf` filtra); cleanup (return limpa timers). ✅
- §5 verificação → Task 4. ✅

**Placeholder scan:** sem TBD/TODO; todo passo de código tem código completo. ✅

**Type consistency:** `QueueCall`/`QueuePhase` definidos no seed (Task 3) e importados no mock-queues; `MemberState` usa `QueuePhase`/`QueueCall`; `makeIncomingCall(answered, durationSec, calleridnum?)` e `makeWaitingEntry(position, durationSec)` com assinatura idêntica nos dois usos; builders retornam os shapes que os handlers do hook leem (`extension_status: Record<queueId,Record<ext,number>>`, `entries: Record<queueId,WaitingEntry[]>`, calls nested `{queueId:{ext:call}}`). ✅

**Gaps conhecidos (aceitos):** timer de conversa salta de 2 em 2s (igual ao painel de agentes — `deriveCellState` lê `call.duration`, incrementado por tick). Emissão de 5 subjects/tick × 10 filas — mesmo padrão do mock-panel, perf ok.
