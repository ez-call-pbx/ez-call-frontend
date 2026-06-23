/**
 * Tipos dos relatórios — fiéis ao backend Slim (`ez-call-api`).
 *
 * Os tipos de chamada vêm de `App\Model\Constants.php`:
 *   INCOMING           → "Entrada"
 *   OUTGOING           → "Saída"
 *   ANSWEREDINQUEUE    → "Entrada (Fila)"
 *   ABANDONEDINQUEUE   → "Abandonada (Fila)"
 *   ABANDONEDINIVR     → "Abandonada (URA)" — abandonou na URA, sem desfecho (NO ANSWER, sem gravação)
 *   INTERNALIN         → "Interna (Entrada)"
 *   INTERNALOUT        → "Interna (Saída)"
 *   TOTAL              → "Total" (linha agregadora — só aparece em sintéticos)
 */

export type CallType =
  | "INCOMING"
  | "OUTGOING"
  | "ANSWEREDINQUEUE"
  | "ABANDONEDINQUEUE"
  | "ABANDONEDINIVR"
  | "INTERNALIN"
  | "INTERNALOUT"
  | "TRANSFER"
  | "ABANDONED";

/** Tipo no sintético inclui o agregador `TOTAL`. */
export type SyntheticCallType = CallType | "TOTAL";

export type Disposition =
  | "ANSWERED"
  | "NO ANSWER"
  | "BUSY"
  | "FAILED"
  | "CONGESTION"
  | "ABANDONED";

// ─── Analítico: lista de chamadas (PBX e CC) ───────────────────────────────

export interface PbxAnalyticRow {
  calldate: string;
  type: CallType;
  extension: string;
  name: string;
  department_name?: string;
  dst: string;
  queue_id?: string;
  queue_name?: string;
  duration: number;
  billsec: number;
  disposition: Disposition;
  uniqueid: string;
  linkedid: string;
}

export interface CcAnalyticRow {
  calldate: string;
  type: CallType;
  extension: string;
  agent_name: string;
  project_name: string;
  dst: string;
  queue_id?: string;
  queue_name?: string;
  duration: number;
  billsec: number;
  disposition: Disposition;
  uniqueid: string;
  linkedid: string;
}

// ─── Sintético: agrupamento por ramal + tipo + período ─────────────────────
//
// Para cada ramal, várias linhas (uma por type) + linha extra com type=TOTAL
// somando tudo daquele ramal — exatamente como o backend devolve.

export interface PbxSyntheticRow {
  type: SyntheticCallType;
  start_date: string;
  end_date: string;
  extension: string;
  name: string;
  call_total: number;
  call_answered: number;
  ringing: number;
  billsec: number;
  duration: number;
  tma: number;
}

export interface CcSyntheticRow {
  type: SyntheticCallType;
  start_date: string;
  end_date: string;
  extension: string;
  agent_name: string;
  call_total: number;
  call_answered: number;
  ringing: number;
  billsec: number;
  duration: number;
  tma: number;
  login_time: number;
  free_time: number;
  pause_time_productive: number;
  pause_time_unproductive: number;
  pause_time: number;
  logged_occupation_logged: number;
  logged_occupation_productive: number;
  tmo: number;
}

// ─── Operacional (jornada por agente) ───────────────────────────────────────
// Lê report_agent_journey (jornada completa) + LEFT JOIN chamadas p/ índices.
// row_type: 'DAY' (linha-dia) | 'TOTAL' (subtotal/agente no daily; linha única no consolidado).
export interface CcOperationalRow {
  row_type: "DAY" | "TOTAL";
  agent_id: number;
  extension: string;
  agent_name: string;
  project_name: string | null;
  event_date: string | null; // YYYY-MM-DD nas linhas-dia; null no subtotal/consolidado
  login_time: number;
  free_time: number;
  pause_time: number;
  pause_time_productive: number;
  pause_time_unproductive: number;
  logged_occupation_logged: number | null;
  logged_occupation_productive: number | null; // null em dia login-only sem pausa produtiva (÷0)
  tma: number | null; // null quando 0 chamadas (login-only)
  tmo: number | null;
}

// ─── Pausas (eventos) ──────────────────────────────────────────────────────

export interface PauseReportRow {
  id: string;
  extension: string;
  agent_name: string;
  start: string;
  end: string;
  duration: number;
  pause_name: string;
  status: string;
  pause_type: "PRODUTIVO" | "IMPRODUTIVO";
  project_name: string;
}

// ─── Desbloqueios (eventos) ────────────────────────────────────────────────

export interface UnlockReportRow {
  id: string;
  extension: string;
  agent_name: string;
  pause_name: string;
  agent_project: string;
  date: string; // instante do desbloqueio
  pause_start: string;
  supervisor_name: string;
  reason: string;
  // ── Métricas de bloqueio (computadas no backend) ──
  total_seconds: number; // pausa: duração real; login: atraso na entrada
  exceeded_seconds: number; // além de (limite+tolerância)
  allowed_seconds: number; // limite+tolerância
  limit_seconds: number;
  tolerance_seconds: number;
  locked_at: string; // instante em que cruzou o limiar de bloqueio
  is_login: boolean;
}
