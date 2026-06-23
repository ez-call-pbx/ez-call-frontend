/**
 * Special handler — Queue Summary
 *
 * Mapeia os endpoints de /queues/{ext}/summary/* (6 variantes) para os
 * factories que produzem o payload determinístico por extensão de fila.
 *
 * Guarda contra colisão com o handler de membros (`queue-members.ts`):
 * só casa quando o path é `/queues/{ext}/summary/{rest}` — paths sem o
 * segmento `summary` (ex: `/queues/{id}/members`, CRUD, listagem) retornam
 * null e caem para os handlers/genérico subsequentes.
 *
 * @module lib/presentation/handlers/queue-summary
 */

import type { ApiResponse } from "@/lib/api/base";
import {
  queueSummaryOverviewFactory,
  queueLiveFactory,
  queueMembersFactory,
  queueHourlyFactory,
  queueHistoric7dFactory,
  queueHistoricWeeksFactory,
} from "../factories/queue-summary";

const BASE = "/queues/";

/** Captura: (1) extension, (2) rest após "summary/" */
const SUMMARY_RE = /^([^/]+)\/summary\/(.+)$/;

interface Parsed {
  ext: string;
  rest: string;
  qs: URLSearchParams;
}

function parsePath(path: string): Parsed | null {
  const [pure, queryStr] = path.split("?");
  if (!pure.startsWith(BASE)) return null;
  const tail = pure.slice(BASE.length).replace(/\/$/, "");
  const match = SUMMARY_RE.exec(tail);
  if (!match) return null;
  return {
    ext: match[1],
    rest: match[2],
    qs: new URLSearchParams(queryStr ?? ""),
  };
}

function ok<T>(data: T): ApiResponse<T> {
  return { data, status: 200 };
}

export async function handleQueueSummaryGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const parsed = parsePath(path);
  if (!parsed) return null;

  const { ext, rest, qs } = parsed;
  const dateStart = qs.get("date_start") || undefined;
  const thresholdRaw = qs.get("threshold");
  const threshold = thresholdRaw ? Number(thresholdRaw) || undefined : undefined;

  if (rest === "overview") {
    return ok(queueSummaryOverviewFactory(ext, dateStart, threshold) as unknown as T);
  }
  if (rest === "live") {
    return ok(queueLiveFactory(ext) as unknown as T);
  }
  if (rest === "members") {
    return ok(queueMembersFactory(ext, dateStart) as unknown as T);
  }
  if (rest === "calls/hourly") {
    return ok(queueHourlyFactory(ext, dateStart) as unknown as T);
  }
  if (rest === "historic/7d") {
    return ok(queueHistoric7dFactory(ext, threshold) as unknown as T);
  }
  if (rest.startsWith("historic/weeks/")) {
    const d = Number(rest.slice("historic/weeks/".length)) || 30;
    return ok(queueHistoricWeeksFactory(ext, d, threshold) as unknown as T);
  }

  return null;
}
