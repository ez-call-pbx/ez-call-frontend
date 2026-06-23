/**
 * Call Center Agent Summary Factory
 *
 * Produz os payloads dos 6 endpoints de
 * /callcenter/agent/summary/{id}/* em modo apresentação:
 *   - overview     (KPIs do dia + status atual)
 *   - events       (LOGIN + PAUSAs do dia)
 *   - hourly-*     (chamadas por hora; uma factory por direção)
 *   - historic 7d  (dia-a-dia)
 *   - historic 30d (semana-a-semana)
 *   - historic 6m  (mês-a-mês)
 *
 * Determinismo:
 *   - mesmo `agentId` → mesmos dados sempre (seed derivada do id).
 *   - nome/extension/projeto vêm de `callCenterAgentsFactory()` → garante
 *     consistência com a tabela `/call-center/agents`.
 *
 * O fator data (`dateStart`):
 *   - dia atual → status "EM_PAUSA"/"DISPONIVEL" com login aberto.
 *   - data passada → status "DISPONIVEL" com login fechado (encerrado às 18h).
 *
 * @module lib/presentation/factories/call-center-agent-summary
 */

import { makeRng, intBetween } from "./common";
import { callCenterAgentsFactory } from "./call-center-agents";
import type {
  AgentSummaryOverview,
  AgentDailyEvent,
  AgentDailyEventsPayload,
  AgentHourlyCall,
  AgentHistoricDay,
  AgentHistoricWeek,
  AgentHistoricResponse,
  AgentLiveStatus,
  AgentLock,
  AgentLocksTodayPayload,
  AgentLocksHistoric,
} from "@/types/call-center";

// ─── helpers de data ────────────────────────────────────────────────────────

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function isoLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate(),
  )} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function parseDayLocal(s: string): Date {
  // "YYYY-MM-DD" em fuso local
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0);
}

function addMinutes(d: Date, mins: number): Date {
  return new Date(d.getTime() + mins * 60_000);
}

function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

/**
 * Seed determinística a partir do agentId (FNV-1a 32 bit). Garante que o
 * mesmo agente sempre veja os mesmos dados no demo.
 */
function seedFromId(agentId: string, salt = 0): number {
  let h = 0x811c9dc5;
  const s = `${agentId}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ─── resolver agente (compartilhado com a tabela) ───────────────────────────

function resolveAgent(agentId: string) {
  const agents = callCenterAgentsFactory();
  const found = agents.find((a) => a.id === agentId);
  if (found) return found;

  // ID fora do range demo (1..20): inventa um agente plausível mantendo
  // shape — usa o primeiro como fallback determinístico.
  const fallback = agents[0];
  return {
    ...fallback,
    id: agentId,
    name: `Operador ${agentId}`,
  };
}

// ─── geração de eventos do dia (determinístico) ─────────────────────────────

interface DayEventSeed {
  loginSec: number;
  pauseProdSec: number;
  pauseImprodSec: number;
  events: AgentDailyEvent[];
}

const PAUSE_NAMES_PROD = ["Reunião", "Treinamento", "Feedback"];
const PAUSE_NAMES_IMPROD = ["Almoço", "Banheiro", "Café"];

function buildDayEvents(
  agentId: string,
  dateStart: string,
  isToday: boolean,
): DayEventSeed {
  const rng = makeRng(seedFromId(agentId, hashDate(dateStart)));
  const baseDay = parseDayLocal(dateStart);
  const loginStart = addMinutes(baseDay, 8 * 60); // 08:00
  const events: AgentDailyEvent[] = [];

  // Login: encerrado às 18h se for dia passado; aberto se for hoje.
  let loginEnd: Date | null = null;
  let loginDuration: number | null = null;
  if (!isToday) {
    loginEnd = addMinutes(baseDay, 18 * 60);
    loginDuration = Math.floor((loginEnd.getTime() - loginStart.getTime()) / 1000);
  } else {
    // Login aberto: duração = agora - 08:00 (capped em 0)
    const now = new Date();
    const dur = Math.max(0, Math.floor((now.getTime() - loginStart.getTime()) / 1000));
    loginDuration = dur;
  }

  events.push({
    id: `${agentId}-login`,
    alias: "LOGIN",
    type: null,
    pause_id: null,
    pause_name: null,
    start: isoLocal(loginStart),
    end: loginEnd ? isoLocal(loginEnd) : null,
    duration: loginDuration,
    status: isToday ? "ABERTO" : "FECHADO",
    validated: false,
  });

  // Pausas: gera 3-6 fechadas espalhadas pelo dia.
  const pauseCount = intBetween(rng, 3, 6);
  let pauseProdSec = 0;
  let pauseImprodSec = 0;
  for (let i = 0; i < pauseCount; i++) {
    // Início entre 09:00 e 17:00
    const startMin = intBetween(rng, 9 * 60, 17 * 60);
    const startAt = addMinutes(baseDay, startMin);
    const durationSec = intBetween(rng, 5 * 60, 45 * 60);
    const endAt = new Date(startAt.getTime() + durationSec * 1000);
    const productive = rng() < 0.55;
    const list = productive ? PAUSE_NAMES_PROD : PAUSE_NAMES_IMPROD;
    const pauseName = list[Math.floor(rng() * list.length)];

    if (productive) pauseProdSec += durationSec;
    else pauseImprodSec += durationSec;

    events.push({
      id: `${agentId}-pause-${i}`,
      alias: "PAUSA",
      type: productive ? "PRODUTIVO" : "IMPRODUTIVO",
      pause_id: productive ? "p-prod" : "p-improd",
      pause_name: pauseName,
      start: isoLocal(startAt),
      end: isoLocal(endAt),
      duration: durationSec,
      status: "FECHADO",
      validated: false,
    });
  }

  // Se for hoje, com 50% de chance abre uma pausa em andamento agora.
  let openPause: AgentDailyEvent | null = null;
  if (isToday && rng() < 0.5) {
    const now = new Date();
    const sinceMin = intBetween(rng, 2, 25);
    const startAt = addMinutes(now, -sinceMin);
    const productive = rng() < 0.4;
    const list = productive ? PAUSE_NAMES_PROD : PAUSE_NAMES_IMPROD;
    const pauseName = list[Math.floor(rng() * list.length)];
    openPause = {
      id: `${agentId}-pause-open`,
      alias: "PAUSA",
      type: productive ? "PRODUTIVO" : "IMPRODUTIVO",
      pause_id: productive ? "p-prod" : "p-improd",
      pause_name: pauseName,
      start: isoLocal(startAt),
      end: null,
      duration: sinceMin * 60,
      status: "ABERTO",
      validated: false,
    };
    events.push(openPause);
  }

  // Ordena por start asc.
  events.sort((a, b) => a.start.localeCompare(b.start));

  return {
    loginSec: loginDuration ?? 0,
    pauseProdSec,
    pauseImprodSec,
    events,
  };
}

function hashDate(s: string): number {
  return s.split("-").map(Number).reduce((acc, n) => acc * 31 + n, 0);
}

// ─── geração de chamadas do dia ─────────────────────────────────────────────

interface CallBlock {
  total: number;
  answered: number;
  billsecSec: number;
  durationSec: number;
  ringingSec: number;
}

interface CallVolumes {
  incoming: CallBlock;
  outgoing: CallBlock;
  internal: CallBlock;
  /** Somas agregadas (todas direções juntas). */
  durationSec: number;
  billsecSec: number;
  ringingSec: number;
}

function buildBlock(
  rng: () => number,
  minTotal: number,
  maxTotal: number,
  maxMiss: number,
): CallBlock {
  const total = intBetween(rng, minTotal, maxTotal);
  const answered = total > 0 ? Math.max(0, total - intBetween(rng, 0, maxMiss)) : 0;
  const avgBillsec = intBetween(rng, 90, 240);
  const billsecSec = answered * avgBillsec;
  // Ring time é uma fração pequena da duração total (lembra `total_ring_time`
  // = SUM(duration - billsec) no banco). 5-15% sob billsec é realista.
  const ringingSec = answered * intBetween(rng, 5, 30);
  const durationSec = billsecSec + ringingSec;
  return { total, answered, billsecSec, durationSec, ringingSec };
}

function buildCallVolumes(agentId: string, dateStart: string): CallVolumes {
  const rng = makeRng(seedFromId(agentId, hashDate(dateStart) + 1));
  const incoming = buildBlock(rng, 15, 60, 8);
  const outgoing = buildBlock(rng, 5, 40, 4);
  const internal = buildBlock(rng, 0, 10, 2);
  return {
    incoming,
    outgoing,
    internal,
    durationSec: incoming.durationSec + outgoing.durationSec + internal.durationSec,
    billsecSec: incoming.billsecSec + outgoing.billsecSec + internal.billsecSec,
    ringingSec: incoming.ringingSec + outgoing.ringingSec + internal.ringingSec,
  };
}

/** Converte string "HH:MM[:SS]" para segundos; null para inválido. */
function shiftStrToSec(value: string | null | undefined): number {
  if (!value || typeof value !== "string") return 0;
  const parts = value.split(":");
  if (parts.length < 2) return 0;
  const h = Number(parts[0]) || 0;
  const m = Number(parts[1]) || 0;
  const s = parts[2] ? Number(parts[2]) || 0 : 0;
  return h * 3600 + m * 60 + s;
}

// ─── factories públicas ─────────────────────────────────────────────────────

export function agentSummaryOverviewFactory(
  agentId: string,
  dateStart?: string,
): AgentSummaryOverview {
  const day = dateStart || todayStr();
  const isToday = day === todayStr();
  const agent = resolveAgent(agentId);
  const dayEv = buildDayEvents(agentId, day, isToday);
  const calls = buildCallVolumes(agentId, day);

  const openPause = dayEv.events.find(
    (e) => e.alias === "PAUSA" && e.status === "ABERTO",
  );
  const loginEvent = dayEv.events.find((e) => e.alias === "LOGIN");

  let status: AgentLiveStatus = "INDISPONIVEL";
  if (isToday) {
    status = openPause ? "EM_PAUSA" : loginEvent ? "DISPONIVEL" : "INDISPONIVEL";
  }

  const totalAns =
    calls.incoming.answered + calls.outgoing.answered + calls.internal.answered;
  const totalCalls =
    calls.incoming.total + calls.outgoing.total + calls.internal.total;
  const tmaSec = totalAns > 0 ? Math.round(calls.billsecSec / totalAns) : 0;

  // Derivadas — espelham as fórmulas do backend overview() para que o demo
  // mostre o mesmo comportamento que produção.
  const pauseTotalSec = dayEv.pauseProdSec + dayEv.pauseImprodSec;
  const occupationBase = Math.max(calls.durationSec, dayEv.pauseProdSec);
  const freeSec =
    dayEv.loginSec > 0 ? Math.max(0, dayEv.loginSec - occupationBase) : 0;
  const occupationLoggedPct =
    dayEv.loginSec > 0
      ? Math.round((calls.durationSec * 10000) / dayEv.loginSec) / 100
      : 0;
  const occupationProductivePct =
    occupationBase > 0
      ? Math.round((calls.durationSec * 10000) / occupationBase) / 100
      : 0;
  const tmoSec =
    totalCalls > 0 && occupationBase > 0
      ? Math.round(calls.durationSec / totalCalls)
      : 0;
  const notAnswered = Math.max(0, totalCalls - totalAns);
  const answerRatePct =
    totalCalls > 0 ? Math.round((totalAns * 10000) / totalCalls) / 100 : 0;

  // Turno esperado — fallback para horários conhecidos por shift quando o
  // agente do canonical não tiver entry/exit explícitos.
  const SHIFT_FALLBACK: Record<typeof agent.shift, [string, string]> = {
    INTEGRAL: ["08:00:00", "17:00:00"],
    MANHA: ["08:00:00", "13:00:00"],
    TARDE: ["13:00:00", "18:00:00"],
  };
  const fallback = SHIFT_FALLBACK[agent.shift] ?? ["08:00:00", "17:00:00"];
  const entryTime = (agent as { entry_time?: string }).entry_time ?? fallback[0];
  const exitTime = (agent as { exit_time?: string }).exit_time ?? fallback[1];
  const expectedShiftSec = Math.max(
    0,
    shiftStrToSec(exitTime) - shiftStrToSec(entryTime),
  );
  const shiftAdherencePct =
    expectedShiftSec > 0
      ? Math.min(100, Math.round((dayEv.loginSec * 10000) / expectedShiftSec) / 100)
      : null;

  const byTypeRow = (type: "INCOMING" | "OUTGOING" | "INTERNAL", b: CallBlock) => ({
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
    agent: {
      id: agent.id,
      name: agent.name,
      extension: agent.extension,
      project_id: agent.project_id,
      project_name: agent.project_name ?? null,
      shift: agent.shift,
      entry_time: entryTime,
      exit_time: exitTime,
      active: agent.active,
    },
    status_now: {
      status,
      pause_type: openPause?.type ?? null,
      pause_name: openPause?.pause_name ?? null,
      login_start: isToday && loginEvent ? loginEvent.start : null,
      pause_start: openPause?.start ?? null,
    },
    date: day,
    login_sec: dayEv.loginSec,
    pause_productive_sec: dayEv.pauseProdSec,
    pause_unproductive_sec: dayEv.pauseImprodSec,
    pause_total_sec: pauseTotalSec,
    free_sec: freeSec,
    occupation_logged_pct: occupationLoggedPct,
    occupation_productive_pct: occupationProductivePct,
    tmo_sec: tmoSec,
    expected_shift_sec: expectedShiftSec,
    shift_adherence_pct: shiftAdherencePct,
    calls: {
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
    },
  };
}

export function agentSummaryEventsFactory(
  agentId: string,
  dateStart?: string,
): AgentDailyEventsPayload {
  const day = dateStart || todayStr();
  const isToday = day === todayStr();
  const dayEv = buildDayEvents(agentId, day, isToday);
  return { date: day, data: dayEv.events };
}

type Direction = "outgoing" | "incoming" | "internal";

export function agentSummaryHourlyFactory(
  agentId: string,
  direction: Direction,
  dateStart?: string,
): AgentHourlyCall[] {
  const day = dateStart || todayStr();
  const rng = makeRng(
    seedFromId(agentId, hashDate(day) + (direction === "incoming" ? 2 : direction === "outgoing" ? 3 : 4)),
  );
  const out: AgentHourlyCall[] = [];
  // Espelha o naming do CdrRecentSynthetic::getHourly*CallsSynthetic:
  // hour como timestamp "YYYY-MM-DD HH:00:00" + total_calls/total_talk_time/etc.
  for (let h = 8; h < 18; h++) {
    const max = direction === "internal" ? 3 : 8;
    const total = intBetween(rng, 0, max);
    const answered = total > 0 ? Math.max(0, total - intBetween(rng, 0, 2)) : 0;
    if (total === 0) continue;
    const avgBill = intBetween(rng, 60, 240);
    const hh = String(h).padStart(2, "0");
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

function buildHistDay(
  agentId: string,
  date: Date,
): AgentHistoricDay {
  const dayStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const rng = makeRng(seedFromId(agentId, hashDate(dayStr) + 10));
  const callTotal = intBetween(rng, 20, 90);
  const callAns = Math.max(0, callTotal - intBetween(rng, 0, 8));
  const avgBill = intBetween(rng, 90, 240);
  const billsec = callAns * avgBill;
  const ringing = intBetween(rng, 30, 300);
  const duration = billsec + ringing;
  const loginTime = intBetween(rng, 6 * 3600, 9 * 3600);
  const pauseProd = intBetween(rng, 600, 3600);
  const pauseImprod = intBetween(rng, 60, 1800);
  const occupationBase = Math.max(duration, pauseProd);
  const freeTime = Math.max(0, loginTime - occupationBase);
  const occLogged = loginTime > 0
    ? Math.round((duration * 10000) / loginTime) / 100
    : 0;
  const occProd = occupationBase > 0
    ? Math.round((duration * 10000) / occupationBase) / 100
    : 0;
  const tmo = callTotal > 0 ? Math.round(duration / callTotal) : 0;
  const agent = resolveAgent(agentId);
  return {
    period_date: dayStr,
    extension: agent.extension,
    login_time_sum: loginTime,
    pause_time_sum: pauseProd + pauseImprod,
    pause_time_productive_sum: pauseProd,
    pause_time_unproductive_sum: pauseImprod,
    call_answered_sum: callAns,
    call_total_sum: callTotal,
    duration_sum: duration,
    ringing_sum: ringing,
    billsec_sum: billsec,
    tma: callAns > 0 ? Math.round(billsec / callAns) : null,
    free_time_sum: freeTime,
    occupation_logged_pct: occLogged,
    occupation_productive_pct: occProd,
    tmo_sec: tmo,
  };
}

export function agentSummaryHistoric7dFactory(
  agentId: string,
): AgentHistoricResponse<AgentHistoricDay> {
  const today = parseDayLocal(todayStr());
  const data: AgentHistoricDay[] = [];
  for (let i = 6; i >= 0; i--) {
    data.push(buildHistDay(agentId, addDays(today, -i)));
  }
  return { data };
}

/**
 * Histórico semanal — agrega `buildHistDay` em janelas de 7 dias. `days` é
 * a janela total ([7, 90]) e gera `ceil(days/7)` semanas.
 */
export function agentSummaryHistoricWeeksFactory(
  agentId: string,
  days: number,
): AgentHistoricResponse<AgentHistoricWeek> {
  const safe = Math.min(90, Math.max(7, days));
  const totalWeeks = Math.ceil(safe / 7);
  const today = parseDayLocal(todayStr());
  const weeks: AgentHistoricWeek[] = [];
  for (let w = totalWeeks - 1; w >= 0; w--) {
    const weekStart = addDays(today, -(w * 7 + 6));
    const weekEnd = addDays(today, -w * 7);
    let callTotal = 0;
    let callAns = 0;
    let loginTime = 0;
    let pauseProd = 0;
    let pauseImprod = 0;
    let duration = 0;
    let billsec = 0;
    let ringing = 0;
    for (let d = 0; d < 7; d++) {
      const day = buildHistDay(agentId, addDays(weekStart, d));
      callTotal += day.call_total_sum;
      callAns += day.call_answered_sum;
      loginTime += day.login_time_sum;
      pauseProd += day.pause_time_productive_sum;
      pauseImprod += day.pause_time_unproductive_sum;
      duration += day.duration_sum;
      billsec += day.billsec_sum;
      ringing += day.ringing_sum;
    }
    const occupationBase = Math.max(duration, pauseProd);
    const freeTime = Math.max(0, loginTime - occupationBase);
    const occLogged = loginTime > 0
      ? Math.round((duration * 10000) / loginTime) / 100
      : 0;
    const occProd = occupationBase > 0
      ? Math.round((duration * 10000) / occupationBase) / 100
      : 0;
    const tmo = callTotal > 0 ? Math.round(duration / callTotal) : 0;
    weeks.push({
      week_start_date: `${weekStart.getFullYear()}-${pad(weekStart.getMonth() + 1)}-${pad(weekStart.getDate())}`,
      week_end_date: `${weekEnd.getFullYear()}-${pad(weekEnd.getMonth() + 1)}-${pad(weekEnd.getDate())}`,
      login_time_sum: loginTime,
      pause_time_sum: pauseProd + pauseImprod,
      pause_time_productive_sum: pauseProd,
      pause_time_unproductive_sum: pauseImprod,
      call_answered_sum: callAns,
      call_total_sum: callTotal,
      duration_sum: duration,
      ringing_sum: ringing,
      billsec_sum: billsec,
      tma: callAns > 0 ? Math.round(billsec / callAns) : null,
      free_time_sum: freeTime,
      occupation_logged_pct: occLogged,
      occupation_productive_pct: occProd,
      tmo_sec: tmo,
    });
  }
  return { data: weeks, days: safe };
}

// ─── Bloqueios ──────────────────────────────────────────────────────────────

const DEMO_PAUSE_NAMES = ["Almoço", "Banheiro", "Café", "Reunião"];
const DEMO_SUPERVISORS = ["Mariana Costa", "Roberto Silva", "Letícia Pinto"];

/**
 * Constrói os bloqueios do dia. Reusa o RNG do dia para coerência com a
 * tabela de eventos (mesma seed = mesmas pausas improdutivas).
 *
 * Regra: ~20% das pausas improdutivas fechadas viram "RESOLVED"; pausas
 * abertas que excedam 10 minutos viram "IN_PROGRESS".
 */
export function agentSummaryLocksTodayFactory(
  agentId: string,
  dateStart?: string,
): AgentLocksTodayPayload {
  const day = dateStart || todayStr();
  const isToday = day === todayStr();
  const dayEv = buildDayEvents(agentId, day, isToday);
  const rng = makeRng(seedFromId(agentId, hashDate(day) + 7));

  const locks: AgentLock[] = [];

  for (const ev of dayEv.events) {
    if (ev.alias !== "PAUSA") continue;
    const improd = ev.type === "IMPRODUTIVO";

    // Em curso: pausa aberta + duração > 10min, gera lock
    if (ev.status === "ABERTO" && (ev.duration ?? 0) > 600) {
      locks.push({
        id: `lock-${ev.id}`,
        kind: "IN_PROGRESS",
        pause_id: ev.pause_id,
        pause_name: ev.pause_name,
        pause_type: ev.type,
        pause_start: ev.start,
        unlocked_at: null,
        duration_sec: ev.duration,
        reason: null,
        supervisor_id: null,
        supervisor_name: null,
      });
      continue;
    }

    // Resolvido: 20% das pausas improdutivas fechadas que duraram > 5min
    if (!improd || ev.status !== "FECHADO" || (ev.duration ?? 0) < 300) {
      continue;
    }
    if (rng() > 0.2) continue;

    const supervisor =
      DEMO_SUPERVISORS[Math.floor(rng() * DEMO_SUPERVISORS.length)];
    locks.push({
      id: `lock-${ev.id}`,
      kind: "RESOLVED",
      pause_id: ev.pause_id,
      pause_name: ev.pause_name,
      pause_type: ev.type,
      pause_start: ev.start,
      unlocked_at: ev.end,
      duration_sec: ev.duration,
      reason: "Tempo excedido",
      supervisor_id: "demo-sup",
      supervisor_name: supervisor,
    });
  }

  // Em curso primeiro
  locks.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "IN_PROGRESS" ? -1 : 1;
    return (b.pause_start ?? "").localeCompare(a.pause_start ?? "");
  });

  const inProgress = locks.filter((l) => l.kind === "IN_PROGRESS").length;
  const resolved = locks.length - inProgress;

  return {
    date: day,
    total: locks.length,
    in_progress: inProgress,
    resolved,
    data: locks,
  };
}

/**
 * KPIs históricos de bloqueios. Volumes plausíveis por janela:
 *   7d   → 0-2 bloqueios
 *   30d  → 1-5
 *   60d  → 3-10
 *   90d  → 5-15
 */
export function agentSummaryHistoricLocksFactory(
  agentId: string,
  days: number,
): AgentLocksHistoric {
  const safe = Math.min(90, Math.max(7, days));
  const rng = makeRng(seedFromId(agentId, hashDate(`hist-locks-${safe}`)));

  const baseMin = Math.max(0, Math.floor(safe / 30) - 1);
  const baseMax = Math.max(1, Math.floor(safe / 6));
  const total = intBetween(rng, baseMin, baseMax);

  if (total === 0) {
    return {
      days: safe,
      total: 0,
      total_locked_sec: 0,
      avg_locked_sec: 0,
      top_pauses: [],
    };
  }

  // Tempo médio bloqueado: 60s-300s acima do limite. Cada bloqueio em sec.
  let totalLockedSec = 0;
  const pauseCount: Record<string, { count: number; totalSec: number }> = {};
  for (let i = 0; i < total; i++) {
    const sec = intBetween(rng, 60, 900);
    totalLockedSec += sec;
    const name =
      DEMO_PAUSE_NAMES[Math.floor(rng() * DEMO_PAUSE_NAMES.length)];
    if (!pauseCount[name]) pauseCount[name] = { count: 0, totalSec: 0 };
    pauseCount[name].count += 1;
    pauseCount[name].totalSec += sec;
  }

  const topPauses = Object.entries(pauseCount)
    .map(([name, agg]) => ({
      pause_id: `p-${name.toLowerCase()}`,
      pause_name: name,
      count: agg.count,
      total_sec: agg.totalSec,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  return {
    days: safe,
    total,
    total_locked_sec: totalLockedSec,
    avg_locked_sec: Math.round(totalLockedSec / total),
    top_pauses: topPauses,
  };
}
