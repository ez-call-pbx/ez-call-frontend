/**
 * Hooks do Resumo de Fila
 *
 * SWR hooks para os endpoints GET /queues/{extension}/summary/*.
 * Cobrem overview, ao vivo, membros, por hora e histórico.
 *
 * @module hooks/use-queue-summary
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  QueueSummaryOverview,
  QueueLiveResponse,
  QueueMembersResponse,
  QueueHourlyPoint,
  QueueHistoricResponse,
} from "@/types/queues";

const BASE = "/queues";

function qs(params: Record<string, string | number | undefined>) {
  const p = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return p.length ? `?${p.join("&")}` : "";
}

export function useQueueSummaryOverview(
  extension: string | null,
  opts?: { dateStart?: string; threshold?: number },
) {
  const key = extension
    ? `${BASE}/${extension}/summary/overview${qs({ date_start: opts?.dateStart, threshold: opts?.threshold })}`
    : null;
  return useSWR<QueueSummaryOverview>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

export function useQueueSummaryLive(extension: string | null) {
  const key = extension ? `${BASE}/${extension}/summary/live` : null;
  return useSWR<QueueLiveResponse>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 10_000,
  });
}

export function useQueueSummaryMembers(extension: string | null, dateStart?: string) {
  const key = extension ? `${BASE}/${extension}/summary/members${qs({ date_start: dateStart })}` : null;
  return useSWR<QueueMembersResponse>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

export function useQueueSummaryHourly(extension: string | null, dateStart?: string) {
  const key = extension ? `${BASE}/${extension}/summary/calls/hourly${qs({ date_start: dateStart })}` : null;
  return useSWR<QueueHourlyPoint[]>(key, swrFetcher, { revalidateOnFocus: false });
}

export function useQueueSummaryHistoric7d(extension: string | null, threshold?: number) {
  const key = extension ? `${BASE}/${extension}/summary/historic/7d${qs({ threshold })}` : null;
  return useSWR<QueueHistoricResponse>(key, swrFetcher, { revalidateOnFocus: false });
}

export function useQueueSummaryHistoricWeeks(extension: string | null, days: number, threshold?: number) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = extension ? `${BASE}/${extension}/summary/historic/weeks/${safeDays}${qs({ threshold })}` : null;
  return useSWR<QueueHistoricResponse>(key, swrFetcher, { revalidateOnFocus: false });
}
