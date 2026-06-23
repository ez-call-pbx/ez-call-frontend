/**
 * Special handler — Department summary (PBX)
 *
 * Mapeia os endpoints de /pbx/departments/{id}/summary/* para os factories
 * que produzem o payload determinístico por departamento. Espelho do handler
 * de ramal (`extension-summary`) mas agregando os ramais do departamento.
 *
 * IMPORTANTE: só captura paths que contenham `/summary/` após o id —
 * as rotas de CRUD de departamentos (`/pbx/departments/`, `/pbx/departments/{id}`)
 * continuam indo pelo handler genérico (retorna null para elas).
 *
 * @module lib/presentation/handlers/department-summary
 */

import type { ApiResponse } from "@/lib/api/base";
import {
  departmentSummaryOverviewFactory,
  departmentMembersFactory,
  departmentHourlyFactory,
  departmentHistoric7dFactory,
  departmentHistoricWeeksFactory,
} from "../factories/pbx-department-summary";

const BASE = "/pbx/departments/";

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
  //        ".../calls/hourly-incoming" | ".../historic/7d" | ".../historic/weeks/30"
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

export async function handleDepartmentSummaryGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const parsed = parsePath(path);
  if (!parsed) return null;

  const { id, rest, qs } = parsed;
  const dateStart = qs.get("date_start") || undefined;

  if (rest === "overview") {
    return ok(departmentSummaryOverviewFactory(id, dateStart) as unknown as T);
  }
  if (rest === "members") {
    return ok(departmentMembersFactory(id, dateStart) as unknown as T);
  }
  if (rest === "calls/hourly-outgoing") {
    return ok(
      departmentHourlyFactory(id, "outgoing", dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-incoming") {
    return ok(
      departmentHourlyFactory(id, "incoming", dateStart) as unknown as T,
    );
  }
  if (rest === "calls/hourly-internal") {
    return ok(
      departmentHourlyFactory(id, "internal", dateStart) as unknown as T,
    );
  }
  if (rest === "historic/7d") {
    return ok(departmentHistoric7dFactory(id) as unknown as T);
  }
  if (rest.startsWith("historic/weeks/")) {
    const d = Number(rest.slice("historic/weeks/".length)) || 30;
    return ok(departmentHistoricWeeksFactory(id, d) as unknown as T);
  }
  return null;
}
