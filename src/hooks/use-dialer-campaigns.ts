/**
 * useDialerCampaigns — CRUD de campanhas do Discador.
 *
 * Espelha o padrão de `useCcProjects` (call-center): lista paginada via
 * `useGenericData`, detalhe via `useSWR`, mutations invalidam o cache do prefixo.
 *
 * Cache key prefix: `dialer-campaigns`.
 *
 * @module hooks/use-dialer-campaigns
 */

"use client";

import useSWR, { type SWRConfiguration } from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import { useGenericData } from "./use-generic";
import {
  invalidateAllForPrefix,
  invalidateItemForPrefix,
  refetchKey,
} from "./use-generic-cache";
import type { Campaign, CampaignOverview, CampaignStatus } from "@/types/dialer";

const OVERVIEW_POLL_MS = 5_000;

/**
 * Chave SWR do detalhe (URL crua). `useCampaign` e as mutations precisam usar a
 * MESMA string: o detalhe NÃO segue o esquema de keys do `useGenericData`
 * (`dialer-campaigns-*`), então `invalidate*ForPrefix` não o alcança. Sem
 * revalidar esta chave explicitamente, o header do detalhe (status/botão) fica
 * stale após `changeStatusAction`/`updateAction`.
 */
const campaignDetailKey = (id: string | number) => `/dialer/campaigns/${id}`;

/**
 * KPIs ao vivo de uma campanha (Escopo B).
 *
 * Polling fixo a cada 5s, igual ao tick do dialer Node — mantém os números
 * "agora-ish" sem custo absurdo (SQL barato + 1 GET no Redis por chamada).
 * Para desligar (ex.: usuário saiu da aba), passe `enabled=false`.
 */
export function useDialerCampaignOverview(
  campaignId: string | number | null,
  enabled: boolean = true,
) {
  const key =
    campaignId && enabled ? `/dialer/campaigns/${campaignId}/overview` : null;
  return useSWR<CampaignOverview>(key, swrFetcher, {
    refreshInterval: enabled ? OVERVIEW_POLL_MS : 0,
    revalidateOnFocus: true,
    dedupingInterval: 1_000,
  });
}

function useDialerCampaignsList() {
  return useGenericData<Campaign>({
    fetcher: (params) => dialerApi.listCampaigns(params),
    cacheKeyPrefix: "dialer-campaigns",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

function useDialerCampaignActions() {
  const useCampaign = (
    id: string | number | null,
    options?: SWRConfiguration<Campaign>,
  ) =>
    useSWR<Campaign>(id ? campaignDetailKey(id) : null, swrFetcher, {
      revalidateIfStale: true,
      ...options,
    });

  const createAction = async (data: Partial<Campaign>) => {
    const result = await dialerApi.createCampaign(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("dialer-campaigns");
    return result.data;
  };

  const updateAction = async (
    id: string | number,
    data: Partial<Campaign>,
  ) => {
    const result = await dialerApi.updateCampaign(id, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("dialer-campaigns");
    await invalidateItemForPrefix("dialer-campaigns", String(id));
    await refetchKey(campaignDetailKey(id)); // revalida o detalhe (key crua)
    return result.data;
  };

  /** Atalho "ativar/pausar/arquivar" sem abrir o form completo. */
  const changeStatusAction = async (
    id: string | number,
    status: CampaignStatus,
  ) => {
    const result = await dialerApi.updateCampaignStatus(id, status);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("dialer-campaigns");
    await invalidateItemForPrefix("dialer-campaigns", String(id));
    await refetchKey(campaignDetailKey(id)); // revalida o detalhe (key crua)
    return result.data;
  };

  const deleteAction = async (id: string | number) => {
    const result = await dialerApi.deleteCampaign(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("dialer-campaigns", String(id));
    await invalidateAllForPrefix("dialer-campaigns");
  };

  const unstickAction = async (id: string | number) => {
    const result = await dialerApi.unstickCampaign(id);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("dialer-campaigns");
    await refetchKey(campaignDetailKey(id)); // revalida o detalhe (key crua)
    await refetchKey(`/dialer/campaigns/${id}/overview`); // overview reflete os leads reconciliados
    return result.data;
  };

  return {
    useCampaign,
    createAction,
    updateAction,
    changeStatusAction,
    deleteAction,
    unstickAction,
  };
}

export function useDialerCampaigns() {
  return { ...useDialerCampaignsList(), ...useDialerCampaignActions() };
}
