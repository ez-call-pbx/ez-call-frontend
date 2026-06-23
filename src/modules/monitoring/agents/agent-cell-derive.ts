/**
 * agent-cell-derive
 *
 * Espelha a cascata do ez-call-front (Agents/Extension.js lines 49-57) para
 * decidir o que cada linha mostra nas colunas "Tempo" e "Número":
 *
 *   1) Em chamada (calls)    → tempo = sec2time(call.duration), número = call.calleridnum
 *   2) Em pausa (event)      → tempo = sec2time(eventTime ou delay se LOCKED), número = ""
 *   3) Ocioso (idle)         → tempo = sec2time(idle), número = ""
 *   4) Disponível/Indisp.    → tempo = "", número = ""
 *
 * `eventTime` e `idle` são incrementados client-side via `useLiveTick` —
 * cálculo é `(now - eventStart)/1000` (ou similar p/ idle).
 *
 * @module modules/monitoring/agents/agent-cell-derive
 */

import type { AgentEventStatus } from "@/types/monitoring";

interface CallObj {
  duration?: number;
  calleridnum?: string;
  status_id?: string;
  incoming?: boolean;
}

/** Lê o primeiro call object do mapa `extensionsCalls[ext]`. */
export function readFirstCall(calls: unknown): CallObj | null {
  if (!calls || typeof calls !== "object") return null;
  // Shape canônico: { uniqueid: callObj }
  const candidate = calls as Record<string, unknown> | CallObj;
  if (typeof (candidate as CallObj).status_id === "string") {
    return candidate as CallObj;
  }
  for (const v of Object.values(candidate)) {
    if (v && typeof v === "object") {
      return v as CallObj;
    }
  }
  return null;
}

export type CellMode = "call" | "pause" | "idle" | "none";

export interface CellState {
  mode: CellMode;
  /** Segundos a exibir (já calculado, pronto para `sec2time`). */
  seconds: number;
  /** Número (calleridnum) — só preenchido em mode="call". */
  number: string;
  /** Direção: "R" recebida ou "O" originada — só em mode="call". */
  direction: "R" | "O" | null;
}

/**
 * Calcula a duração da pausa em segundos a partir do servidor.
 * Espelha `calculateEventDuration` do ez-call-front:
 *   duration = floor((now - start) / 1000)
 *   se LATE ou LOCKED: subtrai eventLate (tempo desde início, não excedido)
 *
 * Para LOCKED, ez-call-front mostra `delay` em vez de `eventTime` — replicamos.
 */
function pauseSeconds(event: AgentEventStatus, nowMs: number): number {
  if (event.status === "LOCKED") {
    return event.delay ?? 0;
  }
  const startMs = new Date(event.start).getTime();
  if (!Number.isFinite(startMs)) {
    return event.eventTime ?? 0;
  }
  let secs = Math.floor((nowMs - startMs) / 1000);
  if (event.status === "LATE") {
    secs -= event.eventLate ?? 0;
  }
  return Math.max(0, secs);
}

interface DeriveInput {
  calls: unknown; // extensionsCalls[ext]
  event: AgentEventStatus | undefined;
  idle: number | undefined; // seconds reportados pelo servidor (idlesAgents[ext])
  /** Timestamp inicial do client-side tick (ms) — para incrementar `idle`. */
  idleAnchorMs?: number;
  nowMs: number;
  logged: boolean;
}

export function deriveCellState(input: DeriveInput): CellState {
  const { calls, event, idle, logged, nowMs, idleAnchorMs } = input;

  // 1) Call ativa prevalece — independente do flag `logged`.
  // O legado e o painel de Filas precisam ver a call mesmo quando o
  // ramal não está "logado" (ramais administrativos em /queues não
  // aparecem em loggedExtensions, mas podem estar em chamada).
  const call = readFirstCall(calls);
  if (call && typeof call.duration === "number") {
    const direction: "R" | "O" =
      call.incoming === false || call.status_id === "4" ? "O" : "R";
    return {
      mode: "call",
      seconds: call.duration,
      number: call.calleridnum ?? "",
      direction,
    };
  }

  // 2) Em pausa — só faz sentido se há agente logado vinculado ao ramal.
  if (logged && event) {
    return {
      mode: "pause",
      seconds: pauseSeconds(event, nowMs),
      number: "",
      direction: null,
    };
  }

  // 3) Ocioso (só se logged e sem call/pause)
  if (logged && typeof idle === "number" && idle > 0) {
    const anchor = idleAnchorMs ?? nowMs;
    const tickedSecs = idle + Math.floor((nowMs - anchor) / 1000);
    return {
      mode: "idle",
      seconds: Math.max(0, tickedSecs),
      number: "",
      direction: null,
    };
  }

  // 4) Nada a mostrar
  return { mode: "none", seconds: 0, number: "", direction: null };
}
