/**
 * Call Center Project Summary Factory
 *
 * Produz os payloads dos endpoints de
 * /callcenter/projects/{id}/summary/* em modo apresentação:
 *   - overview     (KPIs do dia + status rollup dos agentes)
 *   - members      (ranking de agentes do projeto)
 *   - hourly-*     (chamadas por hora; uma por direção)
 *   - locks/today  (bloqueios do dia — ProjectLock = AgentLock + agente)
 *   - historic 7d  (dia-a-dia)
 *   - historic weeks/{days} (semana-a-semana)
 *   - historic locks/{days} (histórico de bloqueios)
 *
 * Espelha o factory do agente (`call-center-agent-summary`) mas agrega os N
 * agentes do projeto. Shapes de jornada/locks/historic são idênticos ao agente.
 * Reutiliza `callCenterProjectsFactory()` e `callCenterAgentsFactory()` para
 * coerência cross-view.
 *
 * Determinismo: mesmo `id` → mesmos dados (seed FNV-1a derivada do id).
 *
 * @module lib/presentation/factories/call-center-project-summary
 */

import { makeRng, intBetween } from "./common";
import { callCenterProjectsFactory } from "./call-center-projects";
import { callCenterAgentsFactory } from "./call-center-agents";
import type {
  AgentLiveStatus,
  AgentLock,
  AgentLocksHistoric,
  AgentHourlyCall,
  AgentHistoricDay,
  AgentHistoricWeek,
  AgentHistoricResponse,
  ProjectSummaryOverview,
  ProjectMemberRow,
  ProjectMembersResponse,
  ProjectLock,
  ProjectLocksTodayPayload,
} from "@/types/call-center";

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

/** Seed determinística a partir do id do projeto (FNV-1a 32 bit). */
function seedFromId(id: string, salt = 0): number {
  let h = 0x811c9dc5;
  const s = `proj:${id}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashDate(s: string): number {
  return s.split("-").map(Number).reduce((acc, n) => acc * 31 + n, 0);
}

// ─── resolver projeto e agentes ─────────────────────────────────────────────

function resolveProject(id: string) {
  const projects = callCenterProjectsFactory();
  const found = projects.find((p) => p.id === id);
  if (found) return found;
  return {
    id,
    name: `Projeto ${id}`,
    active: true,
    agents_count: 2,
  };
}

function getProjectAgents(id: string) {
  const agents = callCenterAgentsFactory();
  const filtered = agents.filter((a) => a.project_id === id);
  if (filtered.length > 0) return filtered;
  // Fallback: retorna os 2 primeiros agentes para projetos fora do range
  return agents.slice(0, 2);
}

/**
 * Escala do projeto no modo apresentação:
 *  - `total`  = agentes do projeto (roll-up de status no cabeçalho)
 *  - `active` = agentes que tiveram chamada hoje (entram no ranking)
 *
 * `active < total` espelha o backend (cabeçalho conta TODOS; "Agentes com
 * chamadas" só os com atividade) e gera o suficiente p/ exercitar "Top 5 +
 * Ver todos". Estável por projeto (seed sem data).
 */
function projectScale(id: string): { active: number; total: number } {
  const rng = makeRng(seedFromId(id, 777));
  const active = intBetween(rng, 7, 14);
  const idle = intBetween(rng, 2, 12);
  return { active, total: active + idle };
}

/**
 * Retorna `count` agentes do projeto: primeiro os reais (callCenterAgentsFactory),
 * depois preenche com agentes sintéticos (ids/ramais altos, sem colidir). Os
 * sintéticos resolvem no resumo individual do agente (factory determinístico por id).
 */
function getAgentsForProject(
  id: string,
  count: number,
): Array<{ id: string; name: string; extension: string }> {
  const out = getProjectAgents(id)
    .slice(0, count)
    .map((a) => ({ id: a.id, name: a.name, extension: a.extension }));
  const baseId = 9000 + Number(id) * 20;
  const baseExt = 3000 + Number(id) * 10;
  for (let i = out.length; i < count; i++) {
    out.push({
      id: String(baseId + i),
      name: `Agente ${baseId + i}`,
      extension: String(baseExt + i),
    });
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
  // Projeto agrega múltiplos agentes → volumes maiores que agente individual
  const incoming = buildBlock(rng, 30, 150, 20);
  const outgoing = buildBlock(rng, 20, 120, 15);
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

// ─── factories públicas ─────────────────────────────────────────────────────

export function projectSummaryOverviewFactory(
  id: string,
  dateStart?: string,
): ProjectSummaryOverview {
  const day = dateStart || todayStr();
  const project = resolveProject(id);
  const agentsTotal = projectScale(id).total;
  const calls = buildCallVolumes(id, day);

  // Status rollup dos agentes
  const rng = makeRng(seedFromId(id, hashDate(day) + 3));
  const logged = Math.max(1, Math.floor(agentsTotal * (0.5 + rng() * 0.4)));
  const onPause = Math.min(logged - 1, Math.floor(logged * rng() * 0.35));
  const available = Math.max(0, logged - onPause);
  const offline = agentsTotal - logged;

  // Jornada agregada — gera segundos e recalcula os percentuais das somas
  const loginSec = intBetween(rng, 4 * 3600, 9 * 3600) * logged;
  const pauseProdSec = intBetween(rng, 600, 3600) * logged;
  const pauseImprodSec = intBetween(rng, 60, 1800) * logged;
  const pauseTotalSec = pauseProdSec + pauseImprodSec;

  // Fórmulas idênticas ao agente (espelha o backend overview())
  const occupationBase = Math.max(calls.durationSec, pauseProdSec);
  const freeSec =
    loginSec > 0 ? Math.max(0, loginSec - occupationBase) : 0;
  const occupationLoggedPct =
    loginSec > 0
      ? Math.round((calls.durationSec * 10000) / loginSec) / 100
      : 0;
  const occupationProductivePct =
    occupationBase > 0
      ? Math.round((calls.durationSec * 10000) / occupationBase) / 100
      : 0;
  const totalCalls =
    calls.incoming.total + calls.outgoing.total + calls.internal.total;
  const tmoSec =
    totalCalls > 0 ? Math.round(calls.durationSec / totalCalls) : 0;

  const totalAns =
    calls.incoming.answered + calls.outgoing.answered + calls.internal.answered;
  const notAnswered = Math.max(0, totalCalls - totalAns);
  const answerRatePct =
    totalCalls > 0 ? Math.round((totalAns * 10000) / totalCalls) / 100 : 0;
  const tmaSec = totalAns > 0 ? Math.round(calls.billsecSec / totalAns) : 0;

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
    project: {
      id: Number(project.id),
      name: project.name ?? null,
      active: project.active,
      agents_count: agentsTotal,
    },
    status_now: {
      agents_total: agentsTotal,
      logged,
      available,
      on_pause: onPause,
      offline,
    },
    date: day,
    login_sec: loginSec,
    pause_productive_sec: pauseProdSec,
    pause_unproductive_sec: pauseImprodSec,
    pause_total_sec: pauseTotalSec,
    free_sec: freeSec,
    occupation_logged_pct: occupationLoggedPct,
    occupation_productive_pct: occupationProductivePct,
    tmo_sec: tmoSec,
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

const LIVE_STATUSES: Array<"DISPONIVEL" | "EM_PAUSA" | "INDISPONIVEL"> = [
  "DISPONIVEL",
  "DISPONIVEL",
  "DISPONIVEL",
  "EM_PAUSA",
  "INDISPONIVEL",
];

export function projectMembersFactory(
  id: string,
  dateStart?: string,
): ProjectMembersResponse {
  const day = dateStart || todayStr();
  // Só agentes COM atividade entram no ranking (espelha o filtro do backend).
  const agents = getAgentsForProject(id, projectScale(id).active);
  const rows: ProjectMemberRow[] = [];

  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    const rng = makeRng(seedFromId(id, hashDate(day) + 20 + i));
    const total = intBetween(rng, 10, 80);
    const answered = Math.max(0, total - intBetween(rng, 0, 12));
    const notAnswered = total - answered;
    const answerRate =
      total > 0 ? Math.round((answered * 10000) / total) / 100 : 0;
    const tmaSec = answered > 0 ? intBetween(rng, 60, 300) : 0;
    const billsecSum = answered * tmaSec;
    const liveStatus: AgentLiveStatus =
      LIVE_STATUSES[Math.floor(rng() * LIVE_STATUSES.length)];

    rows.push({
      id: agent.id,
      name: agent.name,
      extension: agent.extension,
      link: `/call-center/agents/${agent.id}/summary`,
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

export function projectHourlyFactory(
  id: string,
  direction: Direction,
  dateStart?: string,
): AgentHourlyCall[] {
  const day = dateStart || todayStr();
  const rng = makeRng(
    seedFromId(
      id,
      hashDate(day) +
        (direction === "incoming" ? 2 : direction === "outgoing" ? 3 : 4),
    ),
  );
  const out: AgentHourlyCall[] = [];
  // Projeto tem mais chamadas por hora do que agente individual
  for (let h = 8; h < 18; h++) {
    const max = direction === "internal" ? 8 : 25;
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

// ─── bloqueios do dia ────────────────────────────────────────────────────────

const DEMO_PAUSE_NAMES = ["Almoço", "Banheiro", "Café", "Reunião"];
const DEMO_SUPERVISORS = ["Mariana Costa", "Roberto Silva", "Letícia Pinto"];

export function projectLocksTodayFactory(
  id: string,
  dateStart?: string,
): ProjectLocksTodayPayload {
  const day = dateStart || todayStr();
  const agents = getProjectAgents(id);
  const rng = makeRng(seedFromId(id, hashDate(day) + 7));

  const locks: ProjectLock[] = [];

  for (const agent of agents) {
    // Cada agente tem 0-2 bloqueios com 40% de probabilidade
    if (rng() > 0.4) continue;
    const lockCount = intBetween(rng, 1, 2);
    for (let i = 0; i < lockCount; i++) {
      const pauseName =
        DEMO_PAUSE_NAMES[Math.floor(rng() * DEMO_PAUSE_NAMES.length)];
      const isInProgress = rng() < 0.3;
      const startHour = intBetween(rng, 9, 16);
      const startMin = intBetween(rng, 0, 59);
      const pauseStart = `${day} ${pad(startHour)}:${pad(startMin)}:00`;
      const durationSec = intBetween(rng, 300, 1800);
      const endHour = Math.min(
        18,
        startHour + Math.floor((startMin + durationSec / 60) / 60),
      );
      const endMin =
        (startMin + Math.floor(durationSec / 60)) % 60;
      const unlockedAt = isInProgress
        ? null
        : `${day} ${pad(endHour)}:${pad(endMin)}:00`;

      const agentLock: AgentLock = {
        id: `lock-proj${id}-${agent.id}-${i}`,
        kind: isInProgress ? "IN_PROGRESS" : "RESOLVED",
        pause_id: `p-improd`,
        pause_name: pauseName,
        pause_type: "IMPRODUTIVO",
        pause_start: pauseStart,
        unlocked_at: unlockedAt,
        duration_sec: durationSec,
        reason: isInProgress ? null : "Tempo excedido",
        supervisor_id: isInProgress ? null : "demo-sup",
        supervisor_name: isInProgress
          ? null
          : DEMO_SUPERVISORS[Math.floor(rng() * DEMO_SUPERVISORS.length)],
      };

      locks.push({
        ...agentLock,
        agent_id: Number(agent.id),
        agent_name: agent.name,
      });
    }
  }

  // Em curso primeiro, depois por pause_start desc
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

// ─── histórico ──────────────────────────────────────────────────────────────

function buildHistDay(id: string, date: Date): AgentHistoricDay {
  const ds = dayStr(date);
  const rng = makeRng(seedFromId(id, hashDate(ds) + 10));
  const callTotal = intBetween(rng, 40, 250);
  const callAns = Math.max(0, callTotal - intBetween(rng, 0, 25));
  const avgBill = intBetween(rng, 90, 240);
  const billsec = callAns * avgBill;
  const ringing = intBetween(rng, 60, 1200);
  const duration = billsec + ringing;
  const loginTime = intBetween(rng, 4 * 3600, 9 * 3600) * 2; // múltiplos agentes
  const pauseProd = intBetween(rng, 600, 3600);
  const pauseImprod = intBetween(rng, 60, 1800);
  const occupationBase = Math.max(duration, pauseProd);
  const freeTime = Math.max(0, loginTime - occupationBase);
  const occLogged =
    loginTime > 0
      ? Math.round((duration * 10000) / loginTime) / 100
      : 0;
  const occProd =
    occupationBase > 0
      ? Math.round((duration * 10000) / occupationBase) / 100
      : 0;
  const tmo = callTotal > 0 ? Math.round(duration / callTotal) : 0;
  return {
    period_date: ds,
    // extension = id do projeto (analogia ao campo extension no histórico do agente)
    extension: id,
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

export function projectHistoric7dFactory(
  id: string,
): AgentHistoricResponse<AgentHistoricDay> {
  const today = parseDayLocal(todayStr());
  const data: AgentHistoricDay[] = [];
  for (let i = 6; i >= 0; i--) {
    data.push(buildHistDay(id, addDays(today, -i)));
  }
  return { data };
}

export function projectHistoricWeeksFactory(
  id: string,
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
      const dayRow = buildHistDay(id, addDays(weekStart, d));
      callTotal += dayRow.call_total_sum;
      callAns += dayRow.call_answered_sum;
      loginTime += dayRow.login_time_sum;
      pauseProd += dayRow.pause_time_productive_sum;
      pauseImprod += dayRow.pause_time_unproductive_sum;
      duration += dayRow.duration_sum;
      billsec += dayRow.billsec_sum;
      ringing += dayRow.ringing_sum;
    }
    const occupationBase = Math.max(duration, pauseProd);
    const freeTime = Math.max(0, loginTime - occupationBase);
    const occLogged =
      loginTime > 0
        ? Math.round((duration * 10000) / loginTime) / 100
        : 0;
    const occProd =
      occupationBase > 0
        ? Math.round((duration * 10000) / occupationBase) / 100
        : 0;
    const tmo = callTotal > 0 ? Math.round(duration / callTotal) : 0;
    weeks.push({
      week_start_date: dayStr(weekStart),
      week_end_date: dayStr(weekEnd),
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

export function projectHistoricLocksFactory(
  id: string,
  days: number,
): AgentLocksHistoric {
  const safe = Math.min(90, Math.max(7, days));
  const rng = makeRng(seedFromId(id, hashDate(`hist-locks-${safe}`)));

  const baseMin = Math.max(0, Math.floor(safe / 30) - 1);
  const baseMax = Math.max(1, Math.floor(safe / 6));
  // Projetos têm mais bloqueios que agentes individuais (múltiplos membros)
  const total = intBetween(rng, baseMin * 2, baseMax * 3);

  if (total === 0) {
    return {
      days: safe,
      total: 0,
      total_locked_sec: 0,
      avg_locked_sec: 0,
      top_pauses: [],
    };
  }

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
