/**
 * useCallCenterProjectSummary
 *
 * Conjunto de hooks SWR que abastecem a página
 * /call-center/projects/{id}/summary. Cada bloco da página tem seu
 * próprio hook para não bloquear o render — os endpoints carregam em
 * paralelo (SWR já dedup'a chaves iguais).
 *
 * @module hooks/use-call-center-project-summary
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  ProjectSummaryOverview,
  ProjectMembersResponse,
  ProjectLocksTodayPayload,
  AgentHourlyCall,
  AgentHistoricDay,
  AgentHistoricWeek,
  AgentHistoricResponse,
  AgentLocksHistoric,
} from "@/types/call-center";

const BASE = "/callcenter/projects";

function qs(dateStart?: string) {
  return dateStart ? `?date_start=${encodeURIComponent(dateStart)}` : "";
}

/** KPIs do dia + rollup de status + ficha do projeto. */
export function useProjectSummaryOverview(id: string | null, dateStart?: string) {
  const key = id ? `${BASE}/${id}/summary/overview${qs(dateStart)}` : null;
  return useSWR<ProjectSummaryOverview>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

/** Ranking de agentes do projeto (ao vivo + hoje). */
export function useProjectSummaryMembers(id: string | null, dateStart?: string) {
  const key = id ? `${BASE}/${id}/summary/members${qs(dateStart)}` : null;
  return useSWR<ProjectMembersResponse>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

type Direction = "outgoing" | "incoming" | "internal";

/** Chamadas por hora do dia, por direção. Usado no AreaChart "Evolução". */
export function useProjectSummaryHourly(
  id: string | null,
  direction: Direction,
  dateStart?: string,
) {
  const key = id ? `${BASE}/${id}/summary/calls/hourly-${direction}${qs(dateStart)}` : null;
  return useSWR<AgentHourlyCall[]>(key, swrFetcher, { revalidateOnFocus: false });
}

/**
 * Bloqueios do dia — resolvidos + em curso. Refresh frequente porque o estado
 * "em curso" muda em tempo real. Inclui `agent_id`/`agent_name` por linha.
 */
export function useProjectSummaryLocksToday(id: string | null, dateStart?: string) {
  const key = id ? `${BASE}/${id}/summary/locks/today${qs(dateStart)}` : null;
  return useSWR<ProjectLocksTodayPayload>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

/** Histórico: últimos 7 dias (dia-a-dia). */
export function useProjectSummaryHistoric7d(id: string | null) {
  const key = id ? `${BASE}/${id}/summary/historic/7d` : null;
  return useSWR<AgentHistoricResponse<AgentHistoricDay>>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/**
 * Histórico semanal: últimos `days` dias (cap [7, 90]).
 * Agregação por semana ISO no backend.
 */
export function useProjectSummaryHistoricWeeks(id: string | null, days: number) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = id ? `${BASE}/${id}/summary/historic/weeks/${safeDays}` : null;
  return useSWR<AgentHistoricResponse<AgentHistoricWeek>>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/**
 * Histórico de bloqueios — KPIs agregados (total, tempo médio, top 3 pausas).
 * `days` clampado em [7, 90].
 */
export function useProjectSummaryHistoricLocks(id: string | null, days: number) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = id ? `${BASE}/${id}/summary/historic/locks/${safeDays}` : null;
  return useSWR<AgentLocksHistoric>(key, swrFetcher, { revalidateOnFocus: false });
}
