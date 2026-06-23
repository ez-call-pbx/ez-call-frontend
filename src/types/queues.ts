export interface Queue {
  extension: string;
  descr: string;
  strategy?: string;
  timeout?: number;
  active?: boolean;
  members_count?: number;
  /** Fila sintética de suporte do discador (`9000*`), gerida pela campanha. */
  is_dialer?: boolean;
  /** Nome da campanha dona da fila (quando `is_dialer`). */
  campaign_name?: string | null;
  /**
   * Mapa de keywords editáveis (strategy, timeout, wrapuptime, maxlen,
   * servicelevel, joinempty, leavewhenempty, ringinuse, autopause). Vem
   * apenas no GET /queues/show/{ext}/ — usado pelo form de edição.
   * Valores chegam como string (AMI/MySQL); converter para number quando
   * for numérico.
   */
  settings?: Record<string, string>;
}

export interface QueueMember {
  extension: string;
  name: string;
  /**
   * Asterisk device state (vide `Func_DEVICE_STATE`):
   *   0=Unknown · 1=Not in use · 2=In use · 3=Busy · 4=Invalid
   *   5=Unavailable · 6=Ringing · 7=Ring+InUse · 8=On hold
   *
   * Sozinho NÃO descreve disponibilidade na fila — combine com `paused`.
   * Regra canônica do EzCall (queueAvailableMembers):
   *   disponível ⇔ !paused && !incall && status==1
   */
  status: number;
  /** AMI devolve string "0"/"1" — normalizar p/ boolean ou number ao usar. */
  incall: boolean | string | number;
  /** AMI devolve number/string. 1 = membro pausado. */
  paused?: boolean | string | number;
  /** Tag livre do pause/logout. EzCall usa `LOGOUT-*` p/ deslogado, outras strings p/ pausa nomeada. */
  pausedreason?: string | null;
}

export interface QueueOption {
  value: string;
  label: string;
  /** Fila sintética de suporte do discador (`9000*`). */
  is_dialer?: boolean;
  /** Nome da campanha dona da fila (quando `is_dialer`). */
  campaign_name?: string | null;
}

/** Granularidade da série temporal de SLA. */
export type SlaTimeseriesBucket = "day" | "week" | "month";

/** 1 ponto da série temporal — todas as métricas para um bucket. */
export interface SlaTimeseriesPoint {
  /** Identificador do bucket em formato `YYYY-MM-DD`. Para `week`, é a segunda-feira; para `month`, o dia 1. */
  bucket: string;
  total_calls: number;
  total_answered: number;
  total_abandoned: number;
  per_abandon_upto_20: number;
  per_abandon_upto_30: number;
  per_abandon: number;
  sla: number;
}

export interface SlaTimeseriesResponse {
  queue: { id: string; name: string | null };
  bucket: SlaTimeseriesBucket;
  range: { start_date: string; end_date: string };
  data: SlaTimeseriesPoint[];
}

export interface SlaReport {
  queue_id: string;
  queue_name: string;
  start_date: string;
  end_date: string;
  total_calls_in_queue: number;
  total_answered_in_queue: number;
  answered_upto_10: number;
  answered_upto_20: number;
  answered_upto_30: number;
  answered_upto_40: number;
  answered_upto_50: number;
  answered_upto_60: number;
  answered_above_60: number;
  total_abandoned_in_queue: number;
  abandoned_upto_10: number;
  abandoned_upto_20: number;
  abandoned_upto_30: number;
  abandoned_upto_40: number;
  abandoned_upto_50: number;
  abandoned_upto_60: number;
  abandoned_above_60: number;
  per_abandon_upto_20: number;
  per_abandon_upto_30: number;
  per_abandon: number;
  sla: number;
}

export interface QueuesDashboard {
  total_queues: number;
  calls_today: number;
  calls_chart: Array<{
    hour: string;
    total: number;
    answered: number;
    abandoned: number;
  }>;
  stacked_data: Array<{ queue: string; answered: number; abandoned: number }>;
}

/** Faixas de distribuição (SLA) — atendidas/abandonadas por banda de espera. */
export interface QueueSlaDistributionBands {
  upto_10: number;
  upto_20: number;
  upto_30: number;
  upto_40: number;
  upto_50: number;
  upto_60: number;
  above_60: number;
}

/** GET /queues/{extension}/summary/overview */
export interface QueueSummaryOverview {
  queue: { extension: string; name: string | null; members_count: number };
  date: string;
  status_now: {
    waiting: number;
    members_total: number;
    members_available: number;
    members_on_pause: number;
    members_in_call: number;
  };
  offered: number;
  answered: number;
  abandoned: number;
  abandonment_rate: number;
  tma_sec: number;
  avg_wait_sec: number;
  avg_abandon_sec: number;
  sla: {
    threshold_sec: number;
    answered_within: number;
    service_level_pct: number;
  };
  distribution: {
    answered: QueueSlaDistributionBands;
    abandoned: QueueSlaDistributionBands;
  };
}

/** GET /queues/{extension}/summary/live */
export interface QueueLiveEntry {
  calleridnum: string | null;
  calleridname: string | null;
  position: string | number | null;
  wait: string | number | null;
}
export interface QueueLiveMember {
  extension: string | null;
  name: string | null;
  status: number | null;
  paused: boolean;
  incall: boolean;
  live_status: string;
}
export interface QueueLiveResponse {
  waiting: number;
  entries: QueueLiveEntry[];
  members: QueueLiveMember[];
}

/** GET /queues/{extension}/summary/members */
export interface QueueMemberRow {
  extension: string;
  name: string | null;
  link: string;
  answered: number;
  tma_sec: number;
  billsec_sum: number;
  live_status: string;
}
export interface QueueMembersResponse {
  date: string;
  members: QueueMemberRow[];
}

/** GET /queues/{extension}/summary/calls/hourly */
export interface QueueHourlyPoint {
  hour: string;
  offered: number;
  answered: number;
  abandoned: number;
}

/** GET /queues/{extension}/summary/historic/* */
export interface QueueHistoricRow {
  period_date?: string;
  week_start_date?: string;
  week_end_date?: string;
  offered: number | string;
  answered: number | string;
  abandoned: number | string;
  abandonment_rate: number | string;
  service_level_pct: number | string;
}
export interface QueueHistoricResponse {
  data: QueueHistoricRow[];
  days?: number;
}
