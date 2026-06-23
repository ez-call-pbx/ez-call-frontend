/**
 * Hooks de chamadas do discador no painel do operador.
 *
 * `useMyDialerCalls` — lista paginada das chamadas do discador atribuídas ao
 * operador logado (com contagem de pendentes de tabulação). `useTabulationForm`
 * — busca o form de tabulação de um attempt específico (Fase 3).
 *
 * Espelha o estilo direto-SWR de `useLastCalls` (sem `useGenericData`, pois a
 * rota `/painel-agentes/*` usa o agent token via `swrFetcher`).
 *
 * @module hooks/use-dialer-calls
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  DialerAgentCall,
  DialerAgentScheduledCall,
  PendingTabulation,
  TabulationFormResponse,
  CallbackTabulationFormResponse,
  TabulationHistoryResponse,
} from "@/types/dialer";
import type { PaginationState } from "@/hooks/use-pagination";

interface MyCallsResponse {
  data: DialerAgentCall[];
  pagination: PaginationState;
  pending_count: number;
}

interface MyScheduledResponse {
  data: DialerAgentScheduledCall[];
  pagination: PaginationState;
}

export function useMyDialerCalls(page = 1, limit = 20) {
  const { data, error, isLoading, mutate } = useSWR<MyCallsResponse>(
    `/painel-agentes/dialer/my-calls?page=${page}&limit=${limit}`,
    swrFetcher,
    { refreshInterval: 20000, revalidateOnFocus: true },
  );
  return {
    calls: data?.data ?? [],
    pagination: data?.pagination,
    pendingCount: data?.pending_count ?? 0,
    isLoading,
    error,
    mutate,
  };
}

export function useTabulationForm(attemptId: number | null) {
  const { data, error, isLoading, mutate } = useSWR<TabulationFormResponse>(
    attemptId
      ? `/painel-agentes/dialer/attempts/${attemptId}/tabulation`
      : null,
    swrFetcher,
  );
  return { form: data, isLoading, error, mutate };
}

/**
 * Lista paginada das chamadas AGENDADAS (callbacks PENDING) do operador logado.
 * Mesmo estilo direto-SWR de `useMyDialerCalls` (rota `/painel-agentes/*`).
 */
export function useMyScheduledDialerCalls(page = 1, limit = 20) {
  const { data, error, isLoading, mutate } = useSWR<MyScheduledResponse>(
    `/painel-agentes/dialer/my-scheduled?page=${page}&limit=${limit}`,
    swrFetcher,
    { refreshInterval: 30000, revalidateOnFocus: true },
  );
  return {
    scheduled: data?.data ?? [],
    pagination: data?.pagination,
    isLoading,
    error,
    mutate,
  };
}

interface PendingTabulationsResponse {
  data: PendingTabulation[];
  count: number;
}

/**
 * Tabulações PENDENTES do operador logado (`GET /painel-agentes/dialer/pending-tabulations`):
 * attempts ANSWERED/FINISHED sem desfecho. Alimenta o card de aviso no topo da
 * rail — enquanto houver pendência numa campanha ATIVA, o backend bloqueia o
 * agente de voltar a receber chamadas. Poll curto (20s) + on-focus para sumir
 * logo após o operador tabular.
 */
export function usePendingTabulations() {
  const { data, error, isLoading, mutate } = useSWR<PendingTabulationsResponse>(
    `/painel-agentes/dialer/pending-tabulations`,
    swrFetcher,
    { refreshInterval: 20000, revalidateOnFocus: true },
  );
  return {
    pending: data?.data ?? [],
    count: data?.count ?? 0,
    isLoading,
    error,
    mutate,
  };
}

/** Form de tabulação de um AGENDAMENTO (callback) — espelha `useTabulationForm`. */
export function useCallbackTabulationForm(callbackId: number | null) {
  const { data, error, isLoading, mutate } =
    useSWR<CallbackTabulationFormResponse>(
      callbackId
        ? `/painel-agentes/dialer/callbacks/${callbackId}/tabulation`
        : null,
      swrFetcher,
    );
  return { form: data, isLoading, error, mutate };
}

/**
 * Histórico do contato (timeline de tabulações do lead). Carrega de forma
 * independente do form de tabulação — o modal abre na hora e esta seção entra
 * com seu próprio loading. A chave SWR é por attempt/callback (não bloqueia
 * quando `id` é null). Reusa o agent token via `swrFetcher`.
 */
export function useLeadHistory(
  kind: "attempt" | "callback" | null,
  id: number | null,
) {
  const path =
    kind && id
      ? kind === "attempt"
        ? `/painel-agentes/dialer/attempts/${id}/history`
        : `/painel-agentes/dialer/callbacks/${id}/history`
      : null;

  const { data, error, isLoading } = useSWR<TabulationHistoryResponse>(
    path,
    swrFetcher,
  );

  return {
    items: data?.items ?? [],
    total: data?.total ?? 0,
    isLoading,
    error,
  };
}
