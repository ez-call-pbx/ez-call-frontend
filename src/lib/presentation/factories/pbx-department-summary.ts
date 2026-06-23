/**
 * PBX Department Summary Factory
 *
 * Produz os payloads dos endpoints de
 * /pbx/departments/{id}/summary/* em modo apresentação:
 *   - overview     (KPIs do dia + roll-up de device state)
 *   - members      (ranking de ramais do departamento)
 *   - hourly-*     (chamadas por hora; uma por direção)
 *   - historic 7d  (dia-a-dia)
 *   - historic weeks/{days} (semana-a-semana)
 *
 * Espelha o factory do ramal (`pbx-extension-summary`) mas agrega os N
 * ramais do departamento. Reutiliza `pbxDepartmentsFactory()` para obter
 * nome/extensions_count coerentes com o dashboard de departamentos.
 *
 * Determinismo: mesmo `id` → mesmos dados (seed FNV-1a derivada do id).
 *
 * @module lib/presentation/factories/pbx-department-summary
 */

import { makeRng, intBetween } from "./common";
import { pbxDepartmentsFactory } from "./pbx-departments";
import { CANONICAL_PEOPLE } from "./_canonical";
import type {
  ExtensionDeviceState,
  ExtensionHourlyCall,
  ExtensionHistoricDay,
  ExtensionHistoricWeek,
  ExtensionHistoricResponse,
  DepartmentSummaryOverview,
  DepartmentMemberRow,
  DepartmentMembersResponse,
  ExtensionCallsBlock,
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

/** Seed determinística a partir do id do departamento (FNV-1a 32 bit). */
function seedFromId(id: string, salt = 0): number {
  let h = 0x811c9dc5;
  const s = `dept:${id}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashDate(s: string): number {
  return s.split("-").map(Number).reduce((acc, n) => acc * 31 + n, 0);
}

// ─── resolver departamento ───────────────────────────────────────────────────

function resolveDepartment(id: string) {
  const depts = pbxDepartmentsFactory();
  const found = depts.find((d) => d.id === id);
  if (found) return found;
  const rng = makeRng(seedFromId(id));
  return {
    id,
    name: `Departamento ${id}`,
    active: true,
    extensions_count: intBetween(rng, 1, 6),
  };
}

// ─── escala do departamento ──────────────────────────────────────────────────

/**
 * Escala do departamento no modo apresentação:
 *  - `total`  = ramais cadastrados (roll-up de device-state no cabeçalho)
 *  - `active` = ramais que tiveram chamada hoje (entram no ranking)
 *
 * `active < total` espelha o comportamento real (o cabeçalho conta TODOS os
 * ramais; a seção "Ramais com chamadas" só os com atividade) e gera membros
 * suficientes p/ exercitar o "Top 5 + Ver todos". Estável por depto (seed sem
 * data) p/ o total não oscilar entre as abas.
 */
function deptScale(id: string): { active: number; total: number } {
  const rng = makeRng(seedFromId(id, 777));
  const active = intBetween(rng, 7, 16);
  const idle = intBetween(rng, 4, 22);
  return { active, total: active + idle };
}

// ─── membros (ramais) do departamento ───────────────────────────────────────

/**
 * Retorna `count` ramais do departamento: primeiro os CANONICAL_PEOPLE do depto,
 * depois preenche com ramais sintéticos (≥2000, sem colidir com os canônicos).
 */
function getMembersForDept(
  deptId: string,
  count: number,
): Array<{ extension: string; name: string }> {
  const out = CANONICAL_PEOPLE.filter((p) => p.department_id === deptId)
    .slice(0, count)
    .map((p) => ({ extension: p.extension, name: p.name }));
  const baseExt = 2000 + Number(deptId) * 10;
  for (let i = out.length; i < count; i++) {
    out.push({ extension: String(baseExt + i), name: `Ramal ${baseExt + i}` });
  }
  return out;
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

function buildCallVolumes(id: string, date: string): CallVolumes {
  const rng = makeRng(seedFromId(id, hashDate(date) + 1));
  // Departamento agrega múltiplos ramais → volumes maiores que ramal único
  const incoming = buildBlock(rng, 30, 150, 20);
  const outgoing = buildBlock(rng, 20, 100, 10);
  const internal = buildBlock(rng, 5, 30, 5);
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

function buildCallsBlock(calls: CallVolumes): ExtensionCallsBlock {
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
    total: totalCalls,
    answered: totalAns,
    not_answered: notAnswered,
    answer_rate: answerRatePct,
    duration_sec: calls.durationSec,
    billsec_sum: calls.billsecSec,
    ringing_sec: calls.ringingSec,
    tma_sec: tmaSec,
    incoming: { total: calls.incoming.total, answered: calls.incoming.answered },
    internal: { total: calls.internal.total, answered: calls.internal.answered },
    outgoing: { total: calls.outgoing.total, answered: calls.outgoing.answered },
    by_type: {
      incoming: byTypeRow("INCOMING", calls.incoming),
      outgoing: byTypeRow("OUTGOING", calls.outgoing),
      internal: byTypeRow("INTERNAL", calls.internal),
    },
  };
}

// ─── factories públicas ─────────────────────────────────────────────────────

export function departmentSummaryOverviewFactory(
  id: string,
  dateStart?: string,
): DepartmentSummaryOverview {
  const day = dateStart || todayStr();
  const isToday = day === todayStr();
  const dept = resolveDepartment(id);
  const calls = buildCallVolumes(id, day);
  const extensionsTotal = deptScale(id).total;

  // Roll-up de device state — distribuir via rng (soma = extensionsTotal)
  const rng = makeRng(seedFromId(id, hashDate(day) + 5));
  let inUse: number;
  let notInUse: number;
  let unavailable: number;
  let unknown: number;
  if (!isToday) {
    // Dia passado: todos UNKNOWN (AMI não guarda histórico de device state)
    inUse = 0;
    notInUse = 0;
    unavailable = 0;
    unknown = extensionsTotal;
  } else {
    inUse = Math.floor(extensionsTotal * (0.1 + rng() * 0.3));
    const remaining1 = extensionsTotal - inUse;
    notInUse = Math.floor(remaining1 * (0.5 + rng() * 0.3));
    const remaining2 = remaining1 - notInUse;
    unavailable = Math.floor(remaining2 * rng() * 0.5);
    unknown = remaining2 - unavailable;
  }

  return {
    department: {
      id: Number(dept.id),
      name: dept.name ?? null,
      active: dept.active,
      extensions_count: extensionsTotal,
    },
    status_now: {
      extensions_total: extensionsTotal,
      in_use: inUse,
      not_in_use: notInUse,
      unavailable,
      unknown,
    },
    date: day,
    calls: buildCallsBlock(calls),
  };
}

const LIVE_STATES: ExtensionDeviceState[] = [
  "NOT_INUSE",
  "NOT_INUSE",
  "NOT_INUSE",
  "INUSE",
  "INUSE",
  "UNAVAILABLE",
  "UNKNOWN",
];

export function departmentMembersFactory(
  id: string,
  dateStart?: string,
): DepartmentMembersResponse {
  const day = dateStart || todayStr();
  // Só ramais COM atividade entram no ranking (espelha o filtro do backend).
  const activeCount = deptScale(id).active;
  const members = getMembersForDept(id, activeCount);
  const rows: DepartmentMemberRow[] = [];

  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    const rng = makeRng(seedFromId(id, hashDate(day) + 20 + i));
    const total = intBetween(rng, 5, 60);
    const answered = Math.max(0, total - intBetween(rng, 0, 10));
    const notAnswered = total - answered;
    const answerRate =
      total > 0 ? Math.round((answered * 10000) / total) / 100 : 0;
    const tmaSec = answered > 0 ? intBetween(rng, 60, 300) : 0;
    const billsecSum = answered * tmaSec;
    const liveStatus =
      LIVE_STATES[Math.floor(rng() * LIVE_STATES.length)];

    rows.push({
      id: m.extension,
      name: m.name,
      extension: m.extension,
      link: `/pbx/extensions/${m.extension}/summary`,
      total,
      answered,
      not_answered: notAnswered,
      answer_rate: answerRate,
      tma_sec: tmaSec,
      billsec_sum: billsecSum,
      live_status: liveStatus,
    });
  }

  // Ordenar por total desc
  rows.sort((a, b) => b.total - a.total);

  return { date: day, members: rows };
}

type Direction = "outgoing" | "incoming" | "internal";

export function departmentHourlyFactory(
  id: string,
  direction: Direction,
  dateStart?: string,
): ExtensionHourlyCall[] {
  const day = dateStart || todayStr();
  const rng = makeRng(
    seedFromId(
      id,
      hashDate(day) +
        (direction === "incoming" ? 2 : direction === "outgoing" ? 3 : 4),
    ),
  );
  const out: ExtensionHourlyCall[] = [];
  // Departamento tem mais chamadas por hora do que ramal individual
  for (let h = 8; h < 18; h++) {
    const max = direction === "internal" ? 8 : 20;
    const total = intBetween(rng, 0, max);
    if (total === 0) continue;
    const answered = Math.max(0, total - intBetween(rng, 0, 4));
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

// ─── histórico ──────────────────────────────────────────────────────────────

function buildHistDay(id: string, date: Date): ExtensionHistoricDay {
  const ds = dayStr(date);
  const rng = makeRng(seedFromId(id, hashDate(ds) + 10));
  const callTotal = intBetween(rng, 30, 200);
  const callAns = Math.max(0, callTotal - intBetween(rng, 0, 20));
  const avgBill = intBetween(rng, 90, 240);
  const billsec = callAns * avgBill;
  const ringing = intBetween(rng, 30, 600);
  const duration = billsec + ringing;
  // extension field = id do depto para o historic (analogia ao ramal no histórico de ramal)
  return {
    period_date: ds,
    extension: id,
    call_answered_sum: callAns,
    call_total_sum: callTotal,
    duration_sum: duration,
    ringing_sum: ringing,
    billsec_sum: billsec,
    tma: callAns > 0 ? Math.round(billsec / callAns) : null,
  };
}

export function departmentHistoric7dFactory(
  id: string,
): ExtensionHistoricResponse<ExtensionHistoricDay> {
  const today = parseDayLocal(todayStr());
  const data: ExtensionHistoricDay[] = [];
  for (let i = 6; i >= 0; i--) {
    data.push(buildHistDay(id, addDays(today, -i)));
  }
  return { data };
}

export function departmentHistoricWeeksFactory(
  id: string,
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
      const dayRow = buildHistDay(id, addDays(weekStart, d));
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
