/**
 * Home Dashboard API — endpoints `/dashboards/home-{departments,projects}/`.
 *
 * Cada um devolve `{ volume: NestedStats, ramaisAtivos: { [id]: {name, count} } }`
 * no formato cru do backend. Adaptamos para `HomeDashboard` (shape canônico)
 * via helper compartilhado.
 *
 * Em modo apresentação, todos os endpoints abaixo são interceptados
 * pelo handler de dashboards em `@/lib/presentation/handlers/dashboards`
 * (mesmo payload Redis-nested bruto que o backend devolve).
 *
 * @module lib/api/home
 */

import { ApiService, withPresentation } from "./base";
import type { HomeDashboard, HomeKpis } from "@/types/dashboard";
import {
  flattenTimeseries,
  aggregateById,
  withComparison,
  type NestedStats,
} from "@/lib/dashboard-shape";
import { isPresentationActive } from "@/lib/presentation/gate";

interface HomeRawShape {
  volume?: NestedStats;
  ramaisAtivos?: Record<string, { name: string; count: number }>;
}

/**
 * Mocks de "período anterior" — backend não envia ainda. Usado quando
 * `?mock=1` está ativo para validar visual do delta ↑↓ no KpiCard.
 *
 * Os "anteriores" são derivados dos valores atuais com variação realista
 * de ±5–15% (não geração independente), evitando deltas absurdos como
 * 94% ou 594%.
 */
function mockPreviousKpis(current: {
  totalCalls: number;
  answerRate: number;
  activeAgents: number;
}) {
  /** Variação aleatória entre -0.15 e +0.15 (gauss-ish via 2 amostras). */
  const jitter = () => (Math.random() + Math.random() - 1) * 0.15;

  return {
    totalCalls: Math.max(1, Math.round(current.totalCalls * (1 - jitter()))),
    answerRate: Math.max(
      0,
      Math.min(100, current.answerRate * (1 - jitter() * 0.5)),
    ),
    activeAgents: Math.max(
      1,
      Math.round(current.activeAgents * (1 - jitter())),
    ),
  };
}

/**
 * Calcula KPIs consolidados (chamadas totais + taxa atendimento +
 * ramais ativos + agentes online) a partir dos dois raws de Home.
 *
 * Quando `mockPrevious === true`, gera valores de período anterior
 * derivados dos atuais (variação ±15%) para preview visual do delta.
 */
function computeKpis(
  deptRaw: HomeRawShape,
  projRaw: HomeRawShape,
  mockPrevious = false,
): HomeKpis {
  const deptSeries = flattenTimeseries(deptRaw.volume ?? {});
  const projSeries = flattenTimeseries(projRaw.volume ?? {});

  const totalCalls =
    deptSeries.reduce((s, p) => s + p.total, 0) +
    projSeries.reduce((s, p) => s + p.total, 0);
  const totalRecebidas =
    deptSeries.reduce((s, p) => s + p.received, 0) +
    projSeries.reduce((s, p) => s + p.received, 0);
  const answerRate =
    totalCalls > 0
      ? Math.round((totalRecebidas / totalCalls) * 1000) / 10
      : 0;

  const counts = deptRaw.ramaisAtivos ?? {};
  const totalExtensions = Object.values(counts).reduce(
    (s, d) => s + d.count,
    0,
  );
  const extensionCapacity = Math.max(
    totalExtensions,
    Object.keys(counts).length * 15,
  );
  const totalAgents = Object.values(projRaw.ramaisAtivos ?? {}).reduce(
    (s, d) => s + d.count,
    0,
  );

  const prev = mockPrevious
    ? mockPreviousKpis({ totalCalls, answerRate, activeAgents: totalAgents })
    : undefined;

  return {
    totalCalls: withComparison(totalCalls, prev?.totalCalls),
    answerRate: withComparison(answerRate, prev?.answerRate),
    activeExtensions: {
      ...withComparison(totalExtensions),
      capacity: extensionCapacity,
    },
    activeAgents: withComparison(totalAgents, prev?.activeAgents),
  };
}

function adaptHome(raw: HomeRawShape): HomeDashboard {
  const nested = raw.volume ?? {};
  const counts = raw.ramaisAtivos ?? {};
  const namesMap = Object.fromEntries(
    Object.entries(counts).map(([id, d]) => [id, d.name]),
  );

  // Universo exibido nos cards: TODOS os departamentos/projetos ATIVOS
  // (vêm de `ramaisAtivos`, que o backend monta a partir de
  // getActiveDepartments/getActiveProjects — inclui os de count=0), mesmo
  // SEM dados de chamada no período. `volume` (mapa Redis) só tem quem teve
  // chamada → união garante também quem teve tráfego sem cadastro ativo.
  // `aggregateById` zera os sem chamada.
  const displayIds = new Set<string>([
    ...Object.keys(counts),
    ...Object.keys(nested),
  ]);
  const displayNested: NestedStats = {};
  for (const id of displayIds) {
    displayNested[id] = nested[id] ?? {};
  }

  // `timeseries` segue saindo de `volume` puro — entradas zeradas não
  // somam nada, então incluí-las não alteraria a série.
  const timeseries = flattenTimeseries(nested);
  // `aggregateById` lida com mapa vazio (total 0, sparkline vazia), então
  // os itens sem chamada agregam corretamente como "0 chamadas".
  const items = aggregateById(displayNested, namesMap);

  return {
    totalItems: Object.keys(counts).length,
    totalSubItems: Object.values(counts).reduce((s, d) => s + d.count, 0),
    totalCalls: timeseries.reduce((s, p) => s + p.total, 0),
    timeseries,
    items,
  };
}

class HomeApiService extends ApiService {
  async getDepartments() {
    const result = await withPresentation<HomeRawShape>(
      () => this.get<HomeRawShape>("/dashboards/home-departments/"),
      "/dashboards/home-departments/",
      "get",
    );
    if (result.error || !result.data) {
      return { error: result.error, data: undefined };
    }
    return { data: adaptHome(result.data) };
  }

  async getProjects() {
    const result = await withPresentation<HomeRawShape>(
      () => this.get<HomeRawShape>("/dashboards/home-projects/"),
      "/dashboards/home-projects/",
      "get",
    );
    if (result.error || !result.data) {
      return { error: result.error, data: undefined };
    }
    return { data: adaptHome(result.data) };
  }

  /**
   * Devolve `{ id, count }[]` extra — útil quando Home quiser exibir
   * "X ramais ativos" por item no card. Reconsulta do payload bruto.
   */
  async getDepartmentsWithCounts() {
    const result = await withPresentation<HomeRawShape>(
      () => this.get<HomeRawShape>("/dashboards/home-departments/"),
      "/dashboards/home-departments/",
      "get",
    );
    if (result.error || !result.data) {
      return { error: result.error, data: undefined };
    }
    return {
      data: {
        dashboard: adaptHome(result.data),
        counts: result.data.ramaisAtivos ?? {},
      },
    };
  }

  /**
   * Overview consolidado da Home — combina ambos endpoints num único
   * `HomeOverview` com KPIs, dashboards e counts. Usado pela view Home
   * para evitar 2 hooks SWR separados.
   */
  async getOverview() {
    const [deptRes, projRes] = await Promise.all([
      withPresentation<HomeRawShape>(
        () => this.get<HomeRawShape>("/dashboards/home-departments/"),
        "/dashboards/home-departments/",
        "get",
      ),
      withPresentation<HomeRawShape>(
        () => this.get<HomeRawShape>("/dashboards/home-projects/"),
        "/dashboards/home-projects/",
        "get",
      ),
    ]);
    if (deptRes.error || projRes.error) {
      return { error: deptRes.error || projRes.error, data: undefined };
    }
    const deptRaw = deptRes.data ?? {};
    const projRaw = projRes.data ?? {};

    // computeKpis recebia `isMock` para variar comportamento. Como a fonte
    // dos dados agora é transparente, lemos a flag direto do gate.
    const isMock = isPresentationActive();
    const kpis = computeKpis(deptRaw, projRaw, isMock);

    return {
      data: {
        kpis,
        departments: adaptHome(deptRaw),
        deptCounts: deptRaw.ramaisAtivos ?? {},
        projects: adaptHome(projRaw),
        projCounts: projRaw.ramaisAtivos ?? {},
      },
    };
  }

  async getProjectsWithCounts() {
    const result = await withPresentation<HomeRawShape>(
      () => this.get<HomeRawShape>("/dashboards/home-projects/"),
      "/dashboards/home-projects/",
      "get",
    );
    if (result.error || !result.data) {
      return { error: result.error, data: undefined };
    }
    return {
      data: {
        dashboard: adaptHome(result.data),
        counts: result.data.ramaisAtivos ?? {},
      },
    };
  }
}

export const homeApi = new HomeApiService();
