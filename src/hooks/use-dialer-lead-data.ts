"use client";

/**
 * useDialerLeadData
 *
 * Busca read-only dos dados completos de um lead (identificação + campos + disposition)
 * para a aba "Dados" do Lead 360. Só busca quando a aba abre (key condicional).
 *
 * @module hooks/use-dialer-lead-data
 */

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type { DialerLeadData } from "@/types/dialer";

export function useDialerLeadData(
  campaignId: string | number | null,
  leadId: number | null,
  enabled: boolean,
) {
  const key =
    enabled && campaignId != null && leadId != null
      ? `/dialer/campaigns/${campaignId}/leads/${leadId}`
      : null;

  const { data, error, isLoading } = useSWR<DialerLeadData>(key, swrFetcher);

  return {
    data,
    isLoading: !!key && isLoading,
    error: error ? "Falha ao carregar os dados do lead." : null,
  };
}
