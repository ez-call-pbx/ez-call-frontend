/**
 * Ranking — hook de dados
 *
 * Busca UMA vez todas as linhas sintéticas do período (mode=total, sem
 * paginação real via limit alto), herdando o range da tela. SWR direto (não
 * `useGenericData`) — é um fetch singleton, não uma listagem paginada.
 * Só busca quando `enabled` (modal aberto) e há range completo.
 *
 * @module modules/common/synthetic-ranking/use-synthetic-ranking
 */

"use client";

import useSWR from "swr";
import { pbxApi } from "@/lib/api/pbx";
import { callCenterApi } from "@/lib/api/call-center";
import type { ReportType } from "./ranking-metrics";
import type { SyntheticRankingRow } from "./build-ranking";

/** Limite alto p/ trazer todos os ramais numa página (cardinalidade pequena). */
const RANKING_LIMIT = 10000;

export function useSyntheticRanking(
  reportType: ReportType,
  range: { start_date?: string; end_date?: string },
  enabled: boolean,
) {
  const start = range.start_date ?? null;
  const end = range.end_date ?? null;
  const key =
    enabled && start && end
      ? `synthetic-ranking:${reportType}:${start}:${end}`
      : null;

  return useSWR<SyntheticRankingRow[]>(
    key,
    async () => {
      const params = new URLSearchParams({
        mode: "total",
        limit: String(RANKING_LIMIT),
        start_date: start as string,
        end_date: end as string,
      }).toString();

      const api = reportType === "pbx" ? pbxApi : callCenterApi;
      const res = await api.getSynthetic(params);
      if (res.error || !res.data) {
        throw new Error(res.error ?? "Falha ao carregar o ranking.");
      }
      const body = res.data as { data?: SyntheticRankingRow[] };
      return body.data ?? [];
    },
    { revalidateOnFocus: false },
  );
}
