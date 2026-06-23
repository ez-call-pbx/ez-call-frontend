export type ExtensionStatusCode = "0" | "1" | "2" | "3" | "4" | "5" | "6";

/**
 * Slugs canônicos espelhando `statusInfo` do ez-call-front. Cobre 3 grupos
 * de estado independentes:
 *  - chamada: originando, recebendo, emuso
 *  - agente:  disponivel, ocioso, pausa_produtiva, pausa_improdutiva, atraso, bloqueado, offline
 *  - dispositivo: indisponivel
 */
export type AgentStatusAlias =
  | "offline"
  | "disponivel"
  | "indisponivel"
  | "ocupado"
  | "originando"
  | "recebendo"
  | "emuso"
  | "ocioso"
  | "pausa_produtiva"
  | "pausa_improdutiva"
  | "atraso"
  | "bloqueado";

export type WsSubject =
  | "initialize"
  | "extensions-dnd"
  | "extensions-status"
  | "extensions-calls"
  | "agents-idle"
  | "agents-active-list"
  | "agents-event-status"
  | "agent-login"
  | "agent-logout"
  | "agent-event-added"
  | "agent-event-update"
  | "agent-event-removed"
  | "unlock-request"
  | "device-state-change"
  | "queues-info"
  | "queues-extensions-status"
  | "queues-extensions-calls"
  | "queues-extensions-dnd"
  | "error";

export interface MonitoringWsMessage {
  subject: WsSubject;
  content: unknown;
}

export interface AgentEventStatus {
  /** ID do registro do evento na tabela `events`. */
  id?: number;
  /** PK da tabela `agents` — necessário para unpause/logout/unlock. */
  agentId?: number;
  /** ID do tipo de pausa (tabela `pauses`). */
  pauseId?: number;
  /** Projeto do agente. */
  projectId?: number;
  extension: string;
  name: string;
  status: "ABERTO" | "LATE" | "LOCKED";
  eventTime: number;
  eventLate: number;
  eventLimit: number;
  delay: number;
  start: string;
  isLogin: boolean;
  /** Quando true a pausa conta como tempo produtivo (Reunião, Treinamento, etc.). */
  isProductive?: boolean;
}

export interface AgentMonitoringState {
  extension: string;
  name: string;
  project_id?: string;
  project_name?: string;
  shift?: string;
  status: AgentStatusAlias;
  statusAlias: AgentStatusAlias;
  event?: AgentEventStatus;
  channel?: string;
  isIdle: boolean;
  isOffline: boolean;
}

export interface ExtensionMonitoringState {
  extension: string;
  name: string;
  status: ExtensionStatusCode;
  channel?: string;
  calldate?: string;
  src?: string;
  dst?: string;
  dnd?: boolean;
}

export interface QueueMonitoringState {
  id: string;
  name: string;
  members: QueueMemberMonitoring[];
  waiting_calls: WaitingCall[];
}

export interface QueueMemberMonitoring {
  extension: string;
  name: string;
  state: string;
  paused: boolean;
  calls_taken: number;
  /**
   * Tipo do membro:
   * - `true` = Agente (faz login/logout pelo softphone, tem projeto/turno)
   * - `false` = Ramal puro (sempre disponível, não tem agent_id)
   * Backend real distingue via `agentsExtensions[]` no payload de `queues-info`.
   */
  isAgent?: boolean;
}

export interface WaitingCall {
  channel: string;
  wait: number;
  position: number;
  caller_id: string;
}

/**
 * Entry de chamada aguardando vinda do `queuesInfo.entries[queueId]` do WS.
 * Shape do server real (capturado em produção):
 *   {
 *     "calleridnum": "34991922846",
 *     "calleridname": "34991922846",
 *     "position": "1",         // string ou number
 *     "duration": "4"          // segundos aguardando, string ou number
 *   }
 * O server emite `entries` como **dict aninhado por queueId**:
 *   `entries: { "101": [ WaitingEntry, ... ] }`
 * Por isso o hook armazena em `waitingByQueue: Record<string, WaitingEntry[]>`.
 */
export interface WaitingEntry {
  calleridnum: string;
  calleridname: string;
  position: number | string;
  duration: number | string;
}
