/**
 * Special handler — Dashboards
 *
 * Mapeia paths dos endpoints de dashboard Slim para as factories que
 * produzem o payload Redis-nested bruto. O adapter de cada *Api.ts já
 * existente (dashboard-shape.ts, etc.) processa o payload exatamente
 * como faz com dados reais.
 *
 * @module lib/presentation/handlers/dashboards
 */

import type { ApiResponse } from "@/lib/api/base";
import { factoryFor } from "../factories";

const DASHBOARD_PATHS: Record<string, string> = {
  "/dashboards/home-departments": "home-departments",
  "/dashboards/home-projects": "home-projects",
  "/dashboards/pbx": "pbx-dashboard",
  "/dashboards/callcenter": "call-center-dashboard",
  "/dashboards/queue": "queues-overview",
  "/dashboards/record": "call-records-overview",
};

function matchDashboardPath(path: string): string | null {
  // Normaliza: remove trailing slash e qualquer query string.
  // Backend Slim aceita ambas as formas, então o gate deve aceitar igual.
  const normalized = path.replace(/\?.*$/, "").replace(/\/$/, "");
  return DASHBOARD_PATHS[normalized] ?? null;
}

export async function handleDashboardGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const key = matchDashboardPath(path);
  if (!key) return null;
  const factory = factoryFor(key);
  if (!factory) return null;
  console.debug(`[demo] GET ${path} → dashboard factory "${key}"`);
  return { data: factory() as unknown as T, status: 200 };
}
