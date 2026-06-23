/**
 * Special handler — Auth admin (`/auth/*`) no modo apresentação (build estático).
 *
 * Namespace exclusivo do admin. check/profile (GET), login (POST), profile/logout
 * (PUT). Disparado só via withDemoBuild (build-only) — ver lib/api/auth.ts.
 *
 * @module lib/presentation/handlers/auth
 */
import type { ApiResponse } from "@/lib/api/base";
import { buildDemoAdminUser, DEMO_ADMIN_TOKEN } from "../factories/auth";

const ok = <T>(data: T): ApiResponse<T> => ({ data, status: 200 });

function strip(path: string): string {
  const q = path.indexOf("?");
  return (q >= 0 ? path.slice(0, q) : path).replace(/\/$/, "");
}

export async function handleAuthGet<T>(path: string): Promise<ApiResponse<T> | null> {
  const base = strip(path);
  // check desembrulha {data: AdminUser}; profile usa o objeto direto.
  if (base === "/auth/check") return ok({ data: buildDemoAdminUser() }) as ApiResponse<T>;
  if (base === "/auth/profile") return ok(buildDemoAdminUser()) as ApiResponse<T>;
  return null;
}

export async function handleAuthPost<T>(path: string, _body: unknown): Promise<ApiResponse<T> | null> {
  if (strip(path) === "/auth/login") {
    return ok({ token: DEMO_ADMIN_TOKEN, data: buildDemoAdminUser() }) as ApiResponse<T>;
  }
  return null;
}

export async function handleAuthPut<T>(path: string, body: unknown): Promise<ApiResponse<T> | null> {
  const base = strip(path);
  if (base === "/auth/profile") {
    return ok({ ...buildDemoAdminUser(), ...(body as object) }) as ApiResponse<T>;
  }
  if (base === "/auth/logout") return ok(undefined as unknown as T);
  return null;
}
