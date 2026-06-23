/**
 * useDialerDispositions — CRUD de tabulações (dispositions) de uma campanha.
 *
 * Sub-recurso da campanha (sem paginação) — usa `useSWR` direto + actions.
 * Cache key: `/dialer/campaigns/${campaignId}/dispositions/` (com trailing slash —
 * memória `feedback_trailing_slash_routes`).
 *
 * @module hooks/use-dialer-dispositions
 */

"use client";

import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import type { Disposition } from "@/types/dialer";

/**
 * Backend devolve `{data, count}` (envelope), não array direto — descoberto
 * durante smoke do PR-A4. Tipamos como o envelope e expomos `.data` ao
 * consumer (pattern espelhado de `useDialerLists`).
 */
interface DispositionsResponse {
  data: Disposition[];
  count: number;
}

export function useDialerDispositions(campaignId: string | number | null) {
  const cacheKey = campaignId
    ? `/dialer/campaigns/${campaignId}/dispositions/`
    : null;

  const swr = useSWR<DispositionsResponse>(cacheKey, swrFetcher, {
    revalidateIfStale: true,
  });

  const invalidate = () => mutate(cacheKey);

  const createAction = async (data: Partial<Disposition>) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.createDisposition(campaignId, data);
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  const updateAction = async (
    dispositionId: string | number,
    data: Partial<Disposition>,
  ) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.updateDisposition(
      campaignId,
      dispositionId,
      data,
    );
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  const deleteAction = async (dispositionId: string | number) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.deleteDisposition(
      campaignId,
      dispositionId,
    );
    if (result.error) throw new Error(result.error);
    await invalidate();
  };

  const bulkCreateAction = async (dispositions: object[]) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.bulkCreateDispositions(
      campaignId,
      dispositions,
    );
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  return {
    dispositions: swr.data?.data ?? [],
    count: swr.data?.count ?? 0,
    isLoading: swr.isLoading,
    error: swr.error,
    refetch: invalidate,
    createAction,
    bulkCreateAction,
    updateAction,
    deleteAction,
  };
}
