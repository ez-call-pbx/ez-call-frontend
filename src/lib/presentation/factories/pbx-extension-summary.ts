/**
 * PBX Extension Summary Factory
 *
 * Produz os payloads dos endpoints de
 * /pbx/extensions/{extension}/summary/* em modo apresentação:
 *   - overview     (KPIs do dia + device state)
 *   - hourly-*     (chamadas por hora; uma por direção)
 *   - historic 7d  (dia-a-dia)
 *   - historic weeks/{days} (semana-a-semana)
 *
 * Espelho enxuto do resumo do operador (call-center-agent-summary) — sem
 * jornada/pausa/bloqueios. `device_state` no lugar do status de agente;
 * histórico só-chamada (sem login/ocupação/TMO).
 *
 * Determinismo: mesmo `extension` → mesmos dados (seed derivada). Nome/
 * departamento vêm de `pbxExtensionsFactory()` → coerência com a listagem.
 *
 * @module lib/presentation/factories/pbx-extension-summary
 */

import { makeRng, intBetween } from "./common";
import { pbxExtensionsFactory } from "./pbx-extensions";
import type {
  ExtensionSummaryOverview,
  ExtensionDeviceState,
  ExtensionHourlyCall,
  ExtensionHistoricDay,
  ExtensionHistoricWeek,
  ExtensionHistoricResponse,
} from "@/types/pbx";

// ─── helpers de data ────────────────────────────────────────────────────────

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDayLocal(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0);
}

function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

function dayStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Seed determinística a partir do ramal (FNV-1a 32 bit). */
function seedFromExt(extension: string, salt = 0): number {
  let h = 0x811c9dc5;
  const s = `${extension}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashDate(s: string): number {
  return s.split("-").map(Number).reduce((acc, n) => acc * 31 + n, 0);
}

// ─── resolver ramal (compartilhado com a listagem) ──────────────────────────

function resolveExtension(extension: string) {
  const list = pbxExtensionsFactory();
  const found = list.find((e) => e.extension === extension);
  if (found) return found;
  const fallback = list[0];
  return {
    ...fallback,
    extension,
    name: `Ramal ${extension}`,
  };
}

// ─── geração de chamadas do dia ─────────────────────────────────────────────

interface CallBlock {
  total: number;
  answered: number;
  billsecSec: number;
  durationSec: number;
  ringingSec: number;
}

function buildBlock(
  rng: () => number,
  minTotal: number,
  maxTotal: number,
  maxMiss: number,
): CallBlock {
  const total = intBetween(rng, minTotal, maxTotal);
  const answered =
    total > 0 ? Math.max(0, total - intBetween(rng, 0, maxMiss)) : 0;
  const avgBillsec = intBetween(rng, 90, 240);
  const billsecSec = answered * avgBillsec;
  const ringingSec = answered * intBetween(rng, 5, 30);
  const durationSec = billsecSec + ringingSec;
  return { total, answered, billsecSec, durationSec, ringingSec };
}

interface CallVolumes {
  incoming: CallBlock;
  outgoing: CallBlock;
  internal: CallBlock;
  durationSec: number;
  billsecSec: number;
  ringingSec: number;
}

function buildCallVolumes(extension: string, date: string): CallVolumes {
  const rng = makeRng(seedFromExt(extension, hashDate(date) + 1));
  const incoming = buildBlock(rng, 10, 50, 8);
  const outgoing = buildBlock(rng, 5, 40, 4);
  const internal = buildBlock(rng, 0, 12, 2);
  return {
    incoming,
    outgoing,
    internal,
    durationSec:
      incoming.durationSec + outgoing.durationSec + internal.durationSec,
    billsecSec:
      incoming.billsecSec + outgoing.billsecSec + internal.billsecSec,
    ringingSec:
      incoming.ringingSec + outgoing.ringingSec + internal.ringingSec,
  };
}

/** Device state plausível do dia. Hoje: predominantemente disponível. */
function buildDeviceState(
  extension: string,
  date: string,
  isToday: boolean,
): ExtensionDeviceState {
  if (!isToday) return "UNKNOWN";
  const rng = makeRng(seedFromExt(extension, hashDate(date) + 5));
  const r = rng();
  if (r < 0.6) return "NOT_INUSE";
  if (r < 0.85) return "INUSE";
  return "UNAVAILABLE";
}

// ─── factories públicas ─────────────────────────────────────────────────────

export function extensionSummaryOverviewFactory(
  extension: string,
  dateStart?: string,
): ExtensionSummaryOverview {
  const day = dateStart || todayStr();
  const isToday = day === todayStr();
  const ext = resolveExtension(extension);
  const calls = buildCallVolumes(extension, day);

  const totalCalls =
    calls.incoming.total + calls.outgoing.total + calls.internal.total;
  const totalAns =
    calls.incoming.answered + calls.outgoing.answered + calls.internal.answered;
  const tmaSec = totalAns > 0 ? Math.round(calls.billsecSec / totalAns) : 0;
  const notAnswered = Math.max(0, totalCalls - totalAns);
  const answerRatePct =
    totalCalls > 0 ? Math.round((totalAns * 10000) / totalCalls) / 100 : 0;

  const byTypeRow = (
    type: "INCOMING" | "OUTGOING" | "INTERNAL",
    b: CallBlock,
  ) => ({
    type,
    total: b.total,
    answered: b.answered,
    not_answered: Math.max(0, b.total - b.answered),
    duration_sec: b.durationSec,
    billsec_sum: b.billsecSec,
    ringing_sec: b.ringingSec,
    tma_sec: b.answered > 0 ? Math.round(b.billsecSec / b.answered) : 0,
  });

  return {
    extension: {
      extension: ext.extension,
      name: ext.name ?? null,
      department_id: ext.department_id ?? null,
      department_name: ext.department_name ?? null,
    },
    status_now: {
      device_state: buildDeviceState(extension, day, isToday),
    },
    date: day,
    calls: {
      total: totalCalls,
      answered: totalAns,
      not_answered: notAnswered,
      answer_rate: answerRatePct,
      duration_sec: calls.durationSec,
      billsec_sum: calls.billsecSec,
      ringing_sec: calls.ringingSec,
      tma_sec: tmaSec,
      incoming: {
        total: calls.incoming.total,
        answered: calls.incoming.answered,
      },
      internal: {
        total: calls.internal.total,
        answered: calls.internal.answered,
      },
      outgoing: {
        total: calls.outgoing.total,
        answered: calls.outgoing.answered,
      },
      by_type: {
        incoming: byTypeRow("INCOMING", calls.incoming),
        outgoing: byTypeRow("OUTGOING", calls.outgoing),
        internal: byTypeRow("INTERNAL", calls.internal),
      },
    },
  };
}

type Direction = "outgoing" | "incoming" | "internal";

export function extensionSummaryHourlyFactory(
  extension: string,
  direction: Direction,
  dateStart?: string,
): ExtensionHourlyCall[] {
  const day = dateStart || todayStr();
  const rng = makeRng(
    seedFromExt(
      extension,
      hashDate(day) +
        (direction === "incoming" ? 2 : direction === "outgoing" ? 3 : 4),
    ),
  );
  const out: ExtensionHourlyCall[] = [];
  for (let h = 8; h < 18; h++) {
    const max = direction === "internal" ? 3 : 8;
    const total = intBetween(rng, 0, max);
    if (total === 0) continue;
    const answered = Math.max(0, total - intBetween(rng, 0, 2));
    const avgBill = intBetween(rng, 60, 240);
    const hh = pad(h);
    out.push({
      hour: `${day} ${hh}:00:00`,
      total_calls: total,
      answered_calls: answered,
      total_talk_time: answered * avgBill,
      total_call_duration: answered * (avgBill + 30),
      total_ring_time: 30 * answered,
      tma: total > 0 ? Math.round((answered * (avgBill + 30)) / total) : null,
    });
  }
  return out;
}

// ─── histórico (só-chamada) ─────────────────────────────────────────────────

function buildHistDay(extension: string, date: Date): ExtensionHistoricDay {
  const ds = dayStr(date);
  const rng = makeRng(seedFromExt(extension, hashDate(ds) + 10));
  const callTotal = intBetween(rng, 10, 70);
  const callAns = Math.max(0, callTotal - intBetween(rng, 0, 8));
  const avgBill = intBetween(rng, 90, 240);
  const billsec = callAns * avgBill;
  const ringing = intBetween(rng, 30, 300);
  const duration = billsec + ringing;
  const ext = resolveExtension(extension);
  return {
    period_date: ds,
    extension: ext.extension,
    call_answered_sum: callAns,
    call_total_sum: callTotal,
    duration_sum: duration,
    ringing_sum: ringing,
    billsec_sum: billsec,
    tma: callAns > 0 ? Math.round(billsec / callAns) : null,
  };
}

export function extensionSummaryHistoric7dFactory(
  extension: string,
): ExtensionHistoricResponse<ExtensionHistoricDay> {
  const today = parseDayLocal(todayStr());
  const data: ExtensionHistoricDay[] = [];
  for (let i = 6; i >= 0; i--) {
    data.push(buildHistDay(extension, addDays(today, -i)));
  }
  return { data };
}

export function extensionSummaryHistoricWeeksFactory(
  extension: string,
  days: number,
): ExtensionHistoricResponse<ExtensionHistoricWeek> {
  const safe = Math.min(90, Math.max(7, days));
  const totalWeeks = Math.ceil(safe / 7);
  const today = parseDayLocal(todayStr());
  const weeks: ExtensionHistoricWeek[] = [];
  for (let w = totalWeeks - 1; w >= 0; w--) {
    const weekStart = addDays(today, -(w * 7 + 6));
    const weekEnd = addDays(today, -w * 7);
    let callTotal = 0;
    let callAns = 0;
    let duration = 0;
    let billsec = 0;
    let ringing = 0;
    for (let d = 0; d < 7; d++) {
      const dayRow = buildHistDay(extension, addDays(weekStart, d));
      callTotal += Number(dayRow.call_total_sum);
      callAns += Number(dayRow.call_answered_sum);
      duration += Number(dayRow.duration_sum);
      billsec += Number(dayRow.billsec_sum);
      ringing += Number(dayRow.ringing_sum);
    }
    weeks.push({
      week_start_date: dayStr(weekStart),
      week_end_date: dayStr(weekEnd),
      call_answered_sum: callAns,
      call_total_sum: callTotal,
      duration_sum: duration,
      ringing_sum: ringing,
      billsec_sum: billsec,
      tma: callAns > 0 ? Math.round(billsec / callAns) : null,
    });
  }
  return { data: weeks, days: safe };
}
