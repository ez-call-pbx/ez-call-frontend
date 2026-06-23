export interface Department {
  id: string;
  name: string;
  active: boolean;
  extensions_count?: number;
}

export interface Extension {
  extension: string;
  name: string;
  password?: string;
  account_code: string;
  department_id: string;
  department_name?: string;
  phone1?: string;
  phone2?: string;
  email?: string;
  skype?: string;
}

export interface PbxDashboard {
  total_extensions: number;
  active_extensions: number;
  total_departments: number;
  calls_today: number;
  calls_chart: Array<{
    hour: string;
    total: number;
    incoming: number;
    outgoing: number;
  }>;
  departments_overview: Array<{ name: string; extensions: number }>;
}

// ─── Resumo do Ramal (PBX extension summary) ────────────────────────────────
// Espelho enxuto do Resumo do Operador: só dados de chamada (sem
// jornada/pausa/ocupação). Status atual = device state (AMI), não status de
// agente. Histórico via report_synthetic (só-chamada).

/** Estado do dispositivo (AMI). `UNKNOWN` quando a AMI falha (degradação graciosa). */
export type ExtensionDeviceState =
  | "NOT_INUSE"
  | "INUSE"
  | "UNAVAILABLE"
  | "UNKNOWN";

/**
 * Quebra de chamadas por tipo — mesmo shape do bloco `by_type` do resumo do
 * operador (a query de chamadas é compartilhada: `CallSummaryQuery`).
 */
export interface ExtensionCallsByType {
  type: "INCOMING" | "OUTGOING" | "INTERNAL";
  total: number;
  answered: number;
  not_answered: number;
  duration_sec: number;
  billsec_sum: number;
  ringing_sec: number;
  tma_sec: number;
}

/** Bloco `calls` do dia — idêntico ao do resumo do operador. */
export interface ExtensionCallsBlock {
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
    incoming: ExtensionCallsByType;
    outgoing: ExtensionCallsByType;
    internal: ExtensionCallsByType;
  };
}

export interface ExtensionSummaryOverview {
  extension: {
    extension: string;
    name: string | null;
    department_id: string | null;
    department_name: string | null;
  };
  status_now: {
    device_state: ExtensionDeviceState;
  };
  date: string;
  calls: ExtensionCallsBlock;
}

/** Chamadas agrupadas por hora — mesmo shape do resumo do operador. */
export interface ExtensionHourlyCall {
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
 * Agregados de histórico do ramal (`report_synthetic`, só-chamada). Subconjunto
 * do histórico do operador — SEM login/pausa/ocupação/TMO. O backend devolve os
 * agregados como string (alias de SQL); normalizar com `Number()` no consumo.
 */
interface ExtensionHistoricAggregates {
  call_answered_sum: number | string;
  call_total_sum: number | string;
  duration_sum: number | string;
  ringing_sum: number | string;
  billsec_sum: number | string;
  tma: number | string | null;
}

export interface ExtensionHistoricDay extends ExtensionHistoricAggregates {
  period_date: string;
  extension: string;
}

export interface ExtensionHistoricWeek extends ExtensionHistoricAggregates {
  week_start_date: string;
  week_end_date: string;
}

export interface ExtensionHistoricResponse<T> {
  data: T[];
  /** Echo do parâmetro `{days}` na rota /historic/weeks/{days}. */
  days?: number;
}

// ─── Resumo de Departamento (PBX department summary) ────────────────────────
// Espelha o Resumo do Ramal mas agrega todos os ramais do departamento.
// O bloco `calls` é idêntico ao do ramal (reusa ExtensionCallsBlock).

/** Roll-up de device-state dos ramais do departamento. */
export interface DepartmentStatusNow {
  extensions_total: number;
  in_use: number;
  not_in_use: number;
  unavailable: number;
  unknown: number;
}

/** GET /pbx/departments/{id}/summary/overview */
export interface DepartmentSummaryOverview {
  department: {
    id: number;
    name: string | null;
    active: boolean;
    extensions_count: number;
  };
  status_now: DepartmentStatusNow;
  date: string;
  calls: ExtensionCallsBlock;
}

/** Linha do ranking de ramais do departamento. */
export interface DepartmentMemberRow {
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
  live_status: ExtensionDeviceState;
}

export interface DepartmentMembersResponse {
  date: string;
  members: DepartmentMemberRow[];
}
