/**
 * Hook das chamadas de HOJE do operador (endpoint unificado `/painel-agentes/calls/today`).
 * Recebidas + originadas + internas a partir de `call_processed`, com flag de discador
 * e filtro de origem (Todas/Discador/Manuais). Espelha o estilo direto-SWR de
 * `use-dialer-calls.ts` (rota `/painel-agentes/*`, agent token via `swrFetcher`).
 *
 * @module hooks/use-operator-calls
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type { OperatorTodayCall, OperatorCallsOrigin } from "@/types/dialer";
import type { PaginationState } from "@/hooks/use-pagination";

interface MyCallsTodayResponse {
  data: OperatorTodayCall[];
  pagination: PaginationState;
}

export function useMyCallsToday(
  origin: OperatorCallsOrigin = "all",
  page = 1,
  limit = 20,
) {
  const { data, error, isLoading, mutate } = useSWR<MyCallsTodayResponse>(
    `/painel-agentes/calls/today?origin=${origin}&page=${page}&limit=${limit}`,
    swrFetcher,
    { refreshInterval: 30000, revalidateOnFocus: true },
  );
  return {
    calls: data?.data ?? [],
    pagination: data?.pagination,
    isLoading,
    error,
    mutate,
  };
}
