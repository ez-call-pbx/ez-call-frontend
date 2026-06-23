"use client";

/**
 * useDialerLeadAttempts
 *
 * Busca read-only das tentativas (attempts) de um lead para a timeline de auditoria.
 * Não-paginado: o conjunto por-lead é pequeno e limitado.
 *
 * @module hooks/use-dialer-lead-attempts
 */

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type { DialerLeadAttempt } from "@/types/dialer";

export function useDialerLeadAttempts(
  campaignId: string | number | null,
  leadId: number | null,
  enabled: boolean,
) {
  const key =
    enabled && campaignId != null && leadId != null
      ? `/dialer/campaigns/${campaignId}/leads/${leadId}/attempts`
      : null;

  const { data, error, isLoading } = useSWR<DialerLeadAttempt[]>(key, swrFetcher);

  return {
    attempts: data ?? [],
    isLoading: !!key && isLoading,
    error: error ? "Falha ao carregar o histórico do lead." : null,
  };
}
