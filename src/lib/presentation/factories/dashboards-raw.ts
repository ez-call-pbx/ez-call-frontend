/**
 * Mocks de dashboards — formato **bruto do backend** (Redis-nested 3-níveis)
 *
 * Cada factory devolve o payload exatamente como `DashboardController` retorna.
 * Os adapters consumem este payload via `dashboard-shape.ts` (mesmo pipeline
 * que o adapter usa para dados reais).
 *
 * Ativação: `?mock=1` na URL (ver `use-dashboard-mock.ts`).
 *
 * @module lib/presentation/factories/dashboards-raw
 */

import type {
  NestedStats,
  BackendCallType,
  CallTypeTotals,
} from "@/lib/dashboard-shape";

// ─── Helpers internos ──────────────────────────────────────────────────────

/** Gera N timestamps espaçados em `intervalSeconds` terminando agora. */
function generateTimestamps(count: number, intervalSeconds = 1800): string[] {
  const now = Date.now();
  const stamps: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(now - i * intervalSeconds * 1000);
     
    stamps.push(date.toISOString().replace(/[\-\:T]/g, "").slice(0, 14));
  }
  return stamps;
}

/** Variação suave em torno de uma base — útil para sparklines críveis. */
function smoothRandom(base: number, jitter: number): number {
  return Math.max(0, Math.round(base + (Math.random() - 0.5) * jitter * 2));
}

/** Gera um bucket `{ [callType]: totals }` com totais aleatórios coerentes. */
function makeCallTypeBucket(
  types: BackendCallType[],
  baseTotal: number,
): Partial<Record<BackendCallType, CallTypeTotals>> {
  const bucket: Partial<Record<BackendCallType, CallTypeTotals>> = {};
  for (const t of types) {
    const total = smoothRandom(baseTotal, baseTotal * 0.5);
    const answered = Math.round(total * (0.7 + Math.random() * 0.2));
    bucket[t] = {
      total_calls: total,
      total_answered_calls: answered,
      total_no_answered_calls: total - answered,
    };
  }
  return bucket;
}

/** Gera mapa Redis-nested para uma lista de ids. */
function makeNestedStats(
  ids: string[],
  callTypes: BackendCallType[],
  options: {
    timestampCount?: number;
    intervalSeconds?: number;
    baseTotalPerBucket?: number;
  } = {},
): NestedStats {
  const {
    timestampCount = 12,
    intervalSeconds = 1800,
    baseTotalPerBucket = 8,
  } = options;
  const timestamps = generateTimestamps(timestampCount, intervalSeconds);
  const nested: NestedStats = {};

  for (const id of ids) {
    nested[id] = {};
    for (const ts of timestamps) {
      nested[id][ts] = makeCallTypeBucket(callTypes, baseTotalPerBucket);
    }
  }
  return nested;
}

// ─── Catálogos de nomes (vindos de _canonical para consistência cross-view) ─

import {
  CANONICAL_DEPARTMENTS,
  CANONICAL_PROJECTS,
} from "./_canonical";

const DEPARTMENT_NAMES: Record<string, string> = Object.fromEntries(
  CANONICAL_DEPARTMENTS.map((d) => [d.id, d.name]),
);

const PROJECT_NAMES: Record<string, string> = Object.fromEntries(
  CANONICAL_PROJECTS.map((p) => [p.id, p.name]),
);

// Filas usam extensões 5001-5010 com o nome do projeto correspondente —
// reflete a relação 1:1 que `queues.ts` (factory) e `call-records-list.ts`
// também adotaram.
const QUEUE_NAMES: Record<string, string> = Object.fromEntries(
  CANONICAL_PROJECTS.slice(0, 10).map((p, i) => [String(5001 + i), p.name]),
);

// ─── Factories públicas ────────────────────────────────────────────────────

/**
 * `/dashboards/home-departments/` — mock principal pra prova de conceito.
 * Devolve formato cru do backend (volume nested + ramaisAtivos counts).
 */
export function mockHomeDepartmentsRaw() {
  const ids = Object.keys(DEPARTMENT_NAMES);
  const volume = makeNestedStats(
    ids,
    ["INCOMING", "OUTGOING", "INTERNALIN", "INTERNALOUT"],
    { timestampCount: 24, intervalSeconds: 1800, baseTotalPerBucket: 6 },
  );

  const ramaisAtivos: Record<string, { name: string; count: number }> = {};
  for (const id of ids) {
    ramaisAtivos[id] = {
      name: DEPARTMENT_NAMES[id],
      count: 2 + Math.floor(Math.random() * 12),
    };
  }

  return { volume, ramaisAtivos };
}

/** Mapa id→nome para alimentar `aggregateById`. */
export function mockHomeDepartmentsNames(): Record<string, string> {
  return DEPARTMENT_NAMES;
}

/** `/dashboards/home-projects/` — espelha home-departments com projetos. */
export function mockHomeProjectsRaw() {
  const ids = Object.keys(PROJECT_NAMES);
  const volume = makeNestedStats(ids, ["INCOMING", "OUTGOING"], {
    timestampCount: 24,
    intervalSeconds: 1800,
    baseTotalPerBucket: 12,
  });

  const ramaisAtivos: Record<string, { name: string; count: number }> = {};
  for (const id of ids) {
    ramaisAtivos[id] = {
      name: PROJECT_NAMES[id],
      count: 5 + Math.floor(Math.random() * 20),
    };
  }

  return { volume, ramaisAtivos };
}

export function mockHomeProjectsNames(): Record<string, string> {
  return PROJECT_NAMES;
}

/** `/dashboards/pbx/` — formato cru com `calls_by_extension` + `ramaisAtivos*`. */
export function mockPbxDashboardRaw() {
  const ids = Object.keys(DEPARTMENT_NAMES);
  const calls_by_extension = makeNestedStats(
    ids,
    ["INCOMING", "OUTGOING", "INTERNALIN", "INTERNALOUT", "EXTENSIONQUEUE"],
    { timestampCount: 24, intervalSeconds: 1800, baseTotalPerBucket: 10 },
  );

  const ramaisAtivos: Record<string, { name: string; count: number }> = {};
  for (const id of ids) {
    ramaisAtivos[id] = {
      name: DEPARTMENT_NAMES[id],
      count: 2 + Math.floor(Math.random() * 12),
    };
  }

  const labels = Object.values(DEPARTMENT_NAMES);
  const rawSeries = labels.map(() => 5 + Math.floor(Math.random() * 25));
  const sumSeries = rawSeries.reduce((a, b) => a + b, 0);
  const series = rawSeries.map((v) =>
    Math.round((v / sumSeries) * 100 * 100) / 100,
  );

  return {
    calls_by_extension,
    ramaisAtivos,
    ramaisAtivosGraph: { series, labels },
  };
}

/** `/dashboards/callcenter/` — espelha pbx mas com agentes/projetos. */
export function mockCallCenterDashboardRaw() {
  const ids = Object.keys(PROJECT_NAMES);
  const calls_by_agent = makeNestedStats(ids, ["INCOMING", "OUTGOING"], {
    timestampCount: 24,
    intervalSeconds: 1800,
    baseTotalPerBucket: 15,
  });

  const agentesAtivos: Record<string, { name: string; count: number }> = {};
  for (const id of ids) {
    agentesAtivos[id] = {
      name: PROJECT_NAMES[id],
      count: 8 + Math.floor(Math.random() * 25),
    };
  }

  const labels = Object.values(PROJECT_NAMES);
  const rawSeries = labels.map(() => 5 + Math.floor(Math.random() * 30));
  const sumSeries = rawSeries.reduce((a, b) => a + b, 0);
  const series = rawSeries.map((v) =>
    Math.round((v / sumSeries) * 100 * 100) / 100,
  );

  return {
    calls_by_agent,
    agentesAtivos,
    agentesAtivosGraph: { series, labels },
  };
}

/**
 * `/dashboards/queue/` — devolve 3 maps **timestamp-first**:
 *  - `call_distribution: {ts: {queueId: {answered, abandoned, total}}}`
 *  - `average_queue_time: {ts: {queueId: {avg_billsec_time, avg_hold_time, avg_total_time, total_calls}}}`
 *  - `abandonment_rate: {ts: {queueId: {abandonment_rate, total_abandoned}}}`
 *
 * Adapter precisa pivotar para obter agregação por fila.
 */
export function mockQueuesRaw() {
  const queueIds = Object.keys(QUEUE_NAMES);
  const timestamps = generateTimestamps(24, 1800);

  const call_distribution: Record<
    string,
    Record<string, { answered: number; abandoned: number; total: number }>
  > = {};
  const average_queue_time: Record<
    string,
    Record<
      string,
      {
        avg_billsec_time: number;
        avg_hold_time: number;
        avg_total_time: number;
        total_calls: number;
      }
    >
  > = {};
  const abandonment_rate: Record<
    string,
    Record<
      string,
      { abandonment_rate: number; total_abandoned: number }
    >
  > = {};

  for (const ts of timestamps) {
    call_distribution[ts] = {};
    average_queue_time[ts] = {};
    abandonment_rate[ts] = {};

    for (const qid of queueIds) {
      const total = smoothRandom(15, 8);
      const answered = Math.round(total * (0.78 + Math.random() * 0.15));
      const abandoned = Math.max(0, total - answered);

      call_distribution[ts][qid] = { answered, abandoned, total };

      // TME (hold) entre 15s e 90s; TMA (billsec) entre 120s e 300s
      const avgHold = 15 + Math.floor(Math.random() * 75);
      const avgBillsec = 120 + Math.floor(Math.random() * 180);
      average_queue_time[ts][qid] = {
        avg_hold_time: avgHold,
        avg_billsec_time: avgBillsec,
        avg_total_time: avgHold + avgBillsec,
        total_calls: total,
      };

      abandonment_rate[ts][qid] = {
        abandonment_rate:
          total > 0 ? Math.round((abandoned / total) * 1000) / 10 : 0,
        total_abandoned: abandoned,
      };
    }
  }

  // SLA por fila (mapa não-bucketizado, 1 número por fila) — 70%–98% plausível.
  const sla_by_queue: Record<string, number> = {};
  for (const qid of queueIds) {
    sla_by_queue[qid] = Math.round((70 + Math.random() * 28) * 10) / 10;
  }

  return { call_distribution, average_queue_time, abandonment_rate, sla_by_queue };
}

/**
 * `/dashboards/record/` — devolve 4 maps Redis-nested:
 * `projects_volume`, `departments_volume`, `queues_volume`, `ivr_volume`.
 * Cada um tem shape `{id: {timestamp: {INCOMING|OUTGOING: {totals}}}}`
 * (INTERNAL* já colapsado no backend real). `ivr_volume` (abandono na URA,
 * system-wide) usa o id sintético `'ivr'` com answered=0 — conta como recebida
 * + não-atendida na visão dimension-agnostic de Registros.
 */
export function mockCallRecordsRaw() {
  const projects_volume = makeNestedStats(
    Object.keys(PROJECT_NAMES),
    ["INCOMING", "OUTGOING"],
    { timestampCount: 24, intervalSeconds: 1800, baseTotalPerBucket: 12 },
  );

  const departments_volume = makeNestedStats(
    Object.keys(DEPARTMENT_NAMES),
    ["INCOMING", "OUTGOING"],
    { timestampCount: 24, intervalSeconds: 1800, baseTotalPerBucket: 6 },
  );

  const queues_volume = makeNestedStats(
    Object.keys(QUEUE_NAMES),
    ["INCOMING"], // fila é inbound only no backend
    { timestampCount: 24, intervalSeconds: 1800, baseTotalPerBucket: 8 },
  );

  // URA: id sintético único 'ivr', só INCOMING (answered=0 no backend real —
  // makeNestedStats gera answered>0, mas para o mock o número total já basta
  // para o KPID "Abandonadas na URA" e para o fold em received/não-atendidas).
  const ivr_volume = makeNestedStats(
    ["ivr"],
    ["INCOMING"],
    { timestampCount: 24, intervalSeconds: 1800, baseTotalPerBucket: 2 },
  );

  return { projects_volume, departments_volume, queues_volume, ivr_volume };
}

export {
  DEPARTMENT_NAMES as mockDepartmentNames,
  PROJECT_NAMES as mockProjectNames,
  QUEUE_NAMES as mockQueueNames,
};
