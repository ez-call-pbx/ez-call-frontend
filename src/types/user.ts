/**
 * Tipos para Usuários da transportadora (feature /users)
 * Backend: contact-organization. Não confundir com Contact (Meus Contatos, users-contact-organization).
 */

export interface UserOrganization {
  name: string;
  email: string;
  cnpj: string;
}

export interface User {
  id: string;
  name: string;
  phoneNumber: string;
  cpf: string;
  email: string;
  organizationId: string;
  isActive: boolean;
  updatedAt: string;
  createdAt: string;
  organization?: UserOrganization;
}

export interface UserListResponse {
  data: User[];
  count: number;
}

export interface UserCreatePayload {
  name: string;
  phoneNumber: string;
  email: string;
  password: string;
  cpf: string;
}

export interface UserUpdatePayload {
  name: string;
  phoneNumber: string;
}

/* ─── Types de API ───────────────────────────────────── */

export interface UsersListParams {
  page?: number;
  take?: number;
  organizationId: string;
  isActive?: boolean;
  name?: string;
}

/* ─── EzCall System User ───────────────────────────────────── */

/**
 * Role do usuário — espelha a tabela `roles` do backend (`alias` + `name`).
 * Vem eager-loaded na listagem (`UserController::index` → `with(['role'])`),
 * então `role.name` é o rótulo de exibição canônico (ex.: "Gerente").
 */
export interface Role {
  id: number | string;
  name: string;
  alias: string;
  active?: boolean | string;
}

export interface SystemUser {
  id: string;
  name: string;
  email: string;
  username: string;
  /** Alias plano da role (ex.: ADMIN, MANAGER). Backend serializa via `$appends = ['role_alias']` no model User. */
  role_alias?: string;
  /** Objeto completo da role (eager-loaded na listagem). Use `role.name` como rótulo de exibição. */
  role?: Role;
  role_id: number | string;
  active: boolean;
  projects?: { id: string; name: string }[];
  departments?: { id: string; name: string }[];
}

export interface SystemUserCreatePayload {
  name: string;
  email: string;
  username: string;
  role_id: number | string;
  password: string;
  "password-confirm": string;
  active: boolean;
  projects?: string[];
  departments?: string[];
}

export interface SystemUserUpdatePayload {
  name: string;
  email: string;
  username: string;
  role_id: number | string;
  password?: string;
  "password-confirm"?: string;
  active: boolean;
  projects?: string[];
  departments?: string[];
}
