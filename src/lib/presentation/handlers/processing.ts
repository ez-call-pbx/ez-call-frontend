/**
 * Special handler — Saúde do Processamento (modo apresentação)
 *
 * Dados fake coerentes para o dashboard em Configurações: status das pipelines
 * (tick/noturno saudáveis), gráfico de 30 dias e tabela do call_processed_log.
 * Determinístico: contagens por dia via PRNG seedado pela data (não tremem entre
 * os refreshes do SWR). Fins de semana entram como "sem registros".
 *
 * @module lib/presentation/handlers/processing
 */

import type { ApiResponse } from "@/lib/api/base";
import type { ProcessingSummaryPoint } from "@/types/processing";

const BASE_NOW = Date.now();
const DAY = 86_400_000;
const ok = <T>(data: T): ApiResponse<T> => ({ data, status: 200 });

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r: () => number, a: number, b: number) =>
  a + Math.floor(r() * (b - a + 1));

function ymdDaysAgo(i: number): string {
  return new Date(BASE_NOW - i * DAY).toISOString().slice(0, 10);
}
function isWeekend(ymd: string): boolean {
  const dow = new Date(ymd + "T12:00:00").getDay();
  return dow === 0 || dow === 6;
}

interface DayRow {
  date: string;
  status: "processed" | "no_records";
  incoming: number;
  outgoing: number;
  answered_in_queue: number;
  abandoned_in_queue: number;
  internal_incoming: number;
  internal_outgoing: number;
  abandoned_in_ivr: number;
  analytical_cc: number;
  analytical_pbx: number;
  synthetic_cc: number;
  synthetic_pbx: number;
  sla: number;
}

function dayRow(i: number): DayRow {
  const date = ymdDaysAgo(i);
  const zero: DayRow = {
    date,
    status: "no_records",
    incoming: 0,
    outgoing: 0,
    answered_in_queue: 0,
    abandoned_in_queue: 0,
    internal_incoming: 0,
    internal_outgoing: 0,
    abandoned_in_ivr: 0,
    analytical_cc: 0,
    analytical_pbx: 0,
    synthetic_cc: 0,
    synthetic_pbx: 0,
    sla: 0,
  };
  if (isWeekend(date)) return zero;

  const r = rng(20260000 + Number(date.replace(/-/g, "")));
  const outgoing = between(r, 30, 120);
  const answered = between(r, 20, 90);
  const abandoned = between(r, 2, 25);
  const incoming = between(r, 0, 8);
  const ii = between(r, 0, 6);
  const io = between(r, 0, 6);
  return {
    date,
    status: "processed",
    incoming,
    outgoing,
    answered_in_queue: answered,
    abandoned_in_queue: abandoned,
    internal_incoming: ii,
    internal_outgoing: io,
    abandoned_in_ivr: between(r, 0, 3),
    analytical_cc: answered + abandoned + incoming,
    analytical_pbx: ii + io,
    synthetic_cc: between(r, 5, 15),
    synthetic_pbx: between(r, 0, 5),
    sla: 1,
  };
}

export async function handleProcessingGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const [base, query = ""] = path.split("?");
  if (!base.startsWith("/system/processing/")) return null;

  if (base === "/system/processing/status") {
    const tickAt = new Date(BASE_NOW - 2 * 60_000).toISOString();
    const nightlyAt = new Date(BASE_NOW - 8 * 3_600_000).toISOString();
    const status = {
      reachable: true,
      pipelines: {
        tick: {
          last_run_at: tickAt,
          last_run_status: "OK",
          last_success_at: tickAt,
          last_changed: 3,
          consecutive_failures: 0,
          lag: 0,
          stale: false,
        },
        nightly: {
          last_run_at: nightlyAt,
          last_run_status: "OK",
          last_success_at: nightlyAt,
          last_changed: 5,
          consecutive_failures: 0,
        },
        recreate: null,
      },
      recentErrors: [],
      needsAttention: [],
    };
    return ok(status as unknown as T);
  }

  if (base === "/system/processing/summary") {
    const days = 30;
    const data: ProcessingSummaryPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = dayRow(i);
      data.push({
        date: d.date,
        incoming: d.incoming,
        outgoing: d.outgoing,
        answered_in_queue: d.answered_in_queue,
        abandoned_in_queue: d.abandoned_in_queue,
        internal_incoming: d.internal_incoming,
        internal_outgoing: d.internal_outgoing,
        abandoned_in_ivr: d.abandoned_in_ivr,
      });
    }
    return ok({ data } as unknown as T);
  }

  if (base === "/system/processing/logs") {
    const q = new URLSearchParams(query);
    const limit = Number(q.get("limit")) || 20;
    const page = Number(q.get("page")) || 1;
    const TOTAL = 40;
    const all: DayRow[] = [];
    for (let i = 0; i < TOTAL; i++) all.push(dayRow(i)); // newest first
    const start = (page - 1) * limit;
    const slice = all.slice(start, start + limit);
    const totalPages = Math.ceil(TOTAL / limit);
    return ok({
      data: slice,
      pagination: {
        page,
        limit,
        total: TOTAL,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    } as unknown as T);
  }

  return null;
}
