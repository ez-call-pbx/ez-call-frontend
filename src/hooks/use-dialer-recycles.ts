/**
 * useDialerRecycles — reciclagem de leads sem-sucesso de uma campanha.
 *
 * Junta o preview (desfechos elegíveis + contagem) e o histórico de rodadas
 * (com métricas derivadas) num único hook, mais a ação `recycleAction`.
 *
 * Após reciclar, revalida: o próprio preview (esvazia os baldes consumidos), o
 * histórico (entra a nova rodada), o detalhe da campanha (key crua, igual ao
 * `use-dialer-campaigns`) e o overview ao vivo (leads voltam a discar), e
 * invalida o prefixo `dialer-campaigns` (lista paginada).
 *
 * Rotas SEM barra final (Slim estrito; memória `feedback_trailing_slash_routes`).
 *
 * @module hooks/use-dialer-recycles
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import { invalidateAllForPrefix, refetchKey } from "./use-generic-cache";
import type { RecyclePreview, RecycleRow } from "@/types/dialer";

export function useDialerRecycles(campaignId: string | number | null) {
  const previewKey = campaignId
    ? `/dialer/campaigns/${campaignId}/recycle/preview`
    : null;
  const listKey = campaignId
    ? `/dialer/campaigns/${campaignId}/recycles`
    : null;

  const preview = useSWR<RecyclePreview>(previewKey, swrFetcher, {
    revalidateIfStale: true,
  });
  const list = useSWR<RecycleRow[]>(listKey, swrFetcher, {
    revalidateIfStale: true,
  });

  const recycleAction = async (outcomes: string[]) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const r = await dialerApi.recycle(campaignId, outcomes);
    if (r.error) throw new Error(r.error);
    await refetchKey(previewKey);
    await refetchKey(listKey);
    await refetchKey(`/dialer/campaigns/${campaignId}`); // detalhe (key crua)
    await refetchKey(`/dialer/campaigns/${campaignId}/overview`); // KPIs ao vivo
    await invalidateAllForPrefix("dialer-campaigns"); // lista paginada
    return r.data;
  };

  return { preview, list, recycleAction };
}
