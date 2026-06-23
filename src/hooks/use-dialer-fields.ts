/**
 * useDialerFields — CRUD de campos dinâmicos de uma campanha.
 *
 * Sub-recurso da campanha (sem paginação). Padrão idêntico a dispositions.
 * Identidade do campo é o `id` (não há mais `field_key`).
 *
 * @module hooks/use-dialer-fields
 */

"use client";

import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import type { Field } from "@/types/dialer";

/**
 * Backend devolve `{data, count}` envelope (não array direto) — espelha o
 * padrão do `useDialerDispositions`.
 */
interface FieldsResponse {
  data: Field[];
  count: number;
}

export function useDialerFields(campaignId: string | number | null) {
  const cacheKey = campaignId
    ? `/dialer/campaigns/${campaignId}/fields/`
    : null;

  const swr = useSWR<FieldsResponse>(cacheKey, swrFetcher, {
    revalidateIfStale: true,
  });

  const invalidate = () => mutate(cacheKey);

  const createAction = async (data: Partial<Field>) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.createField(campaignId, data);
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  const updateAction = async (
    fieldId: string | number,
    data: Partial<Field>,
  ) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.updateField(campaignId, fieldId, data);
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  const deleteAction = async (fieldId: string | number) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.deleteField(campaignId, fieldId);
    if (result.error) throw new Error(result.error);
    await invalidate();
  };

  return {
    fields: swr.data?.data ?? [],
    count: swr.data?.count ?? 0,
    isLoading: swr.isLoading,
    error: swr.error,
    refetch: invalidate,
    createAction,
    updateAction,
    deleteAction,
  };
}
