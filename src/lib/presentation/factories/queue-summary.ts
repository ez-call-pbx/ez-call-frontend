/**
 * Queue Summary Factory
 *
 * Produz os payloads dos endpoints de /queues/{ext}/summary/* em modo
 * apresentação:
 *   - overview     (KPIs do dia + status atual + SLA + distribuição)
 *   - live         (fila ao vivo: aguardando + membros)
 *   - members      (roster de membros com métricas do dia)
 *   - calls/hourly (chamadas por hora)
 *   - historic/7d  (dia-a-dia)
 *   - historic/weeks/{days} (semana-a-semana)
 *
 * Determinismo:
 *   - mesmo `ext` → mesmos dados sempre (seed derivada da extension).
 *   - nome/members_count vêm de `queuesFactory()` → coerência com a tabela de filas.
 *   - membros vêm de `QUEUE_MEMBER_MAP` → nomes consistentes com queue-members handler.
 *
 * @module lib/presentation/factories/queue-summary
 */

import { makeRng, intBetween } from "./common";
import { queuesFactory } from "./queues";
import { QUEUE_MEMBER_MAP } from "./queue-members";
import { personByExtension } from "./_canonical";
import type {
  QueueSummaryOverview,
  QueueSlaDistributionBands,
  QueueLiveResponse,
  QueueLiveEntry,
  QueueLiveMember,
  QueueMembersResponse,
  QueueMemberRow,
  QueueHourlyPoint,
  QueueHistoricResponse,
  QueueHistoricRow,
} from "@/types/queues";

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

// ─── helpers de seed (mesma lógica do agent summary) ───────────────────────

/**
 * Seed determinística a partir da extension + salt (FNV-1a 32 bit).
 * Garante que a mesma fila sempre veja os mesmos dados no demo.
 */
function seedFromId(ext: string, salt = 0): number {
  let h = 0x811c9dc5;
  const s = `${ext}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashDate(s: string): number {
  return s.split("-").map(Number).reduce((acc, n) => acc * 31 + n, 0);
}

// ─── helper de distribuição em bandas ──────────────────────────────────────

/**
 * Distribui `total` em 7 bandas (upto_10/20/30/40/50/60/above_60) de modo
 * que a soma seja igual ao total.
 */
function distributeToBands(
  rng: () => number,
  total: number,
): QueueSlaDistributionBands {
  if (total === 0) {
    return {
      upto_10: 0,
      upto_20: 0,
      upto_30: 0,
      upto_40: 0,
      upto_50: 0,
      upto_60: 0,
      above_60: 0,
    };
  }
  const k = 7;
  const buckets: number[] = [];
  let remaining = total;
  for (let i = 0; i < k - 1; i++) {
    const share = Math.floor(rng() * (remaining / (k - i)) * 2);
    const capped = Math.min(share, remaining);
    buckets.push(capped);
    remaining -= capped;
  }
  buckets.push(remaining);
  return {
    upto_10: buckets[0],
    upto_20: buckets[1],
    upto_30: buckets[2],
    upto_40: buckets[3],
    upto_50: buckets[4],
    upto_60: buckets[5],
    above_60: buckets[6],
  };
}

// ─── resolver fila ─────────────────────────────────────────────────────────

function resolveQueue(ext: string): {
  extension: string;
  name: string;
  members_count: number;
} {
  const rng = makeRng(seedFromId(ext, 0));
  const queues = queuesFactory();
  const found = queues.find((q) => q.extension === ext);
  if (found) {
    return {
      extension: found.extension,
      name: found.descr,
      members_count: found.members_count ?? intBetween(rng, 2, 8),
    };
  }
  return {
    extension: ext,
    name: `Fila ${ext}`,
    members_count: intBetween(rng, 2, 8),
  };
}

// ─── resolver membros da fila ───────────────────────────────────────────────

function resolveMembers(
  ext: string,
): Array<{ extension: string; name: string }> {
  const row = QUEUE_MEMBER_MAP.find((m) => m.queueExt === ext);
  if (row) {
    return row.agentExts.map((agentExt) => {
      const extStr = String(agentExt);
      const person = personByExtension(extStr);
      return { extension: extStr, name: person?.name ?? `Ramal ${extStr}` };
    });
  }
  // Fila fora do mapa: gerar membros fictícios baseados em members_count
  const q = resolveQueue(ext);
  const count = q.members_count;
  const result: Array<{ extension: string; name: string }> = [];
  for (let i = 0; i < count; i++) {
    const agentExt = String(1001 + i);
    const person = personByExtension(agentExt);
    result.push({
      extension: agentExt,
      name: person?.name ?? `Ramal ${agentExt}`,
    });
  }
  return result;
}

/**
 * Escala da fila no modo apresentação:
 *  - `total`     = membros (roll-up de prontidão no cabeçalho)
 *  - `producers` = membros que ATENDERAM hoje (entram no ranking)
 *
 * `producers <= total` espelha o backend (ranking = quem atendeu; cabeçalho =
 * roster ao vivo) e gera o suficiente p/ exercitar "Top 5 + Ver todos". Estável
 * por fila (seed sem data). Realista: pode ter atendido mais gente hoje do que
 * está logada agora.
 */
function queueScale(ext: string): { producers: number; total: number } {
  const rng = makeRng(seedFromId(ext, 888));
  const producers = intBetween(rng, 7, 14);
  const idle = intBetween(rng, 1, 8);
  return { producers, total: producers + idle };
}

/**
 * Retorna `count` membros que atenderam: primeiro o roster (`resolveMembers`),
 * depois preenche com ramais sintéticos (sem colidir). Usado só pelo ranking
 * de produção do resumo da fila.
 */
function getQueueProducers(
  ext: string,
  count: number,
): Array<{ extension: string; name: string }> {
  const out = resolveMembers(ext).slice(0, count);
  const used = new Set(out.map((m) => m.extension));
  let n = 1001;
  while (out.length < count) {
    const extStr = String(n);
    n++;
    if (used.has(extStr)) continue;
    used.add(extStr);
    const person = personByExtension(extStr);
    out.push({ extension: extStr, name: person?.name ?? `Ramal ${extStr}` });
  }
  return out;
}

/**
 * Quantas chamadas aguardando no modo apresentação. Fonte ÚNICA p/ o badge do
 * cabeçalho (overview) E o card "Aguardando agora" (live) — assim os dois sempre
 * batem. Garante ≥2 p/ a UX do card (timer ao vivo + alerta de espera longa)
 * estar sempre visível no demo. Seed estável por fila.
 */
function queueWaitingCount(ext: string): number {
  return intBetween(makeRng(seedFromId(ext, 555)), 2, 6);
}

// ─── nomes de chamadores demo ───────────────────────────────────────────────

const CALLER_NAMES = [
  "Maria Oliveira",
  "Carlos Souza",
  "Fernanda Lima",
  "Ricardo Gomes",
  "Patrícia Ferreira",
] as const;

const CALLER_DDDS = [11, 21, 31, 41, 51, 61, 71, 81, 85];

function makeCallerNum(rng: () => number): string {
  const ddd = CALLER_DDDS[Math.floor(rng() * CALLER_DDDS.length)];
  const num = intBetween(rng, 90000000, 99999999);
  return `(${ddd}) ${num}`;
}

// ─── live_status para membros de fila ──────────────────────────────────────

type QueueLiveStatus = "DISPONIVEL" | "EM_LIGACAO" | "EM_PAUSA" | "INDISPONIVEL";

function deriveLiveStatus(
  rng: () => number,
): { live_status: QueueLiveStatus; paused: boolean; incall: boolean; status: number } {
  const roll = rng();
  if (roll < 0.45) {
    return { live_status: "DISPONIVEL", paused: false, incall: false, status: 1 };
  }
  if (roll < 0.65) {
    return { live_status: "EM_LIGACAO", paused: false, incall: true, status: 2 };
  }
  if (roll < 0.80) {
    return { live_status: "EM_PAUSA", paused: true, incall: false, status: 1 };
  }
  return { live_status: "INDISPONIVEL", paused: false, incall: false, status: 5 };
}

// ─── factories públicas ─────────────────────────────────────────────────────

export function queueSummaryOverviewFactory(
  ext: string,
  dateStart?: string,
  threshold?: number,
): QueueSummaryOverview {
  const day = dateStart || todayStr();
  const rng = makeRng(seedFromId(ext, hashDate(day)));
  const queue = resolveQueue(ext);

  // status_now — roster ao vivo (>= produtores do dia, p/ coerência com o ranking)
  const membersTotal = queueScale(ext).total;
  // Distribute members into available / on_pause / in_call (sum ≤ total)
  const membersInCall = Math.min(membersTotal, intBetween(rng, 0, Math.max(1, Math.floor(membersTotal * 0.3))));
  const remainAfterCall = membersTotal - membersInCall;
  const membersOnPause = Math.min(remainAfterCall, intBetween(rng, 0, Math.max(1, Math.floor(membersTotal * 0.25))));
  const membersAvailable = remainAfterCall - membersOnPause;
  const waiting = queueWaitingCount(ext);

  // Chamadas do dia
  const answered = intBetween(rng, 30, 150);
  const abandoned = intBetween(rng, 5, Math.max(6, Math.floor(answered * 0.3)));
  const offered = answered + abandoned;
  const abandonmentRate =
    offered > 0 ? Math.round((abandoned * 10000) / offered) / 100 : 0;

  // Tempos plausíveis (em segundos)
  const tmaSec = intBetween(rng, 60, 300);
  const avgWaitSec = intBetween(rng, 5, 60);
  const avgAbandonSec = intBetween(rng, 10, 90);

  // SLA
  const thresholdSec = threshold ?? 20;
  // answered_within: fraction that was answered within threshold (50-90% of answered)
  const answeredWithin = Math.floor(answered * (0.5 + rng() * 0.4));
  const serviceLevelPct =
    offered > 0
      ? Math.min(100, Math.round((answeredWithin * 10000) / offered) / 100)
      : 0;

  // RNG for distributions (offset +1 to avoid correlation with main data)
  const rngDist = makeRng(seedFromId(ext, hashDate(day) + 1));
  const distributionAnswered = distributeToBands(rngDist, answered);
  const distributionAbandoned = distributeToBands(rngDist, abandoned);

  return {
    queue: {
      extension: queue.extension,
      name: queue.name,
      members_count: membersTotal,
    },
    date: day,
    status_now: {
      waiting,
      members_total: membersTotal,
      members_available: membersAvailable,
      members_on_pause: membersOnPause,
      members_in_call: membersInCall,
    },
    offered,
    answered,
    abandoned,
    abandonment_rate: abandonmentRate,
    tma_sec: tmaSec,
    avg_wait_sec: avgWaitSec,
    avg_abandon_sec: avgAbandonSec,
    sla: {
      threshold_sec: thresholdSec,
      answered_within: answeredWithin,
      service_level_pct: serviceLevelPct,
    },
    distribution: {
      answered: distributionAnswered,
      abandoned: distributionAbandoned,
    },
  };
}

export function queueLiveFactory(ext: string): QueueLiveResponse {
  // Live usa seed fixa por extension (estável entre reloads durante a sessão)
  const rng = makeRng(seedFromId(ext, 9999));
  const waiting = queueWaitingCount(ext);
  const members = resolveMembers(ext);

  // Esperas em ordem DECRESCENTE por posição: #1 aguarda há mais tempo (realista)
  // e tende a ≥60s → exercita o alerta de espera longa no card.
  const waits = Array.from({ length: waiting }, () => intBetween(rng, 15, 180)).sort(
    (a, b) => b - a,
  );
  const entries: QueueLiveEntry[] = waits.map((wait, i) => ({
    position: i + 1,
    wait,
    calleridnum: makeCallerNum(rng),
    calleridname: CALLER_NAMES[Math.floor(rng() * CALLER_NAMES.length)],
  }));

  // RNG for member statuses — separate stream to avoid coupling with entries
  const rngMembers = makeRng(seedFromId(ext, 9998));
  const liveMembers: QueueLiveMember[] = members.map((m) => {
    const s = deriveLiveStatus(rngMembers);
    return {
      extension: m.extension,
      name: m.name,
      status: s.status,
      paused: s.paused,
      incall: s.incall,
      live_status: s.live_status,
    };
  });

  return {
    waiting,
    entries,
    members: liveMembers,
  };
}

export function queueMembersFactory(
  ext: string,
  dateStart?: string,
): QueueMembersResponse {
  const day = dateStart || todayStr();
  const rng = makeRng(seedFromId(ext, hashDate(day) + 2));
  // Só quem ATENDEU hoje entra no ranking (espelha o filtro answered>0 do backend).
  const members = getQueueProducers(ext, queueScale(ext).producers);

  const rows: QueueMemberRow[] = members.map((m) => {
    const answered = intBetween(rng, 5, 60);
    const avgBill = intBetween(rng, 60, 240);
    const billsecSum = answered * avgBill;
    const tmaSec = answered > 0 ? Math.round(billsecSum / answered) : 0;
    const s = deriveLiveStatus(rng);
    return {
      extension: m.extension,
      name: m.name,
      link: `/pbx/extensions/${m.extension}/summary`,
      answered,
      tma_sec: tmaSec,
      billsec_sum: billsecSum,
      live_status: s.live_status,
    };
  });

  // Ordenar por answered desc
  rows.sort((a, b) => b.answered - a.answered);

  return { date: day, members: rows };
}

export function queueHourlyFactory(
  ext: string,
  dateStart?: string,
): QueueHourlyPoint[] {
  const day = dateStart || todayStr();
  const rng = makeRng(seedFromId(ext, hashDate(day) + 3));
  const out: QueueHourlyPoint[] = [];

  for (let h = 7; h < 20; h++) {
    const answered = intBetween(rng, 0, 20);
    const abandoned = answered > 0 ? intBetween(rng, 0, Math.max(1, Math.floor(answered * 0.4))) : 0;
    const offered = answered + abandoned;
    if (offered === 0) continue;
    const hh = String(h).padStart(2, "0");
    out.push({
      hour: `${day} ${hh}:00:00`,
      offered,
      answered,
      abandoned,
    });
  }

  return out;
}

// ─── helpers de histórico ───────────────────────────────────────────────────

function buildHistoricRow(
  ext: string,
  date: Date,
  threshold: number,
): QueueHistoricRow & { period_date: string } {
  const dayStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const rng = makeRng(seedFromId(ext, hashDate(dayStr) + 10));
  const answered = intBetween(rng, 20, 120);
  const abandoned = intBetween(rng, 3, Math.max(4, Math.floor(answered * 0.3)));
  const offered = answered + abandoned;
  const abandonmentRate =
    offered > 0 ? Math.round((abandoned * 10000) / offered) / 100 : 0;
  const answeredWithin = Math.floor(answered * (0.5 + rng() * 0.4));
  const serviceLevelPct =
    offered > 0
      ? Math.min(100, Math.round((answeredWithin * 10000) / offered) / 100)
      : 0;
  return {
    period_date: dayStr,
    offered,
    answered,
    abandoned,
    abandonment_rate: abandonmentRate,
    service_level_pct: serviceLevelPct,
  };
}

export function queueHistoric7dFactory(
  ext: string,
  threshold?: number,
): QueueHistoricResponse {
  const thr = threshold ?? 20;
  const today = parseDayLocal(todayStr());
  const data: QueueHistoricRow[] = [];
  for (let i = 6; i >= 0; i--) {
    data.push(buildHistoricRow(ext, addDays(today, -i), thr));
  }
  return { data };
}

export function queueHistoricWeeksFactory(
  ext: string,
  days: number,
  threshold?: number,
): QueueHistoricResponse {
  const thr = threshold ?? 20;
  const safe = Math.min(90, Math.max(7, days));
  const totalWeeks = Math.ceil(safe / 7);
  const today = parseDayLocal(todayStr());
  const data: QueueHistoricRow[] = [];

  for (let w = totalWeeks - 1; w >= 0; w--) {
    const weekStart = addDays(today, -(w * 7 + 6));
    const weekEnd = addDays(today, -w * 7);
    let offeredSum = 0;
    let answeredSum = 0;
    let abandonedSum = 0;
    for (let d = 0; d < 7; d++) {
      const row = buildHistoricRow(ext, addDays(weekStart, d), thr);
      offeredSum += Number(row.offered);
      answeredSum += Number(row.answered);
      abandonedSum += Number(row.abandoned);
    }
    const abandonmentRate =
      offeredSum > 0
        ? Math.round((abandonedSum * 10000) / offeredSum) / 100
        : 0;
    const answeredWithin = Math.floor(answeredSum * (0.55 + 0.35));
    const serviceLevelPct =
      offeredSum > 0
        ? Math.min(100, Math.round((answeredWithin * 10000) / offeredSum) / 100)
        : 0;
    data.push({
      week_start_date: `${weekStart.getFullYear()}-${pad(weekStart.getMonth() + 1)}-${pad(weekStart.getDate())}`,
      week_end_date: `${weekEnd.getFullYear()}-${pad(weekEnd.getMonth() + 1)}-${pad(weekEnd.getDate())}`,
      offered: offeredSum,
      answered: answeredSum,
      abandoned: abandonedSum,
      abandonment_rate: abandonmentRate,
      service_level_pct: serviceLevelPct,
    });
  }

  return { data, days: safe };
}
