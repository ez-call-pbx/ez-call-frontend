/**
 * useDialerLeads — drilldown paginado de leads de uma campanha (Escopo B).
 *
 * Read-only no MVP do B.3. Reusa `useGenericData` (mesmo padrão de
 * useDialerCampaigns) com `immutableFilters: { campaign_id }` — backend já
 * filtra na URL, mas o `useGenericData` não conhece path params dinâmicos,
 * então uso uma trick: o `fetcher` recebe só os query params e monta a URL
 * com o `campaignId` capturado no closure.
 *
 * @module hooks/use-dialer-leads
 */

"use client";

import { dialerApi } from "@/lib/api/dialer";
import { useGenericData } from "./use-generic";
import type { Lead } from "@/types/dialer";

export function useDialerLeads(
  campaignId: string | number | null,
  opts: { listId?: string | null; recycleId?: string | null } = {},
) {
  return useGenericData<Lead>({
    fetcher: (params) =>
      campaignId
        ? dialerApi.listCampaignLeads(campaignId, params)
        : Promise.resolve({
            data: {
              data: [],
              pagination: {
                page: 1,
                limit: 20,
                total: 0,
                totalPages: 0,
                hasNext: false,
                hasPrev: false,
              },
            },
          }),
    cacheKeyPrefix: `dialer-leads-${campaignId ?? "none"}`,
    defaultSortBy: "created_at",
    defaultSortOrder: "DESC",
    enabled: campaignId !== null,
    // Aba dentro do detalhe: NÃO sincroniza filtros na URL (evita guerra com ?tab=).
    syncUrl: false,
    // Switch "ocultar arquivados" é um view-toggle — não conta no badge de filtros ativos.
    hiddenFilterKeys: ["hide_archived"],
    // Deep-link das abas Mailing ("Ver leads" → list_id) e Reciclagens (→ recycle_id) entra como filtro inicial.
    initialFilters: {
      ...(opts.listId ? { list_id: opts.listId } : {}),
      ...(opts.recycleId ? { recycle_id: opts.recycleId } : {}),
    },
  });
}

/** Ação de criar lead manual — usada pelo modal "Novo lead". */
export function useDialerLeadActions() {
  const createLeadAction = async (
    campaignId: string | number,
    body: object,
  ) => {
    const result = await dialerApi.createLead(campaignId, body);
    if (result.error) throw new Error(result.error);
    return result.data;
  };
  return { createLeadAction };
}
