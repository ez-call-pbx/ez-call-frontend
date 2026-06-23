/**
 * usePbxExtensionSummary
 *
 * Conjunto de hooks SWR que abastecem a página
 * /pbx/extensions/{extension}/summary. Espelho enxuto do resumo do operador
 * (use-call-center-agent-summary): só dados de chamada — sem eventos/jornada/
 * bloqueios. Cada bloco tem seu hook para carregar em paralelo (SWR dedup'a).
 *
 * @module hooks/use-pbx-extension-summary
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  ExtensionSummaryOverview,
  ExtensionHourlyCall,
  ExtensionHistoricDay,
  ExtensionHistoricWeek,
  ExtensionHistoricResponse,
} from "@/types/pbx";

const BASE = "/pbx/extensions";

function qs(dateStart?: string) {
  return dateStart ? `?date_start=${encodeURIComponent(dateStart)}` : "";
}

/** KPIs do dia + device state + ficha do ramal. */
export function useExtensionSummaryOverview(
  extension: string | null,
  dateStart?: string,
) {
  const key = extension
    ? `${BASE}/${extension}/summary/overview${qs(dateStart)}`
    : null;
  return useSWR<ExtensionSummaryOverview>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

type Direction = "outgoing" | "incoming" | "internal";

/** Chamadas por hora do dia, por direção. Usado no AreaChart "Evolução". */
export function useExtensionSummaryHourly(
  extension: string | null,
  direction: Direction,
  dateStart?: string,
) {
  const key = extension
    ? `${BASE}/${extension}/summary/calls/hourly-${direction}${qs(dateStart)}`
    : null;
  return useSWR<ExtensionHourlyCall[]>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/** Histórico: últimos 7 dias (dia-a-dia). */
export function useExtensionSummaryHistoric7d(extension: string | null) {
  const key = extension
    ? `${BASE}/${extension}/summary/historic/7d`
    : null;
  return useSWR<ExtensionHistoricResponse<ExtensionHistoricDay>>(
    key,
    swrFetcher,
    { revalidateOnFocus: false },
  );
}

/**
 * Histórico semanal: últimos `days` dias (cap [7, 90] — janela de retenção de
 * `report_synthetic`). Agregação por semana ISO no backend.
 */
export function useExtensionSummaryHistoricWeeks(
  extension: string | null,
  days: number,
) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = extension
    ? `${BASE}/${extension}/summary/historic/weeks/${safeDays}`
    : null;
  return useSWR<ExtensionHistoricResponse<ExtensionHistoricWeek>>(
    key,
    swrFetcher,
    { revalidateOnFocus: false },
  );
}
