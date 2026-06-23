/**
 * Special handler — Monitoring REST endpoints
 *
 * Mapeia paths estáticos do monitoring (não-CRUD) para suas factories.
 *
 * @module lib/presentation/handlers/monitoring
 */

import type { ApiResponse } from "@/lib/api/base";
import { factoryFor } from "../factories";

const PATHS: Record<string, string> = {
  "/panel/agents/active": "monitoring-active-agents",
};

function matchPath(path: string): string | null {
  const normalized = path.replace(/\?.*$/, "").replace(/\/$/, "");
  return PATHS[normalized] ?? null;
}

export async function handleMonitoringGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const key = matchPath(path);
  if (!key) return null;
  const factory = factoryFor(key);
  if (!factory) return null;
  console.debug(`[demo] GET ${path} → monitoring factory "${key}"`);
  return { data: factory() as unknown as T, status: 200 };
}
