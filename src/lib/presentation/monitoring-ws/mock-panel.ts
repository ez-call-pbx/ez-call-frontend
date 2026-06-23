/**
 * Mock /monitoring-panel — emite eventos WS sintéticos em modo demo.
 *
 * Espelha a semântica do `ez-call-server-ws` real:
 *
 * - State machine por ramal: AVAILABLE → RINGING → IN_CALL → HANGUP → AVAILABLE.
 *   Cada transição emite os subjects corretos (`extensions-status` para o
 *   código SIP do device, `extensions-calls` para o status da chamada).
 *
 * - Códigos SIP do device (`extensions-status`, mapa `extensionStatusInfo`):
 *     "0" = Disponível        "1" = Em Ligação
 *     "4" = Indisponível      "8" = Recebendo (RINGING)
 *     "9" = Originando        "16" = Em espera
 *
 * - Códigos de chamada (`extensions-calls[ext][uniqueid].status_id`, mapa
 *   `callStatusInfo`):
 *     "4" = Originando        "5" = Recebendo        "6" = Em ligação
 *
 * - Eventos de agente são independentes da chamada: `agent-login`,
 *   `agent-logout`, `agent-event-added/update/removed`, `extensions-dnd`,
 *   `agents-idle`.
 *
 * Tick global a cada 2s: avança state machine, incrementa durações e emite
 * subjects necessários. Sem timers paralelos.
 *
 * @module lib/presentation/monitoring-ws/mock-panel
 */

import type {
  AgentEventStatus,
  MonitoringWsMessage,
} from "@/types/monitoring";
import { buildPanelSeed } from "./seed";
import {
  isoNow,
  nextUniqueid,
  randomCallerId,
  randomChannel,
} from "./_shared";

type Listener = (msg: MonitoringWsMessage) => void;

type CallPhase = "available" | "ringing" | "in_call";

interface RamalState {
  ext: string;
  phase: CallPhase;
  phaseElapsed: number; // segundos na fase atual
  call?: {
    uniqueid: string;
    status_id: "4" | "5" | "6";
    duration: number;
    calleridnum: string;
    incoming: boolean;
    channel: string;
    linkedid: string;
    ringing: boolean;
  };
}

const TICK_MS = 2000;
const TICK_SEC = TICK_MS / 1000;

// Probabilidades por tick (target: 1 chamada a cada ~10–30s por ramal disponível).
// Com 15 ramais @ tick=2s, prob 0.05 → ~1.5 chamadas/2s no total quando todos disponíveis.
const P_START_CALL_PER_TICK = 0.06;
const P_INCOMING = 0.7; // 70% das chamadas são received, 30% made pelo agente
const RING_DURATION_MIN = 3;
const RING_DURATION_MAX = 8;
const P_ABANDON_DURING_RING = 0.15; // 15% das chamadas tocando são abandonadas
const P_HANGUP_PER_TICK_IN_CALL = 0.05; // ~5% chance/tick de hangup quando IN_CALL

const P_ENTER_PAUSE_PER_TICK = 0.005; // muito raro
const P_LEAVE_PAUSE_PER_TICK = 0.02;
const P_TOGGLE_DND = 0.003;

const PAUSE_NAMES: Array<{ name: string; productive: boolean; limit: number }> = [
  { name: "Almoço", productive: false, limit: 3600 },
  { name: "Banheiro", productive: false, limit: 600 },
  { name: "Reunião", productive: true, limit: 1800 },
  { name: "Particular", productive: false, limit: 600 },
  { name: "Treinamento", productive: true, limit: 7200 },
];

function pickPause(): { name: string; productive: boolean; limit: number } {
  return PAUSE_NAMES[Math.floor(Math.random() * PAUSE_NAMES.length)];
}

export function createMockMonitoringPanel(onMessage: Listener): () => void {
  const seed = buildPanelSeed();
  let stopped = false;

  // ─── Initialize seed state ────────────────────────────────────────────
  const ramais = new Map<string, RamalState>();
  for (const ext of seed.loggedExtensions.map(String)) {
    const sipCode = seed.extensionsStatus[ext] ?? "0";
    const seedCall = (seed.extensionsCalls as Record<string, unknown>)[ext];

    let phase: CallPhase = "available";
    let call: RamalState["call"];
    if (seedCall && typeof seedCall === "object") {
      const c = seedCall as { status_id?: string; duration?: number; calleridnum?: string; uniqueid?: string };
      const status_id = (c.status_id ?? "6") as "4" | "5" | "6";
      phase = status_id === "6" ? "in_call" : "ringing";
      call = {
        uniqueid: c.uniqueid ?? nextUniqueid(),
        status_id,
        duration: c.duration ?? 0,
        calleridnum: c.calleridnum ?? randomCallerId(),
        incoming: status_id !== "4",
        channel: randomChannel(ext),
        linkedid: c.uniqueid ?? nextUniqueid(),
        ringing: status_id !== "6",
      };
    } else if (sipCode === "1") {
      // Seed marcou device INUSE mas sem call object — construímos uma fictícia
      phase = "in_call";
      const uid = nextUniqueid();
      call = {
        uniqueid: uid,
        status_id: "6",
        duration: 30 + Math.floor(Math.random() * 120),
        calleridnum: randomCallerId(),
        incoming: true,
        channel: randomChannel(ext),
        linkedid: uid,
        ringing: false,
      };
    }

    ramais.set(ext, { ext, phase, phaseElapsed: 0, call });
  }

  // Normaliza seed para o initialize: extensionsCalls precisa estar no shape
  // `{ ext: { uniqueid: callObj } }` (espelhando o servidor real). O seed
  // antigo entregava `{ ext: callObj }` flat — corrigimos aqui antes de emitir.
  const normalizedCalls: Record<string, Record<string, unknown>> = {};
  const normalizedStatus: Record<string, string> = { ...seed.extensionsStatus };
  for (const [ext, st] of ramais.entries()) {
    if (st.call) {
      normalizedCalls[ext] = { [st.call.uniqueid]: { ...st.call } };
      normalizedStatus[ext] =
        st.call.status_id === "4" ? "9" : st.call.status_id === "5" ? "8" : "1";
    }
  }

  const seedSnapshot = {
    ...seed,
    extensionsStatus: normalizedStatus,
    extensionsCalls: normalizedCalls,
  };

  // ─── Emit initialize ──────────────────────────────────────────────────
  const initTimer = setTimeout(() => {
    if (stopped) return;
    onMessage({ subject: "initialize", content: seedSnapshot });
  }, 50);

  // ─── Tick global ──────────────────────────────────────────────────────
  const tickTimer = setInterval(() => {
    if (stopped) return;
    tick();
  }, TICK_MS);

  function tick(): void {
    const statusChanges: Record<string, string> = {};
    const callChanges = new Map<string, Record<string, unknown> | null>();
    let anyIdleChanged = false;
    const idleUpdate: Record<string, number> = {};

    // ─── Avança state machine de cada ramal ────────────────────────────
    for (const st of ramais.values()) {
      st.phaseElapsed += TICK_SEC;

      if (st.phase === "available") {
        // Não conta agentes em pausa, DND, ou já com call
        const inPause = seed.eventStatus[st.ext] !== undefined;
        const inDnd = seed.dndExtensions.includes(Number(st.ext));
        if (inPause || inDnd) {
          continue;
        }
        // Chance de iniciar uma chamada
        if (Math.random() < P_START_CALL_PER_TICK) {
          startCall(st);
          if (st.call) {
            statusChanges[st.ext] = st.call.status_id === "4" ? "9" : "8";
            callChanges.set(st.ext, { [st.call.uniqueid]: { ...st.call } });
          }
        } else {
          // Avança ociosidade quando AVAILABLE e sem pausa/call/dnd
          const current = seed.idlesAgents[st.ext] ?? 0;
          seed.idlesAgents[st.ext] = current + TICK_SEC;
          idleUpdate[st.ext] = seed.idlesAgents[st.ext];
          anyIdleChanged = true;
        }
      } else if (st.phase === "ringing" && st.call) {
        st.call.duration += TICK_SEC;
        // Decide se atende ou abandona
        if (st.phaseElapsed >= RING_DURATION_MIN) {
          if (Math.random() < P_ABANDON_DURING_RING) {
            // Abandonada
            endCall(st);
            statusChanges[st.ext] = "0";
            callChanges.set(st.ext, {}); // remove a entrada
          } else if (
            st.phaseElapsed >= RING_DURATION_MAX ||
            Math.random() < 0.4
          ) {
            // Atendida → IN_CALL
            st.phase = "in_call";
            st.phaseElapsed = 0;
            st.call.status_id = "6";
            st.call.ringing = false;
            statusChanges[st.ext] = "1";
            callChanges.set(st.ext, {
              [st.call.uniqueid]: { ...st.call },
            });
          }
        }
      } else if (st.phase === "in_call" && st.call) {
        st.call.duration += TICK_SEC;
        // Chance de hangup
        if (
          st.phaseElapsed >= 5 &&
          Math.random() < P_HANGUP_PER_TICK_IN_CALL
        ) {
          endCall(st);
          statusChanges[st.ext] = "0";
          callChanges.set(st.ext, {});
          // Zera ociosidade depois de uma chamada
          seed.idlesAgents[st.ext] = 0;
          idleUpdate[st.ext] = 0;
          anyIdleChanged = true;
        }
      }
    }

    // ─── Pausas: entradas, atualizações, transições, saídas ─────────────
    const pausesAdded: AgentEventStatus[] = [];
    const pausesUpdated: AgentEventStatus[] = [];
    const pausesRemoved: string[] = [];

    // Atualiza pausas existentes
    for (const [ext, ev] of Object.entries(seed.eventStatus)) {
      ev.eventTime += TICK_SEC;
      if (ev.status === "ABERTO" && ev.eventTime > ev.eventLimit) {
        ev.status = "LATE";
        ev.eventLate = ev.eventTime - ev.eventLimit;
        pausesUpdated.push({ ...ev });
      } else if (ev.status === "LATE") {
        ev.eventLate = ev.eventTime - ev.eventLimit;
        // ~3% chance/tick de escalar para LOCKED se já late > 5min
        if (ev.eventLate >= 300 && Math.random() < 0.03) {
          ev.status = "LOCKED";
          ev.delay = ev.eventLate;
          pausesUpdated.push({ ...ev });
        } else {
          // Atualizações periódicas de eventLate (a cada ~10s para não saturar)
          if (Math.random() < 0.2) pausesUpdated.push({ ...ev });
        }
      } else if (ev.status === "LOCKED") {
        ev.delay = ev.eventLate;
      }

      // Chance de sair de pausa (exceto LOCKED)
      if (
        ev.status !== "LOCKED" &&
        Math.random() < P_LEAVE_PAUSE_PER_TICK &&
        ramais.get(ext)?.phase === "available"
      ) {
        delete seed.eventStatus[ext];
        pausesRemoved.push(ext);
        seed.idlesAgents[ext] = 0;
        idleUpdate[ext] = 0;
        anyIdleChanged = true;
      }
    }

    // Chance de novos agentes entrarem em pausa
    for (const st of ramais.values()) {
      if (st.phase !== "available") continue;
      if (seed.eventStatus[st.ext]) continue; // já em pausa
      if (seed.dndExtensions.includes(Number(st.ext))) continue;
      if (Math.random() < P_ENTER_PAUSE_PER_TICK) {
        const p = pickPause();
        const ev: AgentEventStatus = {
          extension: st.ext,
          name: `Pausa ${p.name}`,
          status: "ABERTO",
          eventTime: 0,
          eventLate: 0,
          eventLimit: p.limit,
          delay: 0,
          start: isoNow(0),
          isLogin: false,
        };
        seed.eventStatus[st.ext] = ev;
        pausesAdded.push({ ...ev });
      }
    }

    // ─── DND toggle aleatório ─────────────────────────────────────────
    if (Math.random() < P_TOGGLE_DND) {
      const choices = Array.from(ramais.values()).filter(
        (s) => s.phase === "available" && !seed.eventStatus[s.ext],
      );
      if (choices.length > 0) {
        const target = choices[Math.floor(Math.random() * choices.length)];
        const ext = Number(target.ext);
        const idx = seed.dndExtensions.indexOf(ext);
        if (idx >= 0) {
          seed.dndExtensions.splice(idx, 1);
        } else {
          seed.dndExtensions.push(ext);
        }
        onMessage({
          subject: "extensions-dnd",
          content: [...seed.dndExtensions],
        });
      }
    }

    // ─── Emite snapshots ───────────────────────────────────────────────
    // NOTA: o hook v2 (`useMonitoringPanel`) faz `setExtensionsStatus(content)`
    // sobrescrevendo o estado inteiro — então precisamos emitir o snapshot
    // completo, não só os deltas. O servidor real emite deltas, mas alinhar
    // o reducer é refactor para outro PR.

    if (Object.keys(statusChanges).length > 0) {
      Object.assign(seed.extensionsStatus, statusChanges);
      onMessage({
        subject: "extensions-status",
        content: { ...seed.extensionsStatus },
      });
    }

    if (callChanges.size > 0) {
      // Atualiza o seed em memória
      for (const [ext, value] of callChanges) {
        if (value === null || Object.keys(value).length === 0) {
          delete (seed.extensionsCalls as Record<string, unknown>)[ext];
        } else {
          (seed.extensionsCalls as Record<string, unknown>)[ext] = value;
        }
      }
      onMessage({
        subject: "extensions-calls",
        content: { ...(seed.extensionsCalls as Record<string, unknown>) },
      });
    }

    if (anyIdleChanged && Object.keys(idleUpdate).length > 0) {
      // Snapshot completo do idle
      onMessage({
        subject: "agents-idle",
        content: { ...seed.idlesAgents },
      });
    }

    for (const ev of pausesAdded) {
      onMessage({ subject: "agent-event-added", content: ev });
    }
    for (const ev of pausesUpdated) {
      onMessage({ subject: "agent-event-update", content: ev });
    }
    for (const ext of pausesRemoved) {
      onMessage({ subject: "agent-event-removed", content: Number(ext) });
    }
  }

  // ─── Helpers ────────────────────────────────────────────────────────
  function startCall(st: RamalState): void {
    const incoming = Math.random() < P_INCOMING;
    const uniqueid = nextUniqueid();
    st.phase = "ringing";
    st.phaseElapsed = 0;
    st.call = {
      uniqueid,
      status_id: incoming ? "5" : "4",
      duration: 0,
      calleridnum: randomCallerId(),
      incoming,
      channel: randomChannel(st.ext),
      linkedid: uniqueid,
      ringing: true,
    };
  }

  function endCall(st: RamalState): void {
    st.phase = "available";
    st.phaseElapsed = 0;
    st.call = undefined;
  }

  return () => {
    stopped = true;
    clearTimeout(initTimer);
    clearInterval(tickTimer);
  };
}
