/**
 * `/painel-agentes/last-calls/` devolve **agregado por timestamp** do Redis
 * `Stats:$today:*:extension_performance_aggregated:projects:$project:$ext`.
 * Cada timestamp tem múltiplos tipos de chamada (INCOMING, OUTGOING,
 * ANSWEREDINQUEUE, etc.), cada um com 5 contadores.
 *
 * Shape do backend (capturado em runtime):
 * ```json
 * {
 *   "1740395400": {
 *     "OUTGOING":         { "total_calls": 2, "total_answered_calls": 1, ... },
 *     "ANSWEREDINQUEUE":  { "total_calls": 1, ... }
 *   }
 * }
 * ```
 * Note que é objeto, NÃO array. O hook `useLastCalls()` achata para
 * `OperatorCallStats` (agregação total dos tipos relevantes).
 */
export type OperatorCallType =
  | "INCOMING"
  | "OUTGOING"
  | "ANSWEREDINQUEUE"
  | "ABANDONEDINQUEUE"
  | "INTERNALIN"
  | "INTERNALOUT";

export interface OperatorCallStatsBucket {
  total_calls: number;
  total_answered_calls: number;
  total_no_answered_calls: number;
  sum_billsec: number;
  sum_duration: number;
}

export type OperatorLastCallsRaw = Record<
  string, // timestamp em segundos como string
  Partial<Record<OperatorCallType, OperatorCallStatsBucket>>
>;

/**
 * Métricas agregadas do dia consumidas pelo card de "Últimas Chamadas".
 * `tma` é o Tempo Médio de Atendimento em segundos (sum_billsec / total_answered_calls).
 */
export interface OperatorCallStats {
  totalCalls: number;
  answeredCalls: number;
  noAnsweredCalls: number;
  totalBillsec: number;
  totalDuration: number;
  tma: number;
}

/**
 * Ponto de uma série horária do AreaChart "Resumo do dia". Cada hora
 * (00..23) vira um item com contagem de chamadas atendidas e abandonadas
 * naquela faixa, mais o label legível (`HH:00`).
 */
export interface OperatorCallTimeSeriesPoint {
  hour: number;
  label: string;
  answered: number;
  abandoned: number;
}

/**
 * Resumo do dia desagregado em duas perspectivas (entrada/saída) — alimenta
 * os dois cards "Recebidas" e "Originadas". Cada perspectiva tem o stats
 * agregado + a série horária para o AreaChart.
 */
export interface OperatorCallSummary {
  inbound: OperatorCallStats;
  outbound: OperatorCallStats;
  inboundSeries: OperatorCallTimeSeriesPoint[];
  outboundSeries: OperatorCallTimeSeriesPoint[];
  /**
   * Série horária combinada (inbound + outbound) — usada no filtro "Tudo".
   * Somente contagens de volume (answered/abandoned). O TMA do filtro "Tudo"
   * vem do `stats` agregado de `useLastCalls` (billsec/answered combinados),
   * nunca desta série.
   */
  combinedSeries: OperatorCallTimeSeriesPoint[];
}

/**
 * `/painel-agentes/last-events/` devolve linhas direto da tabela `events_daily`.
 * Note que `name` e `isLate` NÃO existem — `name` precisa join com `pauses`
 * (não feito hoje) e `isLate` é derivado em runtime via `pause.limit`. O
 * componente categoriza via `alias` + `type`.
 */
export interface OperatorLastEvent {
  id: number;
  extension: string;
  agent_id: string;
  alias: "LOGIN" | "PAUSA";
  type: "PRODUTIVO" | "IMPRODUTIVO";
  pause_id: number;
  start: string;
  end: string | null;
  duration: number | null;
  status: "ABERTO" | "FECHADO";
  validated?: boolean | number | string;
  parent_id: number | null;
  project_id: number;
}

export type OperatorEventCategory =
  | "LOGIN"
  | "PAUSA_PRODUTIVA"
  | "PAUSA_IMPRODUTIVA";

export interface OperatorDashboardData {
  agent: {
    name: string;
    extension: string;
    project_name: string;
    status: string;
    statusAlias: string;
  };
  today: {
    calls: number;
    talk_time: number;
    avg_talk: number;
    productive_pause: number;
    improductive_pause: number;
    idle_time: number;
  };
  last_calls: OperatorLastCallsRaw;
  last_events: OperatorLastEvent[];
  calls_chart: Array<{ slot: string; incoming: number; outgoing: number }>;
  journey_chart: Array<{ slot: string; status: string }>;
}
