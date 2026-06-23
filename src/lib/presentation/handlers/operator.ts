/**
 * Special handler — Painel do Operador (modo apresentação)
 *
 * Cobre TODOS os GETs de `/painel-agentes/*` + o POST de login, devolvendo
 * dados sintéticos coerentes (factory `factories/operator`). Namespace
 * exclusivo do operador — sem colisão com `/dialer/*` (prefixo diferente).
 *
 * @module lib/presentation/handlers/operator
 */

import type { ApiResponse } from "@/lib/api/base";
import type { PaginationState } from "@/types/common";
import {
  buildDemoAgentUser,
  buildLastCallsRaw,
  buildLastEvents,
  buildPauseList,
  buildPhoneContacts,
  buildTodayCalls,
  buildDialerMyCalls,
  buildScheduled,
  buildPendingTabulations,
  buildTabulationForm,
  buildCallbackTabulationForm,
  buildHistory,
  pendingCount,
} from "../factories/operator";

const ok = <T>(data: T): ApiResponse<T> => ({ data, status: 200 });

function paginate<T>(items: T[], params: URLSearchParams): { data: T[]; pagination: PaginationState } {
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const limit = Math.max(1, Number(params.get("limit") ?? 20));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIdx = (page - 1) * limit;
  return {
    data: items.slice(startIdx, startIdx + limit),
    pagination: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

export async function handleOperatorGet<T>(path: string): Promise<ApiResponse<T> | null> {
  const qIdx = path.indexOf("?");
  const params = new URLSearchParams(qIdx >= 0 ? path.slice(qIdx + 1) : "");
  const base = (qIdx >= 0 ? path.slice(0, qIdx) : path).replace(/\/$/, "");

  if (!base.startsWith("/painel-agentes")) return null;

  // Auth / perfil
  if (base === "/painel-agentes/check") return ok(buildDemoAgentUser()) as ApiResponse<T>;
  if (base === "/painel-agentes/profile") return ok(buildDemoAgentUser()) as ApiResponse<T>;

  // Núcleo do dashboard
  if (base === "/painel-agentes/last-calls") return ok(buildLastCallsRaw()) as ApiResponse<T>;
  if (base === "/painel-agentes/last-events") return ok(buildLastEvents()) as ApiResponse<T>;
  if (base === "/painel-agentes/phone-list") return ok(buildPhoneContacts()) as ApiResponse<T>;
  if (base.startsWith("/painel-agentes/pause-list/")) return ok(buildPauseList()) as ApiResponse<T>;

  // Chamadas de hoje (paginado, filtro origin)
  if (base === "/painel-agentes/calls/today") {
    const origin = params.get("origin") ?? "all";
    let items = buildTodayCalls();
    if (origin === "dialer") items = items.filter((c) => c.from_dialer);
    else if (origin === "manual") items = items.filter((c) => !c.from_dialer);
    return ok(paginate(items, params)) as ApiResponse<T>;
  }

  // Discador
  if (base === "/painel-agentes/dialer/my-calls") {
    const paged = paginate(buildDialerMyCalls(), params);
    return ok({ ...paged, pending_count: pendingCount() }) as ApiResponse<T>;
  }
  if (base === "/painel-agentes/dialer/my-scheduled") {
    return ok(paginate(buildScheduled(), params)) as ApiResponse<T>;
  }
  if (base === "/painel-agentes/dialer/pending-tabulations") {
    const items = buildPendingTabulations();
    return ok({ data: items, count: items.length }) as ApiResponse<T>;
  }

  // Forms e history de tabulação
  let m = base.match(/^\/painel-agentes\/dialer\/attempts\/(\d+)\/tabulation$/);
  if (m) {
    const form = buildTabulationForm(Number(m[1]));
    return (form ? ok(form) : ok(buildTabulationForm(5000)!)) as ApiResponse<T>;
  }
  m = base.match(/^\/painel-agentes\/dialer\/callbacks\/(\d+)\/tabulation$/);
  if (m) {
    const form = buildCallbackTabulationForm(Number(m[1]));
    return (form ? ok(form) : ok(buildCallbackTabulationForm(7000)!)) as ApiResponse<T>;
  }
  m = base.match(/^\/painel-agentes\/dialer\/attempts\/(\d+)\/history$/);
  if (m) return ok(buildHistory("attempt", Number(m[1]))) as ApiResponse<T>;
  m = base.match(/^\/painel-agentes\/dialer\/callbacks\/(\d+)\/history$/);
  if (m) return ok(buildHistory("callback", Number(m[1]))) as ApiResponse<T>;

  return null;
}

export async function handleOperatorPost<T>(path: string, _body: unknown): Promise<ApiResponse<T> | null> {
  const base = path.replace(/\/$/, "");
  if (base === "/painel-agentes/login") {
    return ok({ token: "demo-agent-token", data: buildDemoAgentUser() }) as ApiResponse<T>;
  }
  return null;
}
