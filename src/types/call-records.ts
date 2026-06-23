export interface CallRecord {
  linkedid: string;
  uniqueid: string;
  calldate: string;
  extension: string;
  name: string;
  dst: string;
  duration: number;
  billsec: number;
  disposition: "ANSWERED" | "NO ANSWER" | "BUSY" | "FAILED";
  queue_id?: string;
  queue_name?: string;
  /**
   * Enriquecimento de exibição do backend (Slice 2C, /call/reports/*):
   * `is_dialer` marca a chamada como originada/recebida pelo discador
   * (casada por uniqueid/linkedid em dialer_campaign_call_attempts);
   * `campaign_name` é o nome da campanha quando identificada.
   */
  is_dialer?: boolean;
  campaign_name?: string | null;
  /**
   * Tipo da chamada. Em "Recebidas" (UNION de /call/reports/incoming) a API
   * pode mandar `ABANDONEDINIVR` (abandono na URA) — essas NÃO têm gravação,
   * então os botões de áudio são desabilitados na tabela.
   */
  type?: "INCOMING" | "OUTGOING" | "ABANDONEDINIVR";
  recordingfile?: string;
}

export interface CallRecordsDashboard {
  total_incoming: number;
  total_outgoing: number;
  total_internal: number;
  answered_rate: number;
  calls_chart: Array<{ hour: string; incoming: number; outgoing: number }>;
  overview: Array<{ type: string; count: number }>;
}

/**
 * Shape bruto do endpoint `GET /dashboards/record/`. Os 4 volumes são mapas
 * Redis-nested 3-níveis (`{id: {timestamp: {callType: totals}}}`).
 *
 * `ivr_volume` = chamadas abandonadas na URA (ABANDONEDINIVR), system-wide
 * (sem dimensão projeto/departamento/fila). O backend re-aninha sob o id
 * sintético `'ivr'` e a chave `'INCOMING'` com `total_answered_calls=0` →
 * conta como recebida + não-atendida na visão dimension-agnostic de Registros.
 * Mesma forma de `queues_volume`.
 */
export interface CallRecordsDashboardRaw {
  projects_volume?: import("@/lib/dashboard-shape").NestedStats;
  departments_volume?: import("@/lib/dashboard-shape").NestedStats;
  queues_volume?: import("@/lib/dashboard-shape").NestedStats;
  ivr_volume?: import("@/lib/dashboard-shape").NestedStats;
}
