/**
 * Tipos da Saúde do Processamento (dashboard admin em Configurações).
 * @module types/processing
 */

export interface ProcessingPipelineHealth {
  last_run_at: string | null;
  last_run_status: "OK" | "NOOP" | "ERROR" | null;
  last_success_at: string | null;
  last_changed: number | null;
  consecutive_failures: number;
  lag?: number | null;
  stale?: boolean;
  last_error?: string | null;
  last_error_at?: string | null;
}

export interface ProcessingStatus {
  reachable: boolean;
  error?: string;
  pipelines?: {
    tick: ProcessingPipelineHealth | null;
    nightly: ProcessingPipelineHealth | null;
    recreate: ProcessingPipelineHealth | null;
  };
  recentErrors?: Array<{
    id?: number;
    pipeline: string;
    occurred_at: string;
    date_scope: string | null;
    stage: string | null;
    message: string | null;
    /** Derivado no /status: erro superado por recuperação posterior (vira rastro). */
    resolved?: boolean;
  }>;
  needsAttention?: Array<{
    pipeline: string;
    reason: string;
    consecutive_failures: number;
    last_error: string | null;
  }>;
}

export interface ProcessingSummaryPoint {
  date: string;
  incoming: number;
  outgoing: number;
  answered_in_queue: number;
  abandoned_in_queue: number;
  internal_incoming: number;
  internal_outgoing: number;
  abandoned_in_ivr: number;
}

export interface ProcessingLogRow {
  date: string;
  /** `live` = dia corrente (ao vivo de call_processed; relatórios ainda não consolidados). */
  status: "processed" | "no_records" | "live";
  incoming: number;
  outgoing: number;
  answered_in_queue: number;
  abandoned_in_queue: number;
  internal_incoming: number;
  internal_outgoing: number;
  abandoned_in_ivr: number;
  analytical_cc: number;
  analytical_pbx: number;
  synthetic_cc: number;
  synthetic_pbx: number;
  sla: number;
}
