/**
 * Mock Monitoring — Seed inicial
 *
 * Gera o seed do WebSocket para o modo apresentação:
 *  - `buildPanelSeed()`  → painel de Agentes (/monitoring-panel)
 *  - `buildQueuesSeed()` → painel de Filas (/queues), derivado do
 *    QUEUE_MEMBER_MAP (fonte única do roster HTTP).
 *
 * @module lib/presentation/monitoring-ws/seed
 */

import type { AgentEventStatus, WaitingEntry } from "@/types/monitoring";
import { QUEUE_MEMBER_MAP } from "@/lib/presentation/factories/queue-members";
import { isoNow, nextUniqueid, randomCallerId } from "./_shared";

export interface PanelInitializeSeed {
  loggedExtensions: number[];
  eventStatus: Record<string, AgentEventStatus>;
  idlesAgents: Record<string, number>;
  dndExtensions: number[];
  extensionsStatus: Record<string, string>;
  extensionsCalls: Record<string, unknown>;
  unlockedRequests: number[];
}


export function buildPanelSeed(): PanelInitializeSeed {
  // 15 agentes logados: extensions 1001-1015
  const logged = Array.from({ length: 15 }, (_, i) => 1001 + i);
  const eventStatus: Record<string, AgentEventStatus> = {};

  // 1003 — pausa Almoço (improdutiva), há 7min30s, limite 60min
  eventStatus["1003"] = {
    extension: "1003",
    name: "Almoço",
    status: "ABERTO",
    eventTime: 450,
    eventLate: 0,
    eventLimit: 3600,
    delay: 0,
    start: isoNow(-450),
    isLogin: false,
    isProductive: false,
  };

  // 1006 — pausa Reunião (produtiva), há 12min, limite 30min
  eventStatus["1006"] = {
    extension: "1006",
    name: "Reunião",
    status: "ABERTO",
    eventTime: 720,
    eventLate: 0,
    eventLimit: 1800,
    delay: 0,
    start: isoNow(-720),
    isLogin: false,
    isProductive: true,
  };

  // 1009 — pausa Banheiro (improdutiva), está LATE
  eventStatus["1009"] = {
    extension: "1009",
    name: "Banheiro",
    status: "LATE",
    eventTime: 720,
    eventLate: 120,
    eventLimit: 600,
    delay: 120,
    start: isoNow(-720),
    isLogin: false,
    isProductive: false,
  };

  // 1012 — pausa Particular, LOCKED
  eventStatus["1012"] = {
    extension: "1012",
    name: "Particular",
    status: "LOCKED",
    eventTime: 1200,
    eventLate: 600,
    eventLimit: 600,
    delay: 600,
    start: isoNow(-1200),
    isLogin: false,
    isProductive: false,
  };

  const idlesAgents: Record<string, number> = {
    "1001": 134,
    "1002": 62,
    "1007": 14,
    "1010": 320,
  };

  // Códigos SIP do device (extensionStatusInfo do ez-call-front):
  //   0=Disponível, 1=Em Ligação, 4=Indisponível, 8=Recebendo, 9=Originando
  // Cada chamada ativa também precisa de uma entrada em `extensionsCalls`
  // com `status_id` (callStatusInfo): "4"=Originando, "5"=Recebendo, "6"=Em ligação.
  const extensionsStatus: Record<string, string> = {
    "1001": "0",
    "1002": "0",
    "1003": "0",
    "1004": "1", // Em ligação (call status_id="6")
    "1005": "8", // Recebendo (call status_id="5")
    "1006": "0",
    "1007": "0",
    "1008": "1", // Em ligação
    "1009": "0",
    "1010": "0",
    "1011": "0",
    "1012": "0",
    "1013": "0",
    "1014": "0",
    "1015": "0",
  };

  // Shape do `extensions-calls`: { ext: { uniqueid: callObj } }.
  // mock-panel.ts normaliza esse shape no initialize.
  const extensionsCalls: Record<string, unknown> = {
    "1004": {
      status_id: "6",
      duration: 95,
      calleridnum: "11999998888",
      uniqueid: `${Math.floor(Date.now() / 1000) - 95}.00001`,
      startedAt: isoNow(-95),
    },
    "1005": {
      status_id: "5",
      duration: 4,
      calleridnum: "11988887777",
      uniqueid: `${Math.floor(Date.now() / 1000) - 4}.00002`,
      startedAt: isoNow(-4),
    },
    "1008": {
      status_id: "6",
      duration: 310,
      calleridnum: "11977776666",
      uniqueid: `${Math.floor(Date.now() / 1000) - 310}.00003`,
      startedAt: isoNow(-310),
    },
  };

  return {
    loggedExtensions: logged,
    eventStatus,
    idlesAgents,
    dndExtensions: [1014],
    extensionsStatus,
    extensionsCalls,
    unlockedRequests: [],
  };
}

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
