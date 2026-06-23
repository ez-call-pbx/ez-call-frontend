/**
 * Special handler — Project summary (Call Center)
 *
 * Mapeia os endpoints de /callcenter/projects/{id}/summary/* para os factories
 * que produzem o payload determinístico por projeto. Espelho do handler do
 * agente (`agent-summary`) mas agregando os agentes do projeto.
 *
 * IMPORTANTE: só captura paths que contenham `/summary/` após o id —
 * as rotas de CRUD de projetos (`/callcenter/projects/`, `/callcenter/projects/{id}`)
 * continuam indo pelo handler genérico (retorna null para elas).
 *
 * @module lib/presentation/handlers/project-summary
 */

import type { ApiResponse } from "@/lib/api/base";
import {
  projectSummaryOverviewFactory,
  projectMembersFactory,
  projectHourlyFactory,
  projectLocksTodayFactory,
  projectHistoric7dFactory,
  projectHistoricWeeksFactory,
  projectHistoricLocksFactory,
} from "../factories/call-center-project-summary";

const BASE = "/callcenter/projects/";

interface Parsed {
  id: string;
  rest: string;
  qs: URLSearchParams;
}

function parsePath(path: string): Parsed | null {
  const [pure, queryStr] = path.split("?");
  if (!pure.startsWith(BASE)) return null;
  const tail = pure.slice(BASE.length).replace(/\/$/, "");
  // tail = "{id}/summary/overview" | ".../members" |
  //        ".../calls/hourly-incoming" | ".../locks/today" |
  //        ".../historic/7d" | ".../historic/weeks/30" | ".../historic/locks/30"
  // Exige que o segundo segmento seja "summary" — protege rotas de CRUD.
  const m = tail.match(/^([^/]+)\/summary\/(.+)$/);
  if (!m) return null; // não é rota de resumo → deixa o CRUD genérico tratar
  return {
    id: m[1],
    rest: m[2],
    qs: new URLSearchParams(queryStr ?? ""),
  };
}

function ok<T>(data: T): ApiResponse<T> {
  return { data, status: 200 };
}

export async function handleProjectSummaryGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const parsed = parsePath(path);
  if (!parsed) return null;

  const { id, rest, qs } = parsed;
  const dateStart = qs.get("date_start") || undefined;

  if (rest === "overview") {
    return ok(projectSummaryOverviewFactory(id, dateStart) as unknown as T);
  }
  if (rest === "members") {
    return ok(projectMembersFactory(id, dateStart) as unknown as T);
  }
  if (rest === "calls/hourly-outgoing") {
    return ok(
      projectHourlyFactory(id, "outgoing", dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-incoming") {
    return ok(
      projectHourlyFactory(id, "incoming", dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-internal") {
    return ok(
      projectHourlyFactory(id, "internal", dateStart) as unknown as T,
    );
  }
  if (rest === "locks/today") {
    return ok(projectLocksTodayFactory(id, dateStart) as unknown as T);
  }
  if (rest === "historic/7d") {
    return ok(projectHistoric7dFactory(id) as unknown as T);
  }
  if (rest.startsWith("historic/weeks/")) {
    const d = Number(rest.slice("historic/weeks/".length)) || 30;
    return ok(projectHistoricWeeksFactory(id, d) as unknown as T);
  }
  if (rest.startsWith("historic/locks/")) {
    const d = Number(rest.slice("historic/locks/".length)) || 30;
    return ok(projectHistoricLocksFactory(id, d) as unknown as T);
  }
  return null;
}
