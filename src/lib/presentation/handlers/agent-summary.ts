/**
 * Special handler — Agent summary
 *
 * Mapeia os endpoints de /callcenter/agent/summary/{id}/* (6 variantes)
 * para os factories que produzem o payload determinístico por agentId.
 *
 * Reaproveita `callCenterAgentsFactory()` (mesma fonte da tabela de
 * operadores) — agentId → nome/extension/projeto coerentes cross-view.
 *
 * @module lib/presentation/handlers/agent-summary
 */

import type { ApiResponse } from "@/lib/api/base";
import {
  agentSummaryOverviewFactory,
  agentSummaryEventsFactory,
  agentSummaryHourlyFactory,
  agentSummaryHistoric7dFactory,
  agentSummaryHistoricWeeksFactory,
  agentSummaryLocksTodayFactory,
  agentSummaryHistoricLocksFactory,
} from "../factories/call-center-agent-summary";

const BASE = "/callcenter/agent/summary/";

interface Parsed {
  id: string;
  rest: string;
  qs: URLSearchParams;
}

function parsePath(path: string): Parsed | null {
  const [pure, queryStr] = path.split("?");
  if (!pure.startsWith(BASE)) return null;
  const tail = pure.slice(BASE.length).replace(/\/$/, "");
  // tail = "{id}/overview" | "{id}/events" | "{id}/calls" |
  //        "{id}/calls/hourly-incoming" | "{id}/historic/7d" |
  //        "{id}/historic/months/6"
  const slash = tail.indexOf("/");
  if (slash < 0) return null;
  const id = tail.slice(0, slash);
  const rest = tail.slice(slash + 1);
  return {
    id,
    rest,
    qs: new URLSearchParams(queryStr ?? ""),
  };
}

function ok<T>(data: T): ApiResponse<T> {
  return { data, status: 200 };
}

export async function handleAgentSummaryGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const parsed = parsePath(path);
  if (!parsed) return null;

  const { id, rest, qs } = parsed;
  const dateStart = qs.get("date_start") || undefined;

  if (rest === "overview") {
    return ok(agentSummaryOverviewFactory(id, dateStart) as unknown as T);
  }
  if (rest === "events") {
    return ok(agentSummaryEventsFactory(id, dateStart) as unknown as T);
  }
  if (rest === "calls" || rest === "calls/") {
    // /calls/ — resumo sintético; espelha o shape do CdrRecentSynthetic
    // (total_calls/answered_calls/total_call_duration/total_talk_time/...).
    // A view do v2 não consome esse endpoint diretamente — overview faz —
    // mas mantemos coerência para callers externos (cURL, debug, etc).
    const overview = agentSummaryOverviewFactory(id, dateStart);
    const buildSummary = (dir: "incoming" | "internal" | "outgoing") => {
      const block = overview.calls[dir];
      const totalCalls = block.total;
      const answered = block.answered;
      const totalDur = Math.round(
        (overview.calls.duration_sec * totalCalls) /
          Math.max(overview.calls.total, 1),
      );
      const totalTalk = Math.round(
        (overview.calls.billsec_sum * totalCalls) /
          Math.max(overview.calls.total, 1),
      );
      return {
        extension: overview.agent.extension,
        total_calls: totalCalls,
        answered_calls: answered,
        unanswered_calls: Math.max(0, totalCalls - answered),
        total_call_duration: totalDur,
        total_talk_time: totalTalk,
        total_ring_time: Math.max(0, totalDur - totalTalk),
        tma: totalCalls > 0 ? Math.round(totalDur / totalCalls) : null,
      };
    };
    return ok({
      incoming: buildSummary("incoming"),
      internal: buildSummary("internal"),
      outgoing: buildSummary("outgoing"),
    } as unknown as T);
  }
  if (rest === "calls/hourly-outgoing") {
    return ok(agentSummaryHourlyFactory(id, "outgoing", dateStart) as unknown as T);
  }
  if (rest === "calls/hourly-incoming") {
    return ok(agentSummaryHourlyFactory(id, "incoming", dateStart) as unknown as T);
  }
  if (rest === "calls/hourly-internal") {
    return ok(agentSummaryHourlyFactory(id, "internal", dateStart) as unknown as T);
  }
  if (rest === "historic/7d") {
    return ok(agentSummaryHistoric7dFactory(id) as unknown as T);
  }
  if (rest.startsWith("historic/weeks/")) {
    const d = Number(rest.slice("historic/weeks/".length)) || 30;
    return ok(agentSummaryHistoricWeeksFactory(id, d) as unknown as T);
  }
  if (rest === "locks/today") {
    return ok(agentSummaryLocksTodayFactory(id, dateStart) as unknown as T);
  }
  if (rest.startsWith("historic/locks/")) {
    const d = Number(rest.slice("historic/locks/".length)) || 30;
    return ok(agentSummaryHistoricLocksFactory(id, d) as unknown as T);
  }
  return null;
}
