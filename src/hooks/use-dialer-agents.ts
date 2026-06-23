/**
 * useDialerAgents — vínculo de agentes ↔ campanha.
 *
 * Sub-recurso da campanha. Backend hoje aceita link 1-a-1 via POST/DELETE;
 * para vincular múltiplos, repetimos POSTs em paralelo (Promise.all).
 *
 * @module hooks/use-dialer-agents
 */

"use client";

import { useMemo } from "react";
import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import type { CampaignAgent, CampaignAgentMetrics } from "@/types/dialer";

/**
 * Backend devolve `{data, count}` envelope (não array direto) — descoberto no
 * smoke do PR-A4. Mesmo padrão de dispositions/fields/lists.
 */
interface AgentsResponse {
  data: CampaignAgent[];
  count: number;
}

export function useDialerAgents(campaignId: string | number | null) {
  const cacheKey = campaignId
    ? `/dialer/campaigns/${campaignId}/agents/`
    : null;

  const swr = useSWR<AgentsResponse>(cacheKey, swrFetcher, {
    revalidateIfStale: true,
  });

  // Métricas de chamada por agent_id vêm de um endpoint SEPARADO (controller de
  // CHAMADA, não de vínculo) e são mescladas client-side no roster.
  const statsKey = campaignId
    ? `/dialer/campaigns/${campaignId}/calls/agent-stats`
    : null;
  const statsSwr = useSWR<{ data: Record<string, CampaignAgentMetrics> }>(
    statsKey,
    swrFetcher,
    { revalidateIfStale: true },
  );

  // Memoizado: o SWR mantém referência estável de `data` entre renders, então
  // só recomputamos quando os vínculos ou as métricas realmente mudam. Sem isso,
  // o `.map` gerava um array novo a cada render — qualquer consumidor que use
  // `agents` numa dependência de effect (ex.: AgentLinkDialog) entrava em loop
  // de re-render ("Maximum update depth exceeded").
  const agents: CampaignAgent[] = useMemo(
    () =>
      (swr.data?.data ?? []).map((a) => ({
        ...a,
        metrics: statsSwr.data?.data?.[String(a.agent_id)],
      })),
    [swr.data, statsSwr.data],
  );

  const invalidate = () => mutate(cacheKey);

  const linkAction = async (agentId: number) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.linkCampaignAgent(campaignId, agentId);
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  /**
   * Bulk replace — substitui a lista inteira por `agentIds`. Mais robusto que
   * disparar N POSTs em paralelo: backend usa transação, valida todos os ids
   * em conjunto e retorna `invalid_agent_ids` quando algum é inválido/inativo.
   */
  const replaceAction = async (agentIds: number[]) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.replaceCampaignAgents(campaignId, agentIds);
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  const unlinkAction = async (agentId: number) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.unlinkCampaignAgent(campaignId, agentId);
    if (result.error) throw new Error(result.error);
    await invalidate();
  };

  /** Pausar/retomar/inativar o vínculo. */
  const setStatusAction = async (
    agentId: number,
    status: "ACTIVE" | "PAUSED" | "INACTIVE",
  ) => {
    if (!campaignId) throw new Error("campaignId obrigatório");
    const result = await dialerApi.updateCampaignAgentStatus(
      campaignId,
      agentId,
      status,
    );
    if (result.error) throw new Error(result.error);
    await invalidate();
    return result.data;
  };

  return {
    agents,
    count: swr.data?.count ?? 0,
    isLoading: swr.isLoading,
    error: swr.error,
    refetch: invalidate,
    linkAction,
    replaceAction,
    unlinkAction,
    setStatusAction,
  };
}
