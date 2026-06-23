/**
 * useDialerLists — listas de mailing de uma campanha.
 *
 * Listas são containers leves (1 lista = N imports). Sem paginação por hora —
 * backend devolve `{data, count}`.
 *
 * @module hooks/use-dialer-lists
 */

"use client";

import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import type { MailingListItem } from "@/types/dialer";

interface ListsResponse {
  data: MailingListItem[];
  count: number;
}

export function useDialerLists(
  campaignId: string | number | null,
  opts: { archived?: boolean } = {},
) {
  const archived = opts.archived ?? false;
  const cacheKey = campaignId
    ? `/dialer/campaigns/${campaignId}/lists/${archived ? "?archived=1" : ""}`
    : null;

  const swr = useSWR<ListsResponse>(cacheKey, swrFetcher, {
    revalidateIfStale: true,
    refreshInterval: (latest) =>
      latest?.data?.some(
        (m) =>
          m.import?.status === "QUEUED" || m.import?.status === "PROCESSING",
      )
        ? 2_000
        : 0,
  });

  // Invalida AMBAS as visões (ativos + arquivados) do mesmo campaignId.
  const invalidateAll = () =>
    mutate(
      (key) =>
        typeof key === "string" &&
        key.startsWith(`/dialer/campaigns/${campaignId}/lists/`),
      undefined,
      { revalidate: true },
    );

  // Revalida no finally (sucesso E erro): num 409 "discou agora", a lista
  // recarrega e a ação da linha vira "Arquivar" de forma determinística
  // (can_delete=false) sem depender de revalidação incidental do SWR.
  const deleteMailing = async (listId: string | number) => {
    if (!campaignId) return;
    try {
      const result = await dialerApi.deleteMailing(campaignId, listId);
      if (result.error) throw new Error(result.error);
    } finally {
      await invalidateAll();
    }
  };

  const archiveMailing = async (listId: string | number) => {
    if (!campaignId) return;
    try {
      const result = await dialerApi.archiveMailing(campaignId, listId);
      if (result.error) throw new Error(result.error);
    } finally {
      await invalidateAll();
    }
  };

  const restoreMailing = async (listId: string | number) => {
    if (!campaignId) return;
    try {
      const result = await dialerApi.restoreMailing(campaignId, listId);
      if (result.error) throw new Error(result.error);
    } finally {
      await invalidateAll();
    }
  };

  return {
    lists: swr.data?.data ?? [],
    count: swr.data?.count ?? 0,
    isLoading: swr.isLoading,
    error: swr.error,
    refetch: invalidateAll,
    deleteMailing,
    archiveMailing,
    restoreMailing,
  };
}
