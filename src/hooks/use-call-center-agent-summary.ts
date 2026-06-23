/**
 * useCallCenterAgentSummary
 *
 * Conjunto de hooks SWR que abastecem a página
 * /call-center/agents/{id}/summary. Cada bloco da página tem seu
 * próprio hook para não bloquear o render — os endpoints carregam em
 * paralelo (SWR já dedup'a chaves iguais).
 *
 * @module hooks/use-call-center-agent-summary
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  AgentSummaryOverview,
  AgentDailyEventsPayload,
  AgentCallsIndex,
  AgentHourlyCall,
  AgentHistoricDay,
  AgentHistoricWeek,
  AgentHistoricResponse,
  AgentLocksTodayPayload,
  AgentLocksHistoric,
  AgentLiveStatusResponse,
} from "@/types/call-center";

function qs(dateStart?: string) {
  return dateStart ? `?date_start=${encodeURIComponent(dateStart)}` : "";
}

/** KPIs do dia + status atual + ficha do agente. */
export function useAgentSummaryOverview(id: string | null, dateStart?: string) {
  const key = id
    ? `/callcenter/agent/summary/${id}/overview${qs(dateStart)}`
    : null;
  return useSWR<AgentSummaryOverview>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

/** Eventos LOGIN/PAUSA do dia (tabela "Eventos do Dia"). */
export function useAgentSummaryEvents(id: string | null, dateStart?: string) {
  const key = id
    ? `/callcenter/agent/summary/${id}/events${qs(dateStart)}`
    : null;
  return useSWR<AgentDailyEventsPayload>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

/** Resumo sintético das chamadas (incoming/internal/outgoing) do dia. */
export function useAgentSummaryCalls(id: string | null, dateStart?: string) {
  const key = id
    ? `/callcenter/agent/summary/${id}/calls/${qs(dateStart)}`
    : null;
  return useSWR<AgentCallsIndex>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

type Direction = "outgoing" | "incoming" | "internal";

/** Chamadas por hora do dia, por direção. Usado no AreaChart "Evolução". */
export function useAgentSummaryHourly(
  id: string | null,
  direction: Direction,
  dateStart?: string,
) {
  const key = id
    ? `/callcenter/agent/summary/${id}/calls/hourly-${direction}${qs(dateStart)}`
    : null;
  return useSWR<AgentHourlyCall[]>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/** Histórico: últimos 7 dias (dia-a-dia). */
export function useAgentSummaryHistoric7d(id: string | null) {
  const key = id ? `/callcenter/agent/summary/${id}/historic/7d` : null;
  return useSWR<AgentHistoricResponse<AgentHistoricDay>>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/**
 * Histórico semanal: últimos `days` dias (cap [7, 90] — janela de retenção
 * de `report_synthetic_cc`). Agregação por semana ISO no backend.
 */
export function useAgentSummaryHistoricWeeks(
  id: string | null,
  days: number,
) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = id
    ? `/callcenter/agent/summary/${id}/historic/weeks/${safeDays}`
    : null;
  return useSWR<AgentHistoricResponse<AgentHistoricWeek>>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/**
 * Bloqueios do dia — resolvidos (unlocks no dia) + em curso (pausas ABERTAS
 * que estouraram limit+tolerance). Refresh frequente porque o estado "em
 * curso" muda em tempo real.
 */
export function useAgentSummaryLocksToday(id: string | null) {
  const key = id ? `/callcenter/agent/summary/${id}/locks/today` : null;
  return useSWR<AgentLocksTodayPayload>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 30_000,
  });
}

/**
 * Histórico de bloqueios — KPIs agregados (total, tempo médio, top 3 pausas).
 * `days` clampado em [7, 90].
 */
export function useAgentSummaryHistoricLocks(
  id: string | null,
  days: number,
) {
  const safeDays = Math.min(90, Math.max(7, days));
  const key = id
    ? `/callcenter/agent/summary/${id}/historic/locks/${safeDays}`
    : null;
  return useSWR<AgentLocksHistoric>(key, swrFetcher, {
    revalidateOnFocus: false,
  });
}

/**
 * Status AO VIVO do agente (só Redis: login/pausa/lock/device). Polling curto
 * porque é barato (sem AMI). Dirige o cabeçalho do Resumo do Operador.
 */
export function useAgentLiveStatus(id: string | null) {
  const key = id ? `/callcenter/agent/summary/${id}/live-status` : null;
  return useSWR<AgentLiveStatusResponse>(key, swrFetcher, {
    revalidateOnFocus: false,
    refreshInterval: 8_000,
  });
}
