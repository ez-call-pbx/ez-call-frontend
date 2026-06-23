"use client";

import useSWR from "swr";
import { dialerApi } from "@/lib/api/dialer";

/**
 * Lista de URAs (ivr_details) no formato {value,label} para o Select da
 * campanha URA. Consome `GET /dialer/ivrs/list` (sem barra final) via `dialerApi`.
 *
 * @module hooks/use-dialer-ivrs
 */
export function useIvrOptions() {
  return useSWR(
    "dialer-ivrs-options",
    async () => {
      const res = await dialerApi.listIvrOptions();
      if (res.error) throw new Error(res.error);
      return res.data ?? [];
    },
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
    },
  );
}
