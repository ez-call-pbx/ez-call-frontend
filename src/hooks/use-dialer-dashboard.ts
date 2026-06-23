/**
 * useDialerDashboard — overview global do discador (Escopo B Frente B.1).
 *
 * Polling 5s (mesmo do tick do dialer). `enabled=false` desliga (ex.: usuário
 * em outra aba). SWR já dedupa requests sobrepostos automaticamente.
 *
 * @module hooks/use-dialer-dashboard
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type { DialerDashboard } from "@/types/dialer";

const POLL_INTERVAL_MS = 5_000;

export function useDialerDashboard(enabled: boolean = true) {
  return useSWR<DialerDashboard>(
    enabled ? "/dialer/overview" : null,
    swrFetcher,
    {
      refreshInterval: enabled ? POLL_INTERVAL_MS : 0,
      revalidateOnFocus: true,
      dedupingInterval: 1_000,
    },
  );
}
