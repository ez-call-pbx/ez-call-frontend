/**
 * Tipos de autenticação
 */

import type { Subscription } from "./subscription";

/** Resposta do POST /auth/login (backend transportadora) */
export interface LoginResponse {
  access_token: string;
  user?: {
    id: string;
    name: string;
    email: string;
    must_change_password?: boolean;
  };
  organizations?: Array<{
    id: string;
    name: string;
    is_primary: boolean;
    is_current?: boolean;
    role?: string;
    plan?: string;
    status?: string;
  }>;
}

/** Organização (tenant) retornada por GET /auth/me */
export interface OrganizationProfile {
  id: string;
  name: string;
  email?: string;
  cnpj?: string;
  isActive?: boolean;
  city?: string;
  state?: string;
  zipcode?: string;
  street?: string;
  nameFantasy?: string;
  phoneContact?: string;
  phoneNumber?: string;
  photoUrl?: string;
  antt?: string;
  cpf?: string;
  createdAt?: string;
  subscription?: Subscription | null;
  [key: string]: unknown;
}

/** Resposta de GET /auth/me e GET /auth/check (user + organizations) */
export interface AuthProfileResponse {
  user: {
    id: string;
    name: string;
    email: string;
    must_change_password?: boolean;
  };
  organizations: Array<{
    id: string;
    name: string;
    is_primary: boolean;
    is_current?: boolean;
    role?: string;
    plan?: string;
    /** ACTIVATION = em ativação; ACTIVE = ativa; SUSPENDED/CANCELLED = inativa */
    status?: string;
  }>;
}

// ── EzCall auth types ─────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: "ADMIN" | "USER";
  modules: string[];
  /**
   * Permissões achatadas vindas do snapshot Redis. Resolvidas pelo backend a partir
   * do catálogo App/Config/permissions.php no momento do login. Pode estar ausente
   * em sessões antigas — tratar como [] no consumo.
   */
  permissions?: string[];
  active: boolean;
  /** Projetos do Call Center vinculados (presente em GET /auth/profile/). */
  projects?: Array<{ id: string; name: string }>;
  /** Departamentos do PABX vinculados (presente em GET /auth/profile/). */
  departments?: Array<{ id: string; name: string }>;
}

export interface AdminLoginRequest {
  username: string;
  password: string;
  remember: boolean;
}

export interface AgentEventStatus {
  name: string;
  status: "ABERTO" | "LATE" | "LOCKED";
  eventTime: number;
  isLogin: boolean;
}

/**
 * Horários programados do operador. Backend devolve aninhado em
 * `user.breaks` no `/painel-agentes/check/`. Cada campo é "HH:MM:SS".
 * Espelha o legado que usa esses 5 marcos para o alerta "Hora do café",
 * "Hora do almoço", etc.
 */
export interface AgentBreaks {
  entry_time: string;
  break1_time: string;
  lunch_time: string;
  break2_time: string;
  exit_time: string;
}

export interface AgentUser {
  id: string;
  name: string;
  extension: string;
  project: { id: string; name: string };
  /** Pode não vir no payload `/check/` — o id vem em `project.id`. */
  project_id?: string;
  shift?: "INTEGRAL" | "MANHA" | "TARDE";
  /** Tempo (segundos) desde o início do evento LOGIN aberto. Backend calcula. */
  logintime?: number;
  /** Estado SIP do device do agente. */
  device_state?: string;
  /** Bloco com 5 marcos do dia ("HH:MM:SS"). */
  breaks?: AgentBreaks;
  event_status?: AgentEventStatus;
}

export interface AgentLoginRequest {
  username: string;
  password: string;
}
