/**
 * Tipos do Discador (frontend admin)
 *
 * Espelha as tabelas `dialer_campaign_*` do banco. Tipos derivados das responses
 * reais do ez-call-api PHP (Slim + Eloquent). Doc canônica do contrato:
 * `ez-call-dialer/docs/DIALER_ADMIN_API_DESIGN.md`.
 *
 * Convenções:
 *   - IDs são number (BIGINT no banco, mas o frontend sempre lida como number).
 *     Listagens via `/list/` continuam com value:string (regra global do projeto).
 *   - Timestamps são strings ISO 8601 (Eloquent serializa via $casts).
 *   - Status enums espelham os varchar(N) do schema. SEM optional onde NOT NULL.
 *   - Campos opcionais marcados com `?` quando NULL é semanticamente válido.
 *
 * @module types/dialer
 */

// Shape de paginação canônica é `ApiListResponse<T>` em `@/types/common`.
// Listagens paginadas devolvem `{ data: T[], pagination: PaginationState }`.

// ── Campaign ──

export type CampaignStatus =
  | "DRAFT"
  | "ACTIVE"
  | "PAUSED"
  | "FINISHED"  // backend distingue FINISHED (terminou naturalmente) de ARCHIVED (arquivado pelo admin)
  | "ARCHIVED";

export interface Campaign {
  id: number;
  project_id: number;
  name: string;
  description: string | null;
  queue_name: string | null;
  integration_url: string | null;
  integration_enabled: boolean;
  status: CampaignStatus;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
  // Eager-loaded em algumas responses (lista pode trazer nome do projeto, settings)
  project_name?: string;
  settings?: CampaignSettings;
  /** Derivado pelo backend (index): true quando a campanha nunca discou (hard-delete liberado). */
  can_delete?: boolean;
  /** Derivado pelo backend (show): nº de leads da campanha. 0 ⇒ não pode ativar (nada a discar). */
  leads_count?: number;
}

// ── Campaign Overview (Escopo B — KPIs ao vivo) ──

/**
 * Payload do `GET /dialer/campaigns/{id}/overview` — combina:
 *   - SQL agregado (leads por status, tabulações hoje, attempts em curso)
 *   - Snapshot Redis do dialer Node (filtrado pela campanha)
 *
 * Se o snapshot Redis estiver indisponível (dialer parado), `live.snapshotAvailable=false`
 * mas o restante segue respondendo (pattern "fail honestly").
 */
export interface CampaignOverview {
  campaign_id: number;
  live: {
    snapshotAvailable: boolean;
    lastTickAt: string | null;
    queueWaiting: number;
    agentsAvailable: number;
    pendingDials: number;
    toDial: number;
    dialed: number;
    callsInProgress: number;
    queueName: string | null;
  };
  leads: {
    total: number;
    by_status: Record<LeadStatus, number>;
    pending_in_queue: number;
    /** % de leads INVALID em relação ao total. */
    invalid_rate: number;
  };
  /** Attempts em DIALING/RINGING/ANSWERED no SQL (dialer_campaign_call_attempts). */
  attempts_in_progress: number;
  tabulations_today: {
    total: number;
    successful: number;
    /** null quando total=0 (evita divisão por zero exibida como "NaN%"). */
    success_rate: number | null;
  };
  /** Volume por hora-do-dia (0–23, esparso), vida toda da campanha — gráfico "Volume por horário". */
  hourly?: { hour: number; dialed: number; answered: number }[];
  /** Resultado por DESFECHO (vida toda) — 6 desfechos fixos; gráfico de barras horizontais. */
  outcomes?: CampaignOverviewOutcome[];
}

/**
 * Um dos 6 DESFECHOS FIXOS do gráfico "Resultado por desfecho" (overview). O backend
 * deriva o desfecho de cada disposition pelas flags (mesma precedência do TabulationService)
 * e soma — labels customizados colapsam aqui. `key` define a cor no front.
 */
export interface CampaignOverviewOutcome {
  /** SUCCESS | CALLBACK | RETRY | FINAL | BLOCKED_PHONE | BLOCKED_LEAD. */
  key: string;
  label: string;
  count: number;
}

// ── Dialer Dashboard (Escopo B Frente B.1 — overview global) ──

/**
 * Payload de `GET /dialer/overview` — síntese de TODAS as campanhas ATIVE/PAUSED
 * + KPIs agregados do dia. Front polla a cada 5s.
 *
 * Quando snapshot Redis indisponível, `global.snapshotAvailable=false` e o
 * `agentsAvailableTotal` fica em 0 (mas o resto, vindo de SQL, segue normal).
 */
export interface DialerDashboardCampaign {
  id: number;
  name: string;
  status: CampaignStatus;
  /** Tipo do discador (Preditivo / Automático / URA). Disponível desde a revisão do /dialer/overview. */
  dialer_type: DialerType;
  queue_name: string | null;
  live: {
    snapshotAvailable: boolean;
    agentsAvailable: number;
    queueWaiting: number;
    callsInProgress: number;
  };
  pending_in_queue: number;
  attempts_in_progress: number;
  today: {
    tabulated: number;
    successful: number;
    success_rate: number | null;
  };
  /** ID da URA (IVR) quando `dialer_type === 'URA'`; null para os demais tipos. */
  ivr_id: number | null;
  /** Série de discagens de hoje (0–23) desta campanha. `dialed` = iniciadas na hora; `answered` = atendidas. */
  hourly: Array<{ hour: number; dialed: number; answered: number }>;
}

export interface DialerDashboard {
  global: {
    snapshotAvailable: boolean;
    lastTickAt: string | null;
    campaignsActive: number;
    campaignsPaused: number;
    agentsAvailableTotal: number;
    callsInProgressTotal: number;
    todayTabulationsTotal: number;
    todayTabulationsSuccess: number;
    todaySuccessRate: number | null;
  };
  campaigns: DialerDashboardCampaign[];
}

// ── Campaign Settings (1:1 com Campaign) ──

export type DialerType = "PREDICTIVE" | "AUTOMATIC" | "URA";

/** Restrição de horário de operação da campanha. Armazenado em settings.schedule. */
export interface CampaignSchedule {
  enabled: boolean;
  days: string[];   // "Monday".."Sunday" (valores do componente Days)
  start: string;    // "HH:MM"
  end: string;      // "HH:MM"
}

/** Config type-specific (hoje só URA usa). Espelha a coluna JSON dialer_campaign_settings.type_config. */
export interface DialerTypeConfig {
  ivr_id?: number | null;
  trunk_prefix?: string | null;
  did?: string | null;
  require_agents?: boolean;
}

export interface CampaignSettings {
  id: number;
  campaign_id: number;
  dialer_type: DialerType;
  aggressiveness_level: number;          // decimal(5,2) — vem como number do PHP
  max_attempts_per_phone: number;
  retry_interval_minutes: number;
  call_timeout_seconds: number;
  wrapup_time_seconds: number;
  max_parallel_calls: number;
  min_available_agents: number;
  pause_all_queues: boolean;
  callbacks_priority: number;
  regular_priority: number;
  type_config?: DialerTypeConfig | null;
  schedule?: CampaignSchedule | null;
}

// ── Agent (vínculo com a campanha) ──

export type CampaignAgentStatus = "ACTIVE" | "PAUSED" | "INACTIVE";

export interface CampaignAgent {
  id: number;
  campaign_id?: number;       // backend omite no payload simplificado do index()
  agent_id: number;
  extension: string;          // copiado de agents.extension no link
  status: CampaignAgentStatus;
  // Hidratado pelo backend (join com agents):
  agent_name?: string | null;
  // Métricas de chamadas do discador, MESCLADAS client-side a partir de
  // /calls/agent-stats (NÃO vêm do endpoint de vínculo). undefined = agente sem chamada.
  metrics?: CampaignAgentMetrics;
}

/**
 * Métricas de chamadas ATENDIDAS de um agente numa campanha. Answered-centric:
 * no discador só a chamada atendida carrega agent_id. Servidas por
 * DialerCampaignCallController::agentStats e mescladas no roster por agent_id.
 */
export interface CampaignAgentMetrics {
  answered: number;
  talk_avg_seconds: number;
  talk_total_seconds: number;
  success: number;
  success_rate: number; // 0..1 — sucessos/atendidas
  last_call_at: string | null;
}

/** Registro de uma chamada atendida (DialerCampaignCallController::agentCalls, paginado). */
export interface AgentCallRecord {
  id: number;
  lead_id: number | null;
  lead_name: string | null;
  lead_document: string | null;
  phone: string | null;
  extension: string | null;
  started_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
  talk_seconds: number;
  status: string;
  disposition_name: string | null;
  disposition_success: number | null;
}

// ── Disposition (tabulação) ──

export interface Disposition {
  id: number;
  campaign_id: number;
  name: string;
  /** Slug derivado do `name` (kebab, sem acento). Somente-leitura: o backend deriva; o front não envia. */
  slug: string;
  description: string | null;
  is_success: boolean;
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
  /** Quando true, leads tabulados assim podem ser reciclados (rediscados) numa nova rodada. */
  is_recyclable?: boolean;
  /** Quando true, o operador pode salvar a tabulação sem preencher os campos obrigatórios da campanha. */
  skip_required_fields?: boolean;
  display_order: number;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
  updated_at: string;
}

// ── Recycling (reciclagem de leads sem-sucesso) ──

/** Um "balde" do preview de reciclagem: desfecho elegível + contagem de leads. */
export interface RecycleBucket {
  /** Chave do desfecho: `disp:<id>` (disposition reciclável) ou status automático (NO_ANSWER/BUSY/CONGESTION). */
  outcome: string;
  label: string;
  leads: number;
}

/** Resposta de `GET /dialer/campaigns/{id}/recycle/preview`. */
export interface RecyclePreview {
  buckets: RecycleBucket[];
  total_eligible: number;
}

/** Uma rodada de reciclagem (histórico) com métricas derivadas. */
export interface RecycleRow {
  id: number;
  criteria: string[] | null;
  leads: number;
  created_at: string;
  phones: number;
  attempts: number;
  by_status: {
    answered: number;
    no_answer: number;
    busy: number;
    failed: number;
  };
  contacted: number;
  /** Fração 0..1 (contacted / leads). Multiplicar por 100 para %. */
  contact_rate: number;
}

// ── Field (campo dinâmico da campanha) ──

export type FieldType =
  | "TEXT"
  | "NUMBER"
  | "DATE"
  | "DATETIME"
  | "BOOLEAN"
  | "EMAIL"
  | "DOCUMENT"
  | "SELECT"
  | "TEXTAREA";
export type FieldSource = "IMPORTED" | "CUSTOM";

export interface Field {
  id: number;
  campaign_id: number;
  field_label: string;
  field_type: FieldType;
  source: FieldSource;
  /** Array de opções; só preenchido quando `field_type === 'SELECT'`. */
  options: string[] | null;
  is_visible_to_agent: boolean;
  is_editable_by_agent: boolean;
  is_required_on_tabulation: boolean;
  field_order: number;
  status: "ACTIVE" | "INACTIVE" | "REMOVED";
  created_at: string;
  updated_at: string;
}

// ── List (mailing list — container de imports) ──

export type ListStatus = "PENDING" | "READY";

export interface DialerList {
  id: number;
  campaign_id: number;
  name: string;
  status: ListStatus;
  /** Soft-delete: preenchido quando o mailing foi arquivado; null = ativo. */
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

// ── Import (upload de mailing) ──

export type ImportStatus =
  | "UPLOADED"
  | "MAPPED"
  | "QUEUED"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export interface Import {
  id: number;
  campaign_id: number;
  list_id: number;
  filename: string;
  file_reference: string | null;
  status: ImportStatus;
  total_rows: number;
  processed_rows: number;
  valid_rows: number;
  invalid_rows: number;
  started_at: string | null;
  finished_at: string | null;
  // Etapa 6.5 — ativação
  activated_at: string | null;
  activated_by: number | null;
  // Flag derivada pelo backend show() — usar para gating do botão "Ativar"
  can_activate?: boolean;
  // Eager-loaded em show():
  columns?: ImportColumn[];
  // Body bruto do mapping (espelha mapping_config JSON)
  mapping_config?: ImportMappingColumn[];
  created_at: string;
  updated_at: string;
}

/** Item da listagem de mailings: a lista + o import mais recente (ou null). */
/**
 * Métricas agregadas de um mailing (listsIndex) — comparáveis entre listas.
 * Taxas vêm em 0..1 (o front formata como %). "contatado" = attempt com
 * answered_at; "trabalhado" = leads terminais (concluído + esgotado).
 */
export interface MailingMetrics {
  total: number;
  dialed: number;
  pending: number;
  worked: number;
  completed: number;
  exhausted: number;
  contacted: number;
  attempts: number;
  contact_rate: number; // 0..1 — contatados/discados
  progress_rate: number; // 0..1 — trabalhados/total
  attempts_per_lead: number;
  talk_avg_seconds: number;
}

export interface MailingListItem extends DialerList {
  import: Import | null;
  /** Derivada pelo backend: true quando o mailing nunca discou (hard-delete liberado). */
  can_delete: boolean;
  /** Contagem de leads da lista (do listsIndex) — usada quando não há import. */
  lead_count?: number;
  /** Métricas agregadas (taxa de contato, progresso, desfecho, esforço). */
  metrics?: MailingMetrics;
}

// ── Import Preview (response do GET /imports/{id}/preview) ──

export interface ImportPreview {
  import_id: number;
  columns: string[];
  rows: Record<string, string>[];
  total_rows: number;
}

// ── Import Column (linha de mapeamento gravada após PUT /mapping) ──

export type MappedAs =
  | "NAME"
  | "DOCUMENT"
  | "EMAIL"
  | "PHONE"
  | "EXTERNAL_REFERENCE"
  | "CUSTOM_FIELD"
  | "IGNORE";

export interface ImportColumn {
  id: number;
  import_id: number;
  original_column_name: string;
  mapped_as: MappedAs;
  mapped_field_id: number | null;
  phone_priority: number | null;
  is_required: boolean;
  column_order: number;
}

// ── Mapping Config (payload enviado no PUT /imports/{id}/mapping) ──

export interface ImportMappingColumn {
  original: string;
  mapped_as: MappedAs;
  phone_priority?: number;
  field_id?: number;
  is_required?: boolean;
}

// ── Import Error (linhas rejeitadas durante o processamento) ──

export type ImportErrorType = "MISSING_PHONE" | "INVALID_PHONE" | "UNKNOWN";

export interface ImportError {
  id: number;
  import_id: number;
  row_number: number;
  error_type: ImportErrorType;
  error_message: string;
  raw_data: Record<string, unknown>;
  created_at: string;
}

// ── Lead (criado no processamento — drilldown futuro, fora do MVP) ──

export type LeadStatus =
  | "IMPORTED"
  | "READY"
  | "DIALING"
  | "IN_ATTENDANCE"
  | "SCHEDULED"
  | "COMPLETED"
  | "BLOCKED"
  | "INVALID";

export type LeadPhoneStatus =
  | "AVAILABLE"
  | "ANSWERED"
  | "NO_ANSWER"
  | "BUSY"
  | "FAILED"
  | "SKIPPED"
  | "BLOCKED";

/** Telefone de um lead — vem em `Lead.phones[]` via eager load no backend. */
export interface LeadPhone {
  id: number;
  lead_id: number;
  phone: string;
  phone_normalized: string;
  phone_type: string;
  priority_order: number;
  status: LeadPhoneStatus;
  is_valid: boolean;
  is_blocked: boolean;
  attempts_count: number;
  last_attempt_at: string | null;
  next_attempt_at: string | null;
  successful_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: number;
  campaign_id: number;
  list_id: number;
  import_id: number | null;
  /** Mailing (lista) a que o lead pertence — eager-loaded pelo backend (id+name). */
  list?: { id: number; name: string; archived_at?: string | null } | null;
  external_reference: string | null;
  name: string | null;
  document: string | null;
  document_normalized: string | null;
  email: string | null;
  status: LeadStatus;
  priority: number;
  queued_at: string | null;              // Etapa 6.5 — ponteiro de refill
  current_disposition_id: number | null;
  successful_phone_id: number | null;
  successful_attempt_id: number | null;
  successful_at: string | null;
  completed_at: string | null;
  attempts_count: number;
  last_attempt_at: string | null;
  next_attempt_at: string | null;
  created_at: string;
  updated_at: string;
  /** Hidratado via eager load no GET de leads. */
  phones?: LeadPhone[];
}

// ── Form values (zod schemas vão validar isto) ──

/**
 * Payload do form de campanha. Casa 1:1 com o que o backend espera no
 * POST/PUT `/dialer/campaigns/`:
 *
 *   {
 *     project_id, name, description?, queue_name?,
 *     integration_url?, integration_enabled?,
 *     status?, starts_at?, ends_at?,
 *     settings: { ... }   ← ANINHADO (não achatado)
 *   }
 *
 * O backend faz merge com `defaultSettings()` no create — campos faltando viram
 * default. No update, só os campos enviados em `settings` são atualizados.
 */
export interface CampaignFormValues {
  project_id: number;
  name: string;
  description?: string | null;
  queue_name?: string | null;
  integration_url?: string | null;
  integration_enabled?: boolean;
  status?: CampaignStatus;
  starts_at?: string | null;
  ends_at?: string | null;
  settings: CampaignSettingsFormValues;
}

/** Sub-formulário de pacing. Espelha `dialer_campaign_settings` (sem id/campaign_id). */
export interface CampaignSettingsFormValues {
  dialer_type: DialerType;
  aggressiveness_level: number;
  max_attempts_per_phone: number;
  retry_interval_minutes: number;
  call_timeout_seconds: number;
  wrapup_time_seconds: number;
  max_parallel_calls: number | null;
  min_available_agents: number;
  pause_all_queues: boolean;
  callbacks_priority: number;
  regular_priority: number;
  type_config?: DialerTypeConfig | null;
  schedule?: CampaignSchedule | null;
}

export interface DispositionFormValues {
  name: string;
  description?: string;
  is_success: boolean;
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
}

export interface FieldFormValues {
  field_label: string;
  field_type: FieldType;
  source: FieldSource;
  options?: string[];
  is_visible_to_agent: boolean;
  is_editable_by_agent: boolean;
  is_required_on_tabulation: boolean;
}

/**
 * Form do modal "Novo lead". `list_mode` decide entre usar lista existente ou criar.
 *
 * Declarado como `type` (não `interface`) de propósito: assim o shape é
 * atribuível a `Record<string, unknown>`, exigido pela prop `onSubmit`/`defaultValues`
 * do `<Form>` (mesmo mecanismo dos `z.infer` em field-validation). Interface nomeada
 * não ganha index signature implícita e quebraria o tsc.
 */
export type LeadFormValues = {
  list_mode: "existing" | "new";
  list_id?: string;        // quando existing (value do Select, string)
  list_name?: string;      // quando new
  name?: string;
  document?: string;
  email?: string;
  external_reference?: string;
  phones: { number: string }[];
  field_values?: Record<string, string>; // { [field_id]: valor }
};

// ── Painel do operador: chamadas do discador + tabulação ──

/**
 * Linha de `GET /painel-agentes/dialer/my-calls` — uma chamada do discador
 * atribuída ao operador logado. `needs_tabulation=true` bloqueia novas
 * chamadas até o operador tabular.
 */
export interface DialerAgentCall {
  attempt_id: number;
  campaign_id: number;
  campaign_name: string | null;
  lead_id: number;
  lead_name: string | null;
  external_reference: string | null;
  phone: string;
  status: "ANSWERED" | "FINISHED";
  answered_at: string | null;
  talk_seconds: number;
  needs_tabulation: boolean;
  disposition_name: string | null;
}

/**
 * Linha de `GET /painel-agentes/dialer/my-scheduled` — uma chamada AGENDADA
 * (callback) do operador, criada ao tabular um desfecho `requires_callback`.
 * Read-only na lista; clicar abre o modal de tabulação (discar + tabular).
 */
export interface DialerAgentScheduledCall {
  callback_id: number;
  campaign_id: number;
  campaign_name: string | null;
  lead_id: number;
  lead_name: string | null;
  external_reference: string | null;
  phone_id: number | null;
  phone: string | null;
  scheduled_at: string | null;
  status: string;
  disposition_id: number | null;
  /** Desfecho que GEROU o agendamento (não o que será aplicado agora). */
  disposition_name: string | null;
  /** Derivado no backend: `scheduled_at < agora` → destaca como "Atrasada". */
  overdue: boolean;
}

/**
 * Linha de `GET /painel-agentes/dialer/pending-tabulations` — um attempt
 * ANSWERED/FINISHED do operador SEM desfecho (tabulação pendente). Enquanto
 * pendente numa campanha ATIVA, o backend bloqueia o agente de sair do DND
 * (chokepoint `agentCallAvailable`) → daí o aviso no card de pendências.
 */
export interface PendingTabulation {
  attempt_id: number;
  lead_id: number;
  campaign_id: number;
  campaign_name: string | null;
  phone: string | null;
  status: "ANSWERED" | "FINISHED";
  answered_at: string | null;
}

// ── Painel do operador: notificação de chamada do discador (canal `dialer-call`) ──

/** Fase do evento `dialer-call` (máquina de estados por `attemptId` no front). */
export type DialerCallPhase = "ringing" | "answered" | "cancelled";

/** Linha label→valor exibida no card de toque (Fase 1 fixa: Telefone/Nome/Campanha). */
export interface DialerCallDisplayField {
  label: string;
  value: string;
}

/** `content` do evento WS `dialer-call` (passthrough do payload publicado pelo dialer). */
export interface DialerCallContent {
  phase: DialerCallPhase;
  extension: string;
  attemptId: number;
  leadId?: number;
  campaignId?: number;
  campaignName?: string | null;
  phoneNumber?: string;
  lead?: { id: number; name?: string | null; externalReference?: string | null };
  displayFields?: DialerCallDisplayField[];
}

/** Estado do card de toque (fase `ringing`) consumido pelo `DialerIncomingCard`. */
export interface DialerRingingCall {
  attemptId: number;
  phoneNumber: string;
  campaignName: string | null;
  displayFields: DialerCallDisplayField[];
}

/**
 * Desfecho disponível no form de tabulação do operador. Espelha o subset de
 * `Disposition` exposto em `GET /painel-agentes/dialer/attempts/{id}/tabulation`.
 */
export interface TabulationDisposition {
  id: number;
  name: string;
  is_success: boolean;
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
  /** Quando true, o modal não exige os campos obrigatórios da campanha. */
  skip_required_fields?: boolean;
}

/** Campo dinâmico exibido no form de tabulação (com valor atual do lead). */
export interface TabulationField {
  id: number;
  label: string;
  type:
    | "TEXT"
    | "TEXTAREA"
    | "NUMBER"
    | "DATE"
    | "DATETIME"
    | "BOOLEAN"
    | "EMAIL"
    | "DOCUMENT"
    | "SELECT";
  source: "IMPORTED" | "CUSTOM";
  visible: boolean;
  editable: boolean;
  required: boolean;
  options: string[] | null;
  value: string | null;
}

/** Resposta de `GET /painel-agentes/dialer/attempts/{id}/tabulation`. */
export interface TabulationFormResponse {
  success: boolean;
  attempt: {
    id: number;
    phone: string;
    status: string;
    answered_at: string | null;
    /** Protocolo curto da chamada (YYMMDD+sequencial), derivado no backend. */
    protocol?: string | null;
    tabulated?: boolean;
  };
  campaign: { id: number; name: string };
  lead: {
    id: number;
    name: string | null;
    document?: string | null;
    email?: string | null;
    external_reference?: string | null;
  };
  fields: TabulationField[];
  dispositions: TabulationDisposition[];
}

/**
 * Resposta de `GET /painel-agentes/dialer/callbacks/{id}/tabulation`. Espelha
 * `TabulationFormResponse`, mas chaveada por um AGENDAMENTO (callback): o bloco
 * `callback` substitui `attempt` (a rediscagem é manual, sem attempt do dialer).
 */
export interface CallbackTabulationFormResponse {
  success: boolean;
  callback: {
    id: number;
    lead_id: number;
    campaign_id: number;
    phone_id: number | null;
    phone: string | null;
    status: string;
    scheduled_at: string | null;
    tabulated?: boolean;
  };
  campaign: { id: number; name: string };
  lead: {
    id: number;
    name: string | null;
    document?: string | null;
    email?: string | null;
    external_reference?: string | null;
  };
  fields: TabulationField[];
  dispositions: TabulationDisposition[];
}

// ── Lead Attempts (timeline de auditoria de tentativas) ──

/** Agente resolvido (join read-only) numa tentativa do discador. */
export interface DialerLeadAttemptAgent {
  id: number;
  name: string | null;
  extension: string | null;
}

/** Uma tentativa de chamada do lead — linha da timeline de auditoria (read-only). */
export interface DialerLeadAttempt {
  id: number;
  campaign_id: number;
  lead_id: number;
  phone_id: number | null;
  agent_id: number | null;
  extension: string | null;
  phone: string;
  phone_normalized: string;
  status: string;
  failure_reason: string | null;
  disposition_id: number | null;
  recycle_id: number | null;
  started_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
  talk_seconds: number;
  total_seconds: number;
  hangup_cause: string | null;
  uniqueid: string | null;
  linkedid: string | null;
  agent: DialerLeadAttemptAgent | null;
  disposition: Disposition | null;
}

// ── Lead 360 — aba Dados ──

/** Um campo da campanha + valor do lead (Lead 360 → aba Dados). */
export interface DialerLeadField {
  field_id: number;
  label: string;
  type: string;                 // TEXT | NUMBER | DATE | DATETIME | BOOLEAN | SELECT
  value: string;                // já resolvido p/ exibição pelo backend ("" se vazio)
  source: "IMPORT" | "MANUAL" | null; // null = sem valor
  is_visible_to_agent: boolean;
  order: number;
}

/** Telefone do lead (subset retornado no Lead 360). */
export interface DialerLeadPhone {
  id: number;
  phone: string;
  phone_normalized: string;
  status: string;
  priority_order: number;
}

/** Dados completos do lead (Lead 360 → aba Dados), read-only. */
export interface DialerLeadData {
  lead: {
    id: number;
    name: string | null;
    document: string | null;
    email: string | null;
    external_reference: string | null;
    status: string;
    attempts_count: number;
    created_at: string | null;
  };
  phones: DialerLeadPhone[];
  fields: DialerLeadField[];
  disposition: Disposition | null;
  last_tabulation: { agent_name: string | null; at: string | null } | null;
}

/**
 * Chamada de hoje do operador (endpoint unificado `/painel-agentes/calls/today`).
 * Recebida/originada/interna a partir de `call_processed`, com flag de discador.
 */
export interface OperatorTodayCall {
  id: string; // uniqueid do CDR (cdr_recents não tem PK numérica como call_processed)
  type: string;
  direction: "in" | "out";
  calldate: string;
  peer_number: string | null;
  duration: number;
  billsec: number;
  disposition: string | null;
  from_dialer: boolean;
  campaign_name: string | null;
  lead_name: string | null;
  attempt_id: number | null;
  needs_tabulation: boolean;
  recording_file_id: string | null;
}

export type OperatorCallsOrigin = "all" | "dialer" | "manual";

/**
 * Item da linha do tempo de tabulações de um lead (histórico do contato).
 * As 5 flags do desfecho permitem reusar `flagsToOutcome`/`OUTCOME_META` no front
 * para a cor do badge — mesma fonte do Select de desfecho do modal.
 */
export interface TabulationHistoryItem {
  id: number;
  disposition: {
    id: number | null;
    name: string | null;
    is_success: boolean;
    is_final: boolean;
    requires_callback: boolean;
    blocks_lead: boolean;
    blocks_phone: boolean;
  };
  agent: { name: string | null };
  notes: string | null;
  source: "attempt" | "callback";
  created_at: string;
}

/** Resposta de GET /painel-agentes/dialer/{attempts|callbacks}/{id}/history. */
export interface TabulationHistoryResponse {
  success: boolean;
  lead_id: number;
  total: number;
  items: TabulationHistoryItem[];
}
