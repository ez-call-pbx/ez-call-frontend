export interface Project {
  id: string;
  name: string;
  active: boolean;
  agents_count?: number;
  pauses?: string[];
}

export interface Pause {
  id: string;
  name: string;
  description: string;
  type: "PRODUTIVO" | "IMPRODUTIVO";
  limit: number;
  tolerance: number;
  active: boolean;
  projects?: string[];
}

export interface Agent {
  id: string;
  extension: string;
  name: string;
  account_code: string;
  agent_login: string;
  agent_password?: string;
  project_id: string;
  project_name?: string;
  shift: "INTEGRAL" | "MANHA" | "TARDE";
  entry_time: string;
  break1_time: string;
  lunch_time: string;
  break2_time: string;
  exit_time: string;
  login_hour_active: string;
  login_lock_active: string;
  phone1?: string;
  phone2?: string;
  email?: string;
  observation?: string;
  active: boolean;
}

export interface CallCenterDashboard {
  total_agents: number;
  active_agents: number;
  total_projects: number;
  calls_today: number;
  calls_chart: Array<{
    hour: string;
    total: number;
    incoming: number;
    outgoing: number;
  }>;
  projects_overview: Array<{ name: string; agents: number }>;
}

/**
 * Resumo do agente — endpoints /callcenter/agent/summary/{id}/*
 */

export type AgentLiveStatus = "DISPONIVEL" | "EM_PAUSA" | "EM_LIGACAO" | "INDISPONIVEL";

/** Estados ricos do status AO VIVO (endpoint /live-status). Superset do status_now. */
export type AgentLiveState =
  | "DESLOGADO"
  | "DISPONIVEL"
  | "EM_PAUSA"
  | "BLOQUEADO"
  | "EM_LIGACAO"
  | "INDISPONIVEL";

/** Resposta de GET /callcenter/agent/summary/{id}/live-status (só Redis). */
export interface AgentLiveStatusResponse {
  agent_id: number;
  extension: string;
  logged: boolean;
  status: AgentLiveState;
  pause: {
    name: string | null;
    is_productive: boolean;
    status: "ABERTO" | "LATE" | "LOCKED";
    /** "Y-m-d H:i:s" local ou null. */
    start: string | null;
    /** Excedido além do limite, em segundos. */
    delay: number;
    /** Limite da pausa, em segundos. */
    limit: number;
    /** Tolerância, em segundos. */
    tolerance: number;
  } | null;
  /** Estado do device SIP (INUSE/NOT_INUSE/...) ou null. */
  device_state: string | null;
  /**
   * Em DND (Do Not Disturb) no AstDB? ORTOGONAL ao `status` — pode haver DND
   * mesmo com status "DISPONIVEL" (ex.: tabulação imposta pelo dialer, *78).
   */
  dnd: boolean;
  /** Motivo CRU do DND (ex.: "DIALER-TABULATION") ou null. Label via dndReasonLabel(). */
  dnd_reason: string | null;
}

/**
 * Quebra de chamadas por tipo (INCOMING/OUTGOING/INTERNAL) — usado na
 * mini-tabela "Por tipo de chamada" do painel diário.
 */
export interface AgentCallsByType {
  type: "INCOMING" | "OUTGOING" | "INTERNAL";
  total: number;
  answered: number;
  not_answered: number;
  duration_sec: number;
  billsec_sum: number;
  ringing_sec: number;
  tma_sec: number;
}

export interface AgentSummaryOverview {
  agent: {
    id: string;
    name: string;
    extension: string;
    project_id: string;
    /** Nome do projeto — usado no link "Projeto X" do título do resumo. */
    project_name?: string | null;
    shift: Agent["shift"];
    /** "HH:MM:SS" (cru do banco) ou null. */
    entry_time: string | null;
    exit_time: string | null;
    active: boolean;
  };
  status_now: {
    status: AgentLiveStatus;
    pause_type: "PRODUTIVO" | "IMPRODUTIVO" | null;
    pause_name: string | null;
    login_start: string | null;
    pause_start: string | null;
  };
  date: string;
  login_sec: number;
  pause_productive_sec: number;
  pause_unproductive_sec: number;
  pause_total_sec: number;
  free_sec: number;
  /** % do tempo logado dedicado a chamadas (formula sintético: duration/login). */
  occupation_logged_pct: number;
  /** % do tempo produtivo dedicado a chamadas (duration / MAX(duration, pause_prod)). */
  occupation_productive_pct: number;
  /** Tempo médio operacional — duration / call_total. */
  tmo_sec: number;
  /** Turno esperado (segundos) — exit_time − entry_time. 0 se não cadastrado. */
  expected_shift_sec: number;
  /** Aderência ao turno (login_sec / expected_shift_sec, cap 100%). null se sem turno. */
  shift_adherence_pct: number | null;
  calls: {
    total: number;
    answered: number;
    not_answered: number;
    answer_rate: number;
    duration_sec: number;
    billsec_sum: number;
    ringing_sec: number;
    tma_sec: number;
    incoming: { total: number; answered: number };
    internal: { total: number; answered: number };
    outgoing: { total: number; answered: number };
    by_type: {
      incoming: AgentCallsByType;
      outgoing: AgentCallsByType;
      internal: AgentCallsByType;
    };
  };
}

/**
 * Bloqueio do agente — uma linha tanto para `unlocks` resolvidos quanto para
 * pausas em curso que estouraram limit+tolerance.
 *
 * `kind`:
 *  - `RESOLVED`: já tem unlock (supervisor desbloqueou). `unlocked_at` e
 *    `reason` preenchidos.
 *  - `IN_PROGRESS`: pausa ABERTA estourada. `unlocked_at`/`reason` null.
 */
export interface AgentLock {
  id: string;
  kind: "RESOLVED" | "IN_PROGRESS";
  pause_id: string | null;
  pause_name: string | null;
  pause_type: "PRODUTIVO" | "IMPRODUTIVO" | null;
  pause_start: string;
  unlocked_at: string | null;
  duration_sec: number | null;
  reason: string | null;
  supervisor_id: string | null;
  supervisor_name: string | null;
}

export interface AgentLocksTodayPayload {
  date: string;
  total: number;
  in_progress: number;
  resolved: number;
  data: AgentLock[];
}

export interface AgentLocksTopPause {
  pause_id: string | null;
  pause_name: string | null;
  count: number;
  total_sec: number;
}

export interface AgentLocksHistoric {
  days: number;
  total: number;
  total_locked_sec: number;
  avg_locked_sec: number;
  top_pauses: AgentLocksTopPause[];
}

export interface AgentDailyEvent {
  id: string;
  alias: "LOGIN" | "PAUSA";
  type: "PRODUTIVO" | "IMPRODUTIVO" | null;
  pause_id: string | null;
  pause_name: string | null;
  start: string;
  end: string | null;
  duration: number | null;
  status: "ABERTO" | "FECHADO";
  validated: boolean;
}

export interface AgentDailyEventsPayload {
  date: string;
  data: AgentDailyEvent[];
}

/**
 * Sumário sintético de chamadas — naming canônico do model
 * `App\Model\AsteriskCdr\CdrRecentSynthetic` no backend. Os campos têm
 * prefixo `total_` em vez de `_sum` (≠ `report_synthetic_cc`, que usa
 * `_sum`).
 */
export interface AgentCallsSummary {
  extension?: string;
  total_calls?: number;
  answered_calls?: number;
  unanswered_calls?: number;
  total_call_duration?: number; // SUM(duration)  — wall-clock total
  total_talk_time?: number;     // SUM(billsec)   — em conversação
  total_ring_time?: number;     // SUM(duration - billsec) — chamando
  tma?: number | null;          // AVG(duration)
}

export interface AgentCallsIndex {
  incoming: AgentCallsSummary | null;
  internal: AgentCallsSummary | null;
  outgoing: AgentCallsSummary | null;
}

/**
 * Chamadas agrupadas por hora — `hour` vem como timestamp string
 * (`YYYY-MM-DD HH:00:00`) do backend; aceita number quando consumidor
 * já normalizou.
 */
export interface AgentHourlyCall {
  hour: string | number;
  min_time?: string;
  max_time?: string;
  total_calls?: number;
  answered_calls?: number;
  total_call_duration?: number;
  total_talk_time?: number;
  total_ring_time?: number;
  tma?: number | null;
}

/**
 * Métricas agregadas comuns aos endpoints de histórico (7d/weeks). Espelham
 * o relatório sintético — TMO, tempo livre e índices de ocupação seguem as
 * mesmas fórmulas para coerência cross-view.
 */
interface AgentHistoricAggregates {
  login_time_sum: number;
  pause_time_sum: number;
  pause_time_productive_sum: number;
  pause_time_unproductive_sum: number;
  call_answered_sum: number;
  call_total_sum: number;
  duration_sum: number;
  ringing_sum: number;
  billsec_sum: number;
  tma: number | null;
  free_time_sum: number;
  occupation_logged_pct: number;
  occupation_productive_pct: number;
  tmo_sec: number;
}

export interface AgentHistoricDay extends AgentHistoricAggregates {
  period_date: string;
  extension: string;
}

export interface AgentHistoricWeek extends AgentHistoricAggregates {
  week_start_date: string;
  week_end_date: string;
}

export interface AgentHistoricResponse<T> {
  data: T[];
  /** Echo do parâmetro `{days}` na rota /historic/weeks/{days}. */
  days?: number;
}

/** Rollup de status dos agentes do projeto (status_now). */
export interface ProjectSummaryStatusNow {
  agents_total: number;
  logged: number;
  available: number;
  on_pause: number;
  offline: number;
}

/** GET /callcenter/projects/{id}/summary/overview */
export interface ProjectSummaryOverview {
  project: {
    id: number;
    name: string | null;
    active: boolean;
    agents_count: number;
  };
  status_now: ProjectSummaryStatusNow;
  date: string;
  login_sec: number;
  pause_productive_sec: number;
  pause_unproductive_sec: number;
  pause_total_sec: number;
  free_sec: number;
  occupation_logged_pct: number;
  occupation_productive_pct: number;
  tmo_sec: number;
  calls: AgentSummaryOverview["calls"];
}

/** Linha do ranking de agentes do projeto. */
export interface ProjectMemberRow {
  id: string;
  name: string | null;
  extension: string;
  link: string;
  total: number;
  answered: number;
  not_answered: number;
  answer_rate: number;
  tma_sec: number;
  billsec_sum: number;
  live_status: "DISPONIVEL" | "EM_PAUSA" | "INDISPONIVEL";
}

export interface ProjectMembersResponse {
  date: string;
  members: ProjectMemberRow[];
}

/** Bloqueio do projeto = AgentLock + identidade do agente. */
export interface ProjectLock extends AgentLock {
  agent_id: number;
  agent_name: string | null;
}

export interface ProjectLocksTodayPayload {
  date: string;
  total: number;
  in_progress: number;
  resolved: number;
  data: ProjectLock[];
}
