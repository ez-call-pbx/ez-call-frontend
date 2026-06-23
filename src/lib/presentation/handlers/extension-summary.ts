/**
 * Special handler — Extension summary (PBX)
 *
 * Mapeia os endpoints de /pbx/extensions/{extension}/summary/* para os
 * factories que produzem o payload determinístico por ramal. Espelho enxuto do
 * handler do resumo do operador (agent-summary) — só dados de chamada.
 *
 * IMPORTANTE: só captura paths que contenham `/summary/` — as rotas de CRUD
 * de ramais (`/pbx/extensions/`, `/pbx/extensions/list`, `/pbx/extensions/{ext}`)
 * continuam indo pelo handler genérico.
 *
 * @module lib/presentation/handlers/extension-summary
 */

import type { ApiResponse } from "@/lib/api/base";
import {
  extensionSummaryOverviewFactory,
  extensionSummaryHourlyFactory,
  extensionSummaryHistoric7dFactory,
  extensionSummaryHistoricWeeksFactory,
} from "../factories/pbx-extension-summary";

const BASE = "/pbx/extensions/";

interface Parsed {
  extension: string;
  rest: string;
  qs: URLSearchParams;
}

function parsePath(path: string): Parsed | null {
  const [pure, queryStr] = path.split("?");
  if (!pure.startsWith(BASE)) return null;
  const tail = pure.slice(BASE.length).replace(/\/$/, "");
  // tail = "{extension}/summary/overview" | ".../calls/hourly-incoming" |
  //        ".../historic/7d" | ".../historic/weeks/30"
  const m = tail.match(/^([^/]+)\/summary\/(.+)$/);
  if (!m) return null; // não é rota de resumo → deixa o CRUD genérico tratar
  return {
    extension: m[1],
    rest: m[2],
    qs: new URLSearchParams(queryStr ?? ""),
  };
}

function ok<T>(data: T): ApiResponse<T> {
  return { data, status: 200 };
}

export async function handleExtensionSummaryGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const parsed = parsePath(path);
  if (!parsed) return null;

  const { extension, rest, qs } = parsed;
  const dateStart = qs.get("date_start") || undefined;

  if (rest === "overview") {
    return ok(
      extensionSummaryOverviewFactory(extension, dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-outgoing") {
    return ok(
      extensionSummaryHourlyFactory(extension, "outgoing", dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-incoming") {
    return ok(
      extensionSummaryHourlyFactory(extension, "incoming", dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-internal") {
    return ok(
      extensionSummaryHourlyFactory(extension, "internal", dateStart) as unknown as T,
    );
  }
  if (rest === "historic/7d") {
    return ok(extensionSummaryHistoric7dFactory(extension) as unknown as T);
  }
  if (rest.startsWith("historic/weeks/")) {
    const d = Number(rest.slice("historic/weeks/".length)) || 30;
    return ok(
      extensionSummaryHistoricWeeksFactory(extension, d) as unknown as T,
    );
  }
  return null;
}
