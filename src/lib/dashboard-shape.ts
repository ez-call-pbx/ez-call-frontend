/**
 * Dashboard Shape — Tipos canônicos + funções puras
 *
 * O backend `/dashboards/*` retorna mapas Redis aninhados em 3 níveis:
 *   { [id]: { [timestamp]: { [callType]: { totals } } } }
 *
 * Este módulo define o **shape canônico** que os componentes consomem
 * (`TemporalPoint`, `RankedItem`, `DonutSlice`, etc.) e as **funções puras**
 * que traduzem o formato Redis-nested para esse shape.
 *
 * Mock e adapter real compartilham este pipeline — se o mock funciona,
 * o real só falha se o backend mentir sobre o shape.
 *
 * @module lib/dashboard-shape
 */

// ─── Call types do backend ─────────────────────────────────────────────────
//
// Backend usa estes labels nos eventos Asterisk. Mapeamos para PT-BR
// (`received`/`made`) no shape canônico.

export type BackendCallType =
  | "INCOMING"
  | "OUTGOING"
  | "INTERNALIN"
  | "INTERNALOUT"
  | "ANSWEREDINQUEUE"
  | "EXTENSIONQUEUE";

export interface CallTypeTotals {
  total_calls: number;
  total_answered_calls: number;
  total_no_answered_calls: number;
}

/** Shape Redis-nested: `{ [id]: { [timestamp]: { [callType]: totals } } }`. */
export type NestedStats = Record<
  string,
  Record<string, Partial<Record<BackendCallType, CallTypeTotals>>>
>;

// ─── Shape canônico (consumido pelos componentes) ──────────────────────────

/** Um ponto da série temporal agregada. */
export interface TemporalPoint {
  timestamp: string;
  total: number;
  received: number;
  made: number;
}

/** Item ranqueado para TopN/MetricCardWithSparkline. */
export interface RankedItem {
  id: string;
  name: string;
  total: number;
  received: number;
  made: number;
  /** Atendidas / não-atendidas — somam os mesmos tipos do `total` (∴ answered + noAnswered === total). */
  answered: number;
  noAnswered: number;
  /** Série compacta dos últimos pontos para sparkline. */
  sparkline: number[];
}

/** Fatia de donut/pizza. */
export interface DonutSlice {
  label: string;
  value: number;
  /** Percentual já calculado (opcional — componente pode recalcular). */
  percent?: number;
}

/** Valor de KPI com comparativo opcional. */
export interface KpiValue {
  value: number;
  /** Período anterior — backend ainda não envia, fica undefined. */
  previousValue?: number;
  /** Calculado por `withComparison()`. */
  delta?: { absolute: number; percent: number; direction: "up" | "down" };
}

// ─── Funções puras ─────────────────────────────────────────────────────────

/**
 * Soma chamadas dentro de um bucket `{ [callType]: totals }` e agrupa em
 * `received` (INCOMING + INTERNALIN + ANSWEREDINQUEUE) e `made`
 * (OUTGOING + INTERNALOUT).
 *
 * `ANSWEREDINQUEUE` (atendida em fila) conta como RECEBIDA do ramal/agente que
 * atendeu — ela pertence ao departamento/projeto de quem atendeu (decisão de
 * produto 2026-06-11). Nas dashs por-dimensão (PBX/CC) a chave vem crua; no home
 * já vem dobrada em INCOMING pelos métodos de volume, então aqui `ANSWEREDINQUEUE`
 * é 0 e o total não muda. No records a fila é contada via `queues_volume` (os
 * volumes dimensionais a excluem), então também não há chave aqui — sem dupla
 * contagem. (`EXTENSIONQUEUE` é o nome legado da mesma categoria, hoje não emitido.)
 */
function sumCallTypeBucket(
  bucket: Partial<Record<BackendCallType, CallTypeTotals>>,
): {
  total: number;
  received: number;
  made: number;
  answered: number;
  noAnswered: number;
} {
  // Tipos contados (mesmos do total = received + made): INCOMING +
  // INTERNALIN + ANSWEREDINQUEUE (received) e OUTGOING + INTERNALOUT (made).
  const counted: Array<CallTypeTotals | undefined> = [
    bucket.INCOMING,
    bucket.INTERNALIN,
    bucket.ANSWEREDINQUEUE,
    bucket.OUTGOING,
    bucket.INTERNALOUT,
  ];

  const received =
    (bucket.INCOMING?.total_calls ?? 0) +
    (bucket.INTERNALIN?.total_calls ?? 0) +
    (bucket.ANSWEREDINQUEUE?.total_calls ?? 0);
  const made =
    (bucket.OUTGOING?.total_calls ?? 0) + (bucket.INTERNALOUT?.total_calls ?? 0);

  // answered/noAnswered somam os MESMOS tipos → answered + noAnswered === total.
  let answered = 0;
  let noAnswered = 0;
  for (const t of counted) {
    answered += t?.total_answered_calls ?? 0;
    noAnswered += t?.total_no_answered_calls ?? 0;
  }

  return {
    total: received + made,
    received,
    made,
    answered,
    noAnswered,
  };
}

/**
 * Achata o mapa Redis 3-níveis em uma série temporal agregada por timestamp,
 * somando todos os ids. Ordena por timestamp ascendente.
 */
export function flattenTimeseries(nested: NestedStats): TemporalPoint[] {
  const byTimestamp = new Map<
    string,
    { total: number; received: number; made: number }
  >();

  for (const idMap of Object.values(nested)) {
    for (const [timestamp, callTypeMap] of Object.entries(idMap)) {
      const sums = sumCallTypeBucket(callTypeMap);
      const existing = byTimestamp.get(timestamp) ?? {
        total: 0,
        received: 0,
        made: 0,
      };
      byTimestamp.set(timestamp, {
        total: existing.total + sums.total,
        received: existing.received + sums.received,
        made: existing.made + sums.made,
      });
    }
  }

  return Array.from(byTimestamp.entries())
    .map(([timestamp, sums]) => ({ timestamp, ...sums }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

/**
 * Extrai uma série compacta (sparkline) para um id específico — sequência
 * de totais por timestamp, ordenada cronologicamente. Limitada aos últimos
 * `limit` pontos.
 */
export function extractSparkline(
  nested: NestedStats,
  id: string,
  limit = 20,
): number[] {
  const idMap = nested[id];
  if (!idMap) return [];

  const points = Object.entries(idMap)
    .map(([timestamp, callTypeMap]) => ({
      timestamp,
      total: sumCallTypeBucket(callTypeMap).total,
    }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  return points.slice(-limit).map((p) => p.total);
}

/**
 * Agrega o mapa 3-níveis por id (soma todos os timestamps). Retorna lista
 * pronta para TopN — junta nome (de um `namesMap` separado, já que
 * `NestedStats` não tem nomes) e sparkline.
 */
export function aggregateById(
  nested: NestedStats,
  namesMap: Record<string, string>,
): RankedItem[] {
  return Object.entries(nested).map(([id, tsMap]) => {
    let total = 0;
    let received = 0;
    let made = 0;
    let answered = 0;
    let noAnswered = 0;

    for (const callTypeMap of Object.values(tsMap)) {
      const sums = sumCallTypeBucket(callTypeMap);
      total += sums.total;
      received += sums.received;
      made += sums.made;
      answered += sums.answered;
      noAnswered += sums.noAnswered;
    }

    return {
      id,
      name: namesMap[id] ?? `#${id}`,
      total,
      received,
      made,
      answered,
      noAnswered,
      sparkline: extractSparkline(nested, id),
    };
  });
}

/**
 * Converte o payload `{ series: number[], labels: string[] }` (formato
 * legado dos endpoints `ramaisAtivosGraph` / `agentesAtivosGraph`) em
 * lista de DonutSlice. Calcula percentuais.
 */
export function toDonutSummary(graph: {
  series: number[];
  labels: string[];
}): DonutSlice[] {
  const total = graph.series.reduce((sum, v) => sum + v, 0);
  if (total === 0) {
    return graph.labels.map((label, i) => ({
      label,
      value: graph.series[i] ?? 0,
      percent: 0,
    }));
  }
  return graph.labels.map((label, i) => {
    const value = graph.series[i] ?? 0;
    return { label, value, percent: (value / total) * 100 };
  });
}

/**
 * Computa o delta de um KPI dado valor atual e (opcionalmente) anterior.
 * Backend ainda não envia `previousValue` — função preparada para quando
 * enviar.
 */
export function withComparison(
  value: number,
  previousValue?: number,
): KpiValue {
  if (previousValue === undefined || previousValue === 0) {
    return { value, previousValue };
  }
  const absolute = value - previousValue;
  const percent = (absolute / previousValue) * 100;
  return {
    value,
    previousValue,
    delta: {
      absolute,
      percent,
      direction: absolute >= 0 ? "up" : "down",
    },
  };
}

/** Ordena RankedItems por uma métrica e retorna os top N. */
export function topN(
  items: RankedItem[],
  n: number,
  metric: "total" | "received" | "made" = "total",
): RankedItem[] {
  return [...items].sort((a, b) => b[metric] - a[metric]).slice(0, n);
}

// ─── Shape canônico de dashboard de módulo (PBX / Call Center) ─────────────

/**
 * Shape canônico consumido pelas views de PBX/Call Center. A função
 * `adaptModuleDashboard()` produz este shape a partir do payload bruto do
 * backend (Redis-nested 3-níveis + ramaisAtivos/agentesAtivos + Graph).
 */
export interface ModuleDashboard {
  kpis: {
    totalCalls: KpiValue;
    answeredRate: KpiValue;
    abandonmentRate: KpiValue;
    avgDuration: KpiValue;
  };
  timeseries: TemporalPoint[];
  items: RankedItem[];
  donut: DonutSlice[];
  /**
   * Decomposição granular de chamadas atendidas vs não-atendidas por
   * direção. Computada iterando buckets crus — preserva
   * `total_answered_calls`/`total_no_answered_calls` que `aggregateById`
   * (que devolve RankedItem) colapsaria.
   */
  breakdown: {
    received: { atendidas: number; naoAtendidas: number; total: number };
    made: { atendidas: number; naoAtendidas: number; total: number };
    totalAtendidas: number;
    totalNaoAtendidas: number;
    total: number;
  };
}

/** Shape do payload bruto comum a PBX/Call Center. */
export interface ModuleRawShape {
  /** Mapa 3-níveis `{id: {timestamp: {callType: totals}}}`. */
  calls: NestedStats;
  /** `{id: {name, count}}` — ramais ativos por departamento ou agentes por projeto. */
  entities: Record<string, { name: string; count: number }>;
  /** Payload de donut legado `{series, labels}`. Opcional. */
  graph?: { series: number[]; labels: string[] };
  /**
   * Valores do período anterior para comparativo. Backend ainda não envia —
   * use apenas em modo mock.
   */
  previous?: {
    totalCalls?: number;
    answeredCalls?: number;
  };
}

/**
 * Adapta um payload bruto módulo (PBX ou Call Center) ao shape canônico
 * `ModuleDashboard`. Centraliza o pipeline `flattenTimeseries` +
 * `aggregateById` + `toDonutSummary` + `withComparison`.
 *
 * Os adapters de `pbxApi.getDashboardCanonical()` e
 * `callCenterApi.getDashboardCanonical()` chamam esta função passando o
 * `ModuleRawShape` derivado do payload específico de cada endpoint
 * (mapeando `calls_by_extension` ↔ `calls_by_agent`, etc.).
 *
 * @example
 * adaptModuleDashboard({
 *   calls: raw.calls_by_extension,
 *   entities: raw.ramaisAtivos,
 *   graph: raw.ramaisAtivosGraph,
 * });
 */
export function adaptModuleDashboard(raw: ModuleRawShape): ModuleDashboard {
  const namesMap = Object.fromEntries(
    Object.entries(raw.entities).map(([id, d]) => [id, d.name]),
  );

  const timeseries = flattenTimeseries(raw.calls);
  // Universo dos cards = TODAS as entidades ATIVAS (raw.entities: departamentos/
  // projetos de getActive*), mesmo SEM chamada no período. `raw.calls`
  // (call_processed) só tem quem teve tráfego; injetamos entradas vazias para o
  // resto → aggregateById zera. (ids alinham: calls e entities por
  // department_id/project_id.) Espelha o adaptHome.
  const allCalls: typeof raw.calls = { ...raw.calls };
  for (const id of Object.keys(raw.entities ?? {})) {
    if (!(id in allCalls)) allCalls[id] = {};
  }
  const items = aggregateById(allCalls, namesMap);
  const breakdown = computeBreakdown(raw.calls);

  const totalCalls = breakdown.total;
  const answeredRate =
    totalCalls > 0
      ? Math.round((breakdown.totalAtendidas / totalCalls) * 1000) / 10
      : 0;

  return {
    kpis: {
      totalCalls: withComparison(totalCalls, raw.previous?.totalCalls),
      answeredRate: withComparison(
        answeredRate,
        raw.previous?.answeredCalls !== undefined &&
          raw.previous?.totalCalls !== undefined &&
          raw.previous.totalCalls > 0
          ? Math.round(
              (raw.previous.answeredCalls / raw.previous.totalCalls) * 1000,
            ) / 10
          : undefined,
      ),
      abandonmentRate: withComparison(0),
      avgDuration: withComparison(0),
    },
    timeseries,
    items: topN(items, items.length),
    donut: toDonutSummary(raw.graph ?? { series: [], labels: [] }),
    breakdown,
  };
}

/**
 * Decompõe um `NestedStats` em `{received, made, total*}` preservando
 * `total_answered_calls`/`total_no_answered_calls` separados — informação
 * que `aggregateById`/`flattenTimeseries` perdem ao colapsar em counts.
 *
 * Mapeamento: INCOMING + INTERNALIN + ANSWEREDINQUEUE → received · OUTGOING +
 * INTERNALOUT → made. `ANSWEREDINQUEUE` (atendida em fila) conta como
 * recebida atendida do ramal/agente que atendeu — ver `sumCallTypeBucket`.
 * (No home a fila já vem dobrada em INCOMING; no records vem via `queues_volume`
 * — em ambos não há chave `ANSWEREDINQUEUE` aqui, então não há dupla contagem.)
 */
function computeBreakdown(
  nested: NestedStats,
): ModuleDashboard["breakdown"] {
  let recAtend = 0;
  let recNao = 0;
  let realAtend = 0;
  let realNao = 0;

  for (const idMap of Object.values(nested)) {
    for (const callTypeMap of Object.values(idMap)) {
      const inc = callTypeMap.INCOMING;
      const intIn = callTypeMap.INTERNALIN;
      const ansQueue = callTypeMap.ANSWEREDINQUEUE;
      const out = callTypeMap.OUTGOING;
      const intOut = callTypeMap.INTERNALOUT;

      recAtend +=
        (inc?.total_answered_calls ?? 0) +
        (intIn?.total_answered_calls ?? 0) +
        (ansQueue?.total_answered_calls ?? 0);
      recNao +=
        (inc?.total_no_answered_calls ?? 0) +
        (intIn?.total_no_answered_calls ?? 0) +
        (ansQueue?.total_no_answered_calls ?? 0);
      realAtend +=
        (out?.total_answered_calls ?? 0) + (intOut?.total_answered_calls ?? 0);
      realNao +=
        (out?.total_no_answered_calls ?? 0) +
        (intOut?.total_no_answered_calls ?? 0);
    }
  }

  const recTotal = recAtend + recNao;
  const realTotal = realAtend + realNao;

  return {
    received: { atendidas: recAtend, naoAtendidas: recNao, total: recTotal },
    made: {
      atendidas: realAtend,
      naoAtendidas: realNao,
      total: realTotal,
    },
    totalAtendidas: recAtend + realAtend,
    totalNaoAtendidas: recNao + realNao,
    total: recTotal + realTotal,
  };
}
