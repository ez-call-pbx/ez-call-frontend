"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  DepartmentSummaryOverview,
  DepartmentMembersResponse,
  ExtensionHourlyCall,
  ExtensionHistoricDay,
  ExtensionHistoricWeek,
  ExtensionHistoricResponse,
} from "@/types/pbx";

/**
 * Hooks SWR para o Resumo de Departamento (PBX).
 * Espelha use-pbx-extension-summary, base /pbx/departments.
 *
 * @module hooks/use-pbx-department-summary
 */

const BASE = "/pbx/departments";

function qs(dateStart?: string) {
  return dateStart ? `?date_start=${encodeURIComponent(dateStart)}` : "";
}

export function useDepartmentSummaryOverview(id: string | null, dateStart?: string) {
  const key = id ? `${BASE}/${id}/summary/overview${qs(dateStart)}` : null;
  return useSWR<DepartmentSummaryOverview>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

export function useDepartmentSummaryMembers(id: string | null, dateStart?: string) {
  const key = id ? `${BASE}/${id}/summary/members${qs(dateStart)}` : null;
  return useSWR<DepartmentMembersResponse>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

type Direction = "outgoing" | "incoming" | "internal";

export function useDepartmentSummaryHourly(
  id: string | null,
  direction: Direction,
  dateStart?: string,
) {
  const key = id ? `${BASE}/${id}/summary/calls/hourly-${direction}${qs(dateStart)}` : null;
  return useSWR<ExtensionHourlyCall[]>(key, swrFetcher, { revalidateOnFocus: false });
}

export function useDepartmentSummaryHistoric7d(id: string | null) {
  const key = id ? `${BASE}/${id}/summary/historic/7d` : null;
  return useSWR<ExtensionHistoricResponse<ExtensionHistoricDay>>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

export function useDepartmentSummaryHistoricWeeks(id: string | null, days: number) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = id ? `${BASE}/${id}/summary/historic/weeks/${safeDays}` : null;
  return useSWR<ExtensionHistoricResponse<ExtensionHistoricWeek>>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}
