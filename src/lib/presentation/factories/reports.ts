/**
 * Reports Factory
 *
 * Espelha 1:1 o que o backend `ez-call-api` devolve:
 *
 * - **Analítico (PBX e CC)** = lista de chamadas individuais. Cada linha
 *   tem `type` ∈ {INCOMING, OUTGOING, ANSWEREDINQUEUE, INTERNALIN,
 *   INTERNALOUT, ABANDONEDINQUEUE} (NÃO existe `TOTAL` aqui).
 *
 * - **Sintético (PBX e CC)** = agrupado por ramal × tipo + linha extra
 *   `type=TOTAL` que soma tudo daquele ramal — exatamente como o
 *   `report_synthetic*` é populado pelo pipeline `call_processed`.
 *
 * - **Pausas/Desbloqueios** = eventos com agente + pausa.
 *
 * Tudo usa _canonical para consistência cross-view.
 *
 * @module lib/presentation/factories/reports
 */

import type {
  PbxAnalyticRow,
  PbxSyntheticRow,
  CcAnalyticRow,
  CcSyntheticRow,
  CcOperationalRow,
  PauseReportRow,
  UnlockReportRow,
  CallType,
  Disposition,
} from "@/types/reports";
import { makeRng, intBetween, pick } from "./common";
import {
  CANONICAL_PEOPLE,
  CANONICAL_PROJECTS,
  departmentById,
  personByExtension,
} from "./_canonical";
import { callCenterAgentsFactory } from "./call-center-agents";
import { callCenterPausesFactory } from "./call-center-pauses";

// ─── Helpers ───────────────────────────────────────────────────────────────

const DISPOSITIONS: Disposition[] = [
  "ANSWERED",
  "ANSWERED",
  "ANSWERED",
  "NO ANSWER",
  "BUSY",
  "FAILED",
];

const QUEUE_EXTENSIONS = [
  "5001",
  "5002",
  "5003",
  "5004",
  "5005",
  "5006",
  "5007",
  "5008",
  "5009",
  "5010",
];

// Tipos PBX usados em factories analíticas (com peso) — inclui tudo,
// incluindo abandonadas e filas para que o analítico mostre variedade.
const PBX_TYPES_WEIGHTED: CallType[] = [
  "OUTGOING",
  "OUTGOING",
  "OUTGOING",
  "INCOMING",
  "INCOMING",
  "ANSWEREDINQUEUE",
  "INTERNALIN",
  "INTERNALOUT",
  "ABANDONEDINQUEUE",
];

const CC_TYPES_WEIGHTED: CallType[] = [
  "ANSWEREDINQUEUE",
  "ANSWEREDINQUEUE",
  "ANSWEREDINQUEUE",
  "OUTGOING",
  "OUTGOING",
  "ABANDONEDINQUEUE",
  "INTERNALOUT",
];

/** Tipos core (não-fila) do PBX — usados no sintético como base de cada ramal. */
const PBX_CORE_TYPES: CallType[] = [
  "INCOMING",
  "OUTGOING",
  "INTERNALIN",
  "INTERNALOUT",
];

/** Tipos core (não-fila) do CC — usados no sintético. */
const CC_CORE_TYPES: CallType[] = [
  "OUTGOING",
  "INTERNALOUT",
];

function brPhone(rng: () => number): string {
  const ddd = intBetween(rng, 11, 85);
  const a = intBetween(rng, 9000, 9999);
  const b = intBetween(rng, 1000, 9999);
  return `${ddd}${a}${b}`;
}

function formatDateTime(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").slice(0, 19);
}

function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function brDate(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

// ─── PBX Analítico (lista de chamadas) ─────────────────────────────────────

const PBX_ANALYTIC_COUNT = 350;

export function pbxAnalyticReportFactory(opts?: { seed?: number }): PbxAnalyticRow[] {
  const rng = makeRng(opts?.seed ?? 4400);
  const items: PbxAnalyticRow[] = [];

  for (let i = 0; i < PBX_ANALYTIC_COUNT; i++) {
    const type = pick(rng, PBX_TYPES_WEIGHTED);
    const person = CANONICAL_PEOPLE[intBetween(rng, 0, CANONICAL_PEOPLE.length - 1)];
    const dept = departmentById(person.department_id);
    const dst =
      type === "INTERNALIN" || type === "INTERNALOUT"
        ? String(intBetween(rng, 1001, 1040))
        : brPhone(rng);
    const duration = intBetween(rng, 15, 900);

    // Disposition coerente com type
    let disposition: Disposition;
    if (type === "ABANDONEDINQUEUE") disposition = "ABANDONED";
    else if (type === "ANSWEREDINQUEUE") disposition = "ANSWERED";
    else disposition = pick(rng, DISPOSITIONS);

    const billsec =
      disposition === "ANSWERED" ? intBetween(rng, 5, duration - 5) : 0;
    const calldateMs = Date.now() - intBetween(rng, 0, 86_400_000 * 7);

    const row: PbxAnalyticRow = {
      calldate: formatDateTime(calldateMs),
      type,
      extension: person.extension,
      name: person.name,
      department_name: dept?.name,
      dst,
      duration,
      billsec,
      disposition,
      uniqueid: `${calldateMs}.${i}`,
      linkedid: `${calldateMs}.${i}`,
    };

    if (type === "ANSWEREDINQUEUE" || type === "ABANDONEDINQUEUE") {
      const qIdx = intBetween(rng, 0, QUEUE_EXTENSIONS.length - 1);
      row.queue_id = QUEUE_EXTENSIONS[qIdx];
      row.queue_name = CANONICAL_PROJECTS[qIdx]?.name;
    }
    items.push(row);
  }

  items.sort((a, b) => (a.calldate < b.calldate ? 1 : -1));
  return items;
}

// ─── PBX Sintético ─────────────────────────────────────────────────────────
//
// Para cada ramal, geramos várias linhas (uma por tipo que teve atividade)
// + uma linha agregadora type='TOTAL' somando tudo daquele ramal.
// Idêntico ao que `report_synthetic` armazena.

type SyntheticLine = {
  type: CallType;
  call_total: number;
  call_answered: number;
  ringing: number;
  billsec: number;
  duration: number;
};

function buildSyntheticLine(rng: () => number, type: CallType): SyntheticLine {
  const callTotal = intBetween(rng, 2, 15);
  // Cada tipo tem sua taxa típica de atendimento:
  //  - ABANDONEDINQUEUE: 0% (definição: chamada abandonada na fila)
  //  - ANSWEREDINQUEUE: 100% (definição: atendida na fila)
  //  - Demais: 50–85% (varia mais para mostrar não-atendidas)
  const answeredRate =
    type === "ABANDONEDINQUEUE" ? 0
      : type === "ANSWEREDINQUEUE" ? 1
      : 0.5 + rng() * 0.35;
  const callAnswered = Math.round(callTotal * answeredRate);
  const billsec = callAnswered * intBetween(rng, 60, 240);
  const ringing = callTotal * intBetween(rng, 5, 25);
  const duration = billsec + ringing;
  return { type, call_total: callTotal, call_answered: callAnswered, ringing, billsec, duration };
}

/**
 * Constrói as linhas do sintético para um ramal. Sempre inclui pelo menos
 * UMA linha de cada categoria principal (atendida, não-atendida normal, e
 * fila se aplicável) para que a demo mostre as 3 colunas (Atendidas /
 * Não Atendidas / Total) com valores reais.
 *
 *  - `coreTypes`: tipos não-fila (INCOMING, OUTGOING, INTERNAL*) — todo
 *    ramal recebe pelo menos 1.
 *  - `hasQueue`: se true, ramal também ganha ANSWEREDINQUEUE +
 *    ABANDONEDINQUEUE (caso típico de operador de CC ou ramal que recebe
 *    chamadas de fila).
 */
function buildSyntheticBaseLines(
  rng: () => number,
  coreTypes: CallType[],
  hasQueue: boolean,
): SyntheticLine[] {
  const lines: SyntheticLine[] = [];
  const pickedCore = new Set<CallType>();

  // Garantir 2 tipos core distintos (ex.: Entrada + Saída).
  while (pickedCore.size < 2 && pickedCore.size < coreTypes.length) {
    pickedCore.add(pick(rng, coreTypes));
  }
  // Chance de incluir mais 1-2 (ex.: ramais que também tem internas).
  if (rng() > 0.4) pickedCore.add(pick(rng, coreTypes));
  if (rng() > 0.7) pickedCore.add(pick(rng, coreTypes));

  for (const type of pickedCore) {
    lines.push(buildSyntheticLine(rng, type));
  }

  if (hasQueue) {
    // ANSWEREDINQUEUE sempre presente para ramais de fila.
    lines.push(buildSyntheticLine(rng, "ANSWEREDINQUEUE"));
    // Maior parte dos ramais de fila tem abandonadas (75% de chance).
    if (rng() > 0.25) {
      lines.push(buildSyntheticLine(rng, "ABANDONEDINQUEUE"));
    }
  }

  return lines;
}

export function pbxSyntheticReportFactory(opts?: { seed?: number }): PbxSyntheticRow[] {
  const rng = makeRng(opts?.seed ?? 5500);
  const today = brDate(Date.now());
  const startDateStr = brDate(Date.now() - 7 * 86_400_000);
  const rows: PbxSyntheticRow[] = [];

  for (const person of CANONICAL_PEOPLE) {
    // Ramais 1001-1020 são operadores de CC, recebem chamadas de fila no PBX
    // também. Ramais 1021-1040 são administrativos sem fila.
    const ext = parseInt(person.extension, 10);
    const hasQueue = ext >= 1001 && ext <= 1020;
    const baseLines = buildSyntheticBaseLines(rng, PBX_CORE_TYPES, hasQueue);
    let totalCall = 0;
    let totalAnswered = 0;
    let totalRinging = 0;
    let totalBillsec = 0;
    let totalDuration = 0;

    for (const ln of baseLines) {
      const tma = ln.call_answered > 0 ? Math.round(ln.billsec / ln.call_answered) : 0;
      rows.push({
        type: ln.type,
        start_date: startDateStr,
        end_date: today,
        extension: person.extension,
        name: person.name,
        call_total: ln.call_total,
        call_answered: ln.call_answered,
        ringing: ln.ringing,
        billsec: ln.billsec,
        duration: ln.duration,
        tma,
      });
      totalCall += ln.call_total;
      totalAnswered += ln.call_answered;
      totalRinging += ln.ringing;
      totalBillsec += ln.billsec;
      totalDuration += ln.duration;
    }

    // Linha TOTAL para esse ramal — somando todas as linhas-tipo dele.
    const totalTma = totalAnswered > 0 ? Math.round(totalDuration / totalCall) : 0;
    rows.push({
      type: "TOTAL",
      start_date: startDateStr,
      end_date: today,
      extension: person.extension,
      name: person.name,
      call_total: totalCall,
      call_answered: totalAnswered,
      ringing: totalRinging,
      billsec: totalBillsec,
      duration: totalDuration,
      tma: totalTma,
    });
  }
  return rows;
}

// ─── CC Analítico ──────────────────────────────────────────────────────────

const CC_ANALYTIC_COUNT = 250;

export function ccAnalyticReportFactory(opts?: { seed?: number }): CcAnalyticRow[] {
  const rng = makeRng(opts?.seed ?? 6600);
  const agents = callCenterAgentsFactory();
  const items: CcAnalyticRow[] = [];

  for (let i = 0; i < CC_ANALYTIC_COUNT; i++) {
    const agent = pick(rng, agents);
    const type = pick(rng, CC_TYPES_WEIGHTED);
    const duration = intBetween(rng, 30, 600);

    let disposition: Disposition;
    if (type === "ABANDONEDINQUEUE") disposition = "ABANDONED";
    else if (type === "ANSWEREDINQUEUE") disposition = "ANSWERED";
    else disposition = pick(rng, DISPOSITIONS);

    const billsec =
      disposition === "ANSWERED" ? intBetween(rng, 10, duration - 5) : 0;
    const dst =
      type === "INTERNALOUT"
        ? String(intBetween(rng, 1001, 1040))
        : brPhone(rng);
    const calldateMs = Date.now() - intBetween(rng, 0, 86_400_000 * 7);

    const row: CcAnalyticRow = {
      calldate: formatDateTime(calldateMs),
      type,
      extension: agent.extension,
      agent_name: agent.name,
      project_name: agent.project_name ?? "",
      dst,
      duration,
      billsec,
      disposition,
      uniqueid: `${calldateMs}.${i}`,
      linkedid: `${calldateMs}.${i}`,
    };

    if (type === "ANSWEREDINQUEUE" || type === "ABANDONEDINQUEUE") {
      const projIdx = CANONICAL_PROJECTS.findIndex((p) => p.id === agent.project_id);
      const qIdx = projIdx >= 0 && projIdx < QUEUE_EXTENSIONS.length ? projIdx : 0;
      row.queue_id = QUEUE_EXTENSIONS[qIdx];
      row.queue_name = CANONICAL_PROJECTS[qIdx]?.name;
    }
    items.push(row);
  }

  items.sort((a, b) => (a.calldate < b.calldate ? 1 : -1));
  return items;
}

// ─── CC Sintético ──────────────────────────────────────────────────────────
//
// Mesma estrutura do PBX Sintético + colunas de pausas/ocupação/TMO.

export function ccSyntheticReportFactory(opts?: { seed?: number }): CcSyntheticRow[] {
  const rng = makeRng(opts?.seed ?? 7700);
  const today = brDate(Date.now());
  const startDateStr = brDate(Date.now() - 7 * 86_400_000);
  const agents = callCenterAgentsFactory();
  const rows: CcSyntheticRow[] = [];

  for (const agent of agents) {
    // Todo operador de CC tem fila (essência do produto).
    const baseLines = buildSyntheticBaseLines(rng, CC_CORE_TYPES, true);

    // Métricas de jornada são por ramal/agente — somam apenas uma vez,
    // mas ficam visíveis em cada linha-tipo (replicadas) e na linha TOTAL.
    const loginTime = intBetween(rng, 14_400, 28_800);
    const pauseProd = intBetween(rng, 600, 3600);
    const pauseImprod = intBetween(rng, 60, 1200);
    const pauseTotal = pauseProd + pauseImprod;

    let totalCall = 0;
    let totalAnswered = 0;
    let totalRinging = 0;
    let totalBillsec = 0;
    let totalDuration = 0;

    for (const ln of baseLines) {
      const tma = ln.call_answered > 0 ? Math.round(ln.billsec / ln.call_answered) : 0;
      // Atribui frações da jornada proporcionais ao volume desse tipo.
      const ratio = ln.call_total > 0 ? ln.call_total : 0;
      const freeTime = Math.max(0, loginTime - ln.billsec - pauseTotal);

      rows.push({
        type: ln.type,
        start_date: startDateStr,
        end_date: today,
        extension: agent.extension,
        agent_name: agent.name,
        call_total: ln.call_total,
        call_answered: ln.call_answered,
        ringing: ln.ringing,
        billsec: ln.billsec,
        duration: ln.duration,
        tma,
        login_time: loginTime,
        free_time: freeTime,
        pause_time_productive: pauseProd,
        pause_time_unproductive: pauseImprod,
        pause_time: pauseTotal,
        logged_occupation_logged: Math.min(100, Math.round((loginTime / 28_800) * 100)),
        logged_occupation_productive:
          loginTime > 0
            ? Math.min(100, Math.round(((ln.billsec + pauseProd) / loginTime) * 100))
            : 0,
        tmo: ln.call_answered > 0 ? Math.round((ln.billsec + ln.ringing) / ln.call_answered) : 0,
      });

      totalCall += ln.call_total;
      totalAnswered += ln.call_answered;
      totalRinging += ln.ringing;
      totalBillsec += ln.billsec;
      totalDuration += ln.duration;
      void ratio;
    }

    // Linha TOTAL agregadora
    const totalTma = totalAnswered > 0 ? Math.round(totalDuration / totalCall) : 0;
    const totalFree = Math.max(0, loginTime - totalBillsec - pauseTotal);
    rows.push({
      type: "TOTAL",
      start_date: startDateStr,
      end_date: today,
      extension: agent.extension,
      agent_name: agent.name,
      call_total: totalCall,
      call_answered: totalAnswered,
      ringing: totalRinging,
      billsec: totalBillsec,
      duration: totalDuration,
      tma: totalTma,
      login_time: loginTime,
      free_time: totalFree,
      pause_time_productive: pauseProd,
      pause_time_unproductive: pauseImprod,
      pause_time: pauseTotal,
      logged_occupation_logged: Math.min(100, Math.round((loginTime / 28_800) * 100)),
      logged_occupation_productive:
        loginTime > 0
          ? Math.min(100, Math.round(((totalBillsec + pauseProd) / loginTime) * 100))
          : 0,
      tmo: totalAnswered > 0 ? Math.round((totalBillsec + totalRinging) / totalAnswered) : 0,
    });
  }
  return rows;
}

// ─── CC Operacional (jornada por agente) ────────────────────────────────────
//
// Modo apresentação: emite 1 linha consolidada por agente (row_type='TOTAL').
// Simplificação: não diferencia daily/consolidated (suficiente p/ o demo).

export function ccOperationalReportFactory(opts?: { seed?: number }): CcOperationalRow[] {
  const rng = makeRng(opts?.seed ?? 7710);
  const agents = callCenterAgentsFactory();
  const rows: CcOperationalRow[] = [];

  agents.forEach((agent, i) => {
    const loginTime = intBetween(rng, 14_400, 28_800);
    const pauseProd = intBetween(rng, 600, 3600);
    const pauseImprod = intBetween(rng, 60, 1200);
    const pauseTotal = pauseProd + pauseImprod;
    const duration = intBetween(rng, 0, 12_000);
    const callTotal = intBetween(rng, 0, 60);
    const freeTime = Math.max(0, loginTime - Math.max(duration, pauseProd));

    rows.push({
      row_type: "TOTAL",
      agent_id: i + 1,
      extension: agent.extension,
      agent_name: agent.name,
      project_name: null,
      event_date: null,
      login_time: loginTime,
      free_time: freeTime,
      pause_time: pauseTotal,
      pause_time_productive: pauseProd,
      pause_time_unproductive: pauseImprod,
      logged_occupation_logged: loginTime > 0 ? Math.min(100, Math.round((duration / loginTime) * 100)) : 0,
      logged_occupation_productive: Math.min(100, Math.round((duration / Math.max(duration, pauseProd, 1)) * 100)),
      tma: callTotal > 0 ? Math.round(duration / callTotal) : null,
      tmo: callTotal > 0 ? Math.round((duration + pauseProd) / callTotal) : null,
    });
  });

  return rows;
}

// ─── CC Pausas (eventos) ───────────────────────────────────────────────────

const PAUSE_STATUSES = ["Encerrada", "Encerrada", "Em andamento", "Desbloqueada"];

export function ccPausesReportFactory(opts?: { seed?: number }): PauseReportRow[] {
  const rng = makeRng(opts?.seed ?? 8800);
  const agents = callCenterAgentsFactory();
  const pauses = callCenterPausesFactory();
  const rows: PauseReportRow[] = [];

  for (let i = 0; i < 80; i++) {
    const agent = pick(rng, agents);
    const pause = pick(rng, pauses);
    const daysAgo = intBetween(rng, 0, 6);
    const startMs = Date.now() - daysAgo * 86_400_000 - intBetween(rng, 0, 28_800_000);
    const duration = intBetween(rng, 60, pause.limit * 60 + intBetween(rng, -120, 300));
    const endMs = startMs + duration * 1000;

    rows.push({
      id: `pause_${i + 1}`,
      extension: agent.extension,
      agent_name: agent.name,
      start: formatDateTime(startMs),
      end: formatDateTime(endMs),
      duration,
      pause_name: pause.name,
      status: pick(rng, PAUSE_STATUSES),
      pause_type: pause.type,
      project_name: agent.project_name ?? "",
    });
  }
  rows.sort((a, b) => (a.start < b.start ? 1 : -1));
  return rows;
}

// ─── CC Desbloqueios (eventos) ─────────────────────────────────────────────

const UNLOCK_REASONS = [
  "Estouro de limite",
  "Solicitação do operador",
  "Reorganização de fila",
  "Atendimento urgente",
  "Pausa em horário inadequado",
];

export function ccUnlocksReportFactory(opts?: { seed?: number }): UnlockReportRow[] {
  const rng = makeRng(opts?.seed ?? 9900);
  const agents = callCenterAgentsFactory();
  const pauses = callCenterPausesFactory();
  const rows: UnlockReportRow[] = [];

  for (let i = 0; i < 35; i++) {
    const agent = pick(rng, agents);
    const daysAgo = intBetween(rng, 0, 6);
    // Supervisor é uma das 4 primeiras pessoas canônicas
    const supervisorRamal = String(intBetween(rng, 1001, 1004));
    const supervisor = personByExtension(supervisorRamal)?.name ?? "Ana Silva";

    // ~1 em cada 6 linhas é um bloqueio de LOGIN (atraso na entrada), para o
    // demo exercitar o badge "Login" e o rótulo "Atraso no login". O restante
    // são pausas improdutivas (duração da pausa).
    if (i % 6 === 0) {
      // LOGIN: limite 10min, tolerância 1min (espelha a pausa LOGIN canônica).
      const limitSec = 600;
      const toleranceSec = 60;
      const allowedSec = limitSec + toleranceSec; // 660
      const delaySec = allowedSec + intBetween(rng, 60, 540); // atraso > permitido
      const loginStartMs =
        Date.now() - daysAgo * 86_400_000 - intBetween(rng, 0, 28_800_000);
      const entradaPrevistaMs = loginStartMs - delaySec * 1000;
      const unlockMs = loginStartMs + intBetween(rng, 2, 10) * 60 * 1000;

      rows.push({
        id: `unlock_${i + 1}`,
        extension: agent.extension,
        agent_name: agent.name,
        pause_name: "LOGIN",
        agent_project: agent.project_name ?? "",
        date: formatDateTime(unlockMs),
        pause_start: formatDateTime(loginStartMs),
        supervisor_name: supervisor,
        reason: "Login atrasado - liberado para iniciar turno",
        total_seconds: delaySec, // atraso na entrada
        exceeded_seconds: Math.max(0, delaySec - allowedSec),
        allowed_seconds: allowedSec,
        limit_seconds: limitSec,
        tolerance_seconds: toleranceSec,
        locked_at: formatDateTime(entradaPrevistaMs + allowedSec * 1000),
        is_login: true,
      });
      continue;
    }

    const pause = pick(rng, pauses);
    const pauseStartMs =
      Date.now() - daysAgo * 86_400_000 - intBetween(rng, 0, 28_800_000);
    const lateMin = intBetween(rng, 2, 25);
    const unlockMs = pauseStartMs + (pause.limit + lateMin) * 60 * 1000;

    const limitSec = pause.limit * 60;
    const toleranceSec = pause.tolerance * 60;
    const allowedSec = limitSec + toleranceSec;
    const totalSec = (pause.limit + lateMin) * 60;
    const exceededSec = Math.max(0, totalSec - allowedSec);
    const lockedMs = pauseStartMs + allowedSec * 1000;

    rows.push({
      id: `unlock_${i + 1}`,
      extension: agent.extension,
      agent_name: agent.name,
      pause_name: pause.name,
      agent_project: agent.project_name ?? "",
      date: formatDateTime(unlockMs),
      pause_start: formatDateTime(pauseStartMs),
      supervisor_name: supervisor,
      reason: pick(rng, UNLOCK_REASONS),
      total_seconds: totalSec,
      exceeded_seconds: exceededSec,
      allowed_seconds: allowedSec,
      limit_seconds: limitSec,
      tolerance_seconds: toleranceSec,
      locked_at: formatDateTime(lockedMs),
      is_login: false,
    });
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  return rows;
}
