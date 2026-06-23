/**
 * Hooks da Saúde do Processamento.
 * - status/summary: SWR direto (objeto único, não paginado).
 * - logs: useGenericData (tabela paginada).
 * - actions: reprocess + invalidação do cache da lista.
 * @module hooks/use-processing-health
 */

"use client";

import useSWR from "swr";
import { useGenericData } from "./use-generic";
import { invalidateAllForPrefix } from "./use-generic-cache";
import { processingApi } from "@/lib/api/processing";
import type { ProcessingLogRow, ProcessingStatus } from "@/types/processing";

const LOGS_PREFIX = "processing-logs";

export function useProcessingStatus() {
  const { data, error, isLoading, mutate } = useSWR<ProcessingStatus | undefined>(
    "processing-status",
    async () => {
      const res = await processingApi.getStatus();
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    { refreshInterval: 30000 },
  );
  return { status: data, error, isLoading, refresh: mutate };
}

export function useProcessingSummary(days = 30) {
  const { data, error, isLoading } = useSWR(
    ["processing-summary", days],
    async () => {
      const res = await processingApi.getSummary(days);
      if (res.error) throw new Error(res.error);
      return res.data?.data ?? [];
    },
  );
  return { points: data ?? [], error, isLoading };
}

export function useProcessingLogs() {
  return useGenericData<ProcessingLogRow>({
    fetcher: (params) => processingApi.getLogs(params),
    cacheKeyPrefix: LOGS_PREFIX,
    defaultSortBy: "date",
    defaultSortOrder: "DESC",
    syncUrl: false,
  });
}

export function useProcessingActions() {
  const reprocess = async (date: string) => {
    const res = await processingApi.reprocess(date);
    invalidateAllForPrefix(LOGS_PREFIX);
    return res;
  };
  return { reprocess };
}
