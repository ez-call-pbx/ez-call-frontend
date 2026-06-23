/**
 * Dashboard — Tipos de domínio (shape canônico)
 *
 * Re-exporta os tipos canônicos definidos em `@/lib/dashboard-shape` para
 * que componentes e views importem de `@/types` (não do `lib/`). O `lib/`
 * é a implementação; o `types/` é o contrato.
 *
 * @module types/dashboard
 */

export type {
  TemporalPoint,
  RankedItem,
  DonutSlice,
  KpiValue,
  ModuleDashboard,
  ModuleRawShape,
} from "@/lib/dashboard-shape";

/** Shape canônico de uma dashboard de "Home" (departamentos OU projetos). */
export interface HomeDashboard {
  /** Total de itens (departamentos/projetos) ativos. */
  totalItems: number;
  /** Total de ramais/agentes somados. */
  totalSubItems: number;
  /** Total de chamadas no período. */
  totalCalls: number;
  /** Série temporal agregada para o gráfico topo. */
  timeseries: import("@/lib/dashboard-shape").TemporalPoint[];
  /** Itens com sparkline individual para grid + modal "Ver todos". */
  items: import("@/lib/dashboard-shape").RankedItem[];
}

/** KPIs consolidados exibidos no header da Home. */
export interface HomeKpis {
  totalCalls: import("@/lib/dashboard-shape").KpiValue;
  answerRate: import("@/lib/dashboard-shape").KpiValue;
  activeExtensions: import("@/lib/dashboard-shape").KpiValue & {
    capacity: number;
  };
  activeAgents: import("@/lib/dashboard-shape").KpiValue;
}

/** `ModuleDashboard` reexportado acima — definido em `@/lib/dashboard-shape`. */
