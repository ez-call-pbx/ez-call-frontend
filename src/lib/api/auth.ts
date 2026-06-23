/**
 * EzCall admin auth API
 *
 * Endpoints `/auth/{check,login,logout,profile,reset-password}/` do ez-call-api.
 * Auth via JWT Bearer (`ezcall_token` em localStorage) + cookie `EZCALL` para WS.
 *
 * @module lib/api/auth
 */

import { ApiService, setEzcallToken, clearEzcallToken, withDemoBuild } from "./base";
import type { AdminLoginRequest, AdminUser } from "@/types/auth";

// Backend envelope: { status, success, message, data: <payload> } or { status, success, message, token, ... }
type BackendEnvelope<T> = {
  status?: number;
  success?: boolean;
  message?: string;
  data?: T;
} & Record<string, unknown>;

class AdminAuthApiService extends ApiService {
  async check() {
    const result = await withDemoBuild<BackendEnvelope<AdminUser>>(
      () => this.get<BackendEnvelope<AdminUser>>("/auth/check/"),
      "/auth/check/",
      "get",
    );
    const user = (result.data?.data ?? result.data) as AdminUser | undefined;
    return { ...result, data: user };
  }

  async login(credentials: AdminLoginRequest) {
    const result = await withDemoBuild<BackendEnvelope<AdminUser> & { token?: string }>(
      () => this.post<BackendEnvelope<AdminUser> & { token?: string }>("/auth/login/", credentials),
      "/auth/login/",
      "post",
      credentials,
    );
    if (result.data?.token) {
      setEzcallToken(result.data.token as string);
    }
    return result;
  }

  async logout() {
    clearEzcallToken();
    return withDemoBuild<void>(
      () => this.put<void>("/auth/logout/", {}),
      "/auth/logout/",
      "put",
      {},
    );
  }

  async getProfile() {
    return withDemoBuild<AdminUser>(
      () => this.get<AdminUser>("/auth/profile/"),
      "/auth/profile/",
      "get",
    );
  }

  async updateProfile(data: Partial<AdminUser>) {
    return withDemoBuild<AdminUser>(
      () => this.put<AdminUser>("/auth/profile/", data),
      "/auth/profile/",
      "put",
      data,
    );
  }

  async resetPassword(data: { password: string; confirm_password: string }) {
    return this.post<void>("/auth/reset-password/", data);
  }
}

export const adminAuthApi = new AdminAuthApiService();
