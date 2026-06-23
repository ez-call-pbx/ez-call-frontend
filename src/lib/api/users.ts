/**
 * EzCall System Users + Roles API
 *
 * Mapeia para os endpoints `/users/*` e `/roles/*` do ez-call-api.
 *
 * @module lib/api/users
 */

import { ApiService, withPresentation } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { presentationClient } from "@/lib/presentation/client";
import type {
  SystemUser,
  SystemUserCreatePayload,
  SystemUserUpdatePayload,
} from "@/types/user";
import type { ApiListResponse } from "@/types/common";

class EzCallUsersApiService extends ApiService {
  async list(params: string) {
    const fullPath = `/users/?${params}`;
    if (isPresentationActive()) {
      return presentationClient.get<ApiListResponse<SystemUser>>(fullPath);
    }
    return this.get<ApiListResponse<SystemUser>>(fullPath);
  }

  async getUser(id: string) {
    // Backend registra `/users/{id}` SEM barra final — com barra retorna 404.
    if (isPresentationActive()) {
      return presentationClient.get<SystemUser>(`/users/${id}`);
    }
    return this.get<SystemUser>(`/users/${id}`);
  }

  async create(data: SystemUserCreatePayload) {
    return withPresentation<SystemUser>(
      () => this.post<SystemUser>("/users/", data),
      "/users/",
      "post",
      data,
    );
  }

  async update(id: string, data: SystemUserUpdatePayload) {
    return withPresentation<SystemUser>(
      () => this.put<SystemUser>(`/users/${id}`, data),
      `/users/${id}`,
      "put",
      data,
    );
  }

  async remove(id: string) {
    return withPresentation<void>(
      () => this.delete<void>(`/users/${id}`),
      `/users/${id}`,
      "delete",
    );
  }
}

export const systemUsersApi = new EzCallUsersApiService();

// ─── Roles API ────────────────────────────────────────────────────────────────

class RolesApiService extends ApiService {
  async listFlat() {
    // Backend devolve `{value, label}` cru (id como value, em string).
    return this.get<Array<{ value: string; label: string }>>("/roles/list");
  }
}

export const rolesApi = new RolesApiService();
