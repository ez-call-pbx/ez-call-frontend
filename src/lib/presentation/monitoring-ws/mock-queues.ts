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
