/**
 * Ranking — catálogo de métricas
 *
 * Fonte de verdade das métricas comparáveis por ramal/agente no modal de
 * ranking do Sintético. PBX expõe 3 (volume, tempo falado, TMA); CC expõe os
 * mesmos 3 + produtividade + TMO (campos de jornada que só existem no CC).
 *
 * @module modules/common/synthetic-ranking/ranking-metrics
 */

import { CHART_COLORS } from "@/lib/chart-colors";
import type { CcSyntheticRow } from "@/types/reports";

export type ReportType = "pbx" | "cc";

/**
 * Ordem do ranking (comparação neutra, sem conotação de bom/ruim):
 * "higher" = maior valor no topo, "lower" = menor valor no topo.
 * Hoje todas as métricas usam "higher" (TMA/TMO NÃO são "menor é melhor").
 */
export type RankingDirection = "higher" | "lower";

/** Como formatar o valor exibido na barra. */
export type RankingFormat = "int" | "duration" | "percent";

export interface RankingMetric {
  /** Chave estável (key de lista React, dataKey lógico). */
  key: string;
  /** Rótulo PT-BR exibido no cabeçalho do gráfico. */
  label: string;
  /** Campo lido da linha sintética (superset = CcSyntheticRow). */
  field: keyof CcSyntheticRow;
  format: RankingFormat;
  direction: RankingDirection;
  /** Médias (TMA/TMO) excluem ramais sem chamada (evita ruído/÷0). */
  excludeZeroCalls: boolean;
  /** Token da paleta canônica (CHART_COLORS) para a barra. Ver docs/CHART_COLORS.md. */
  color: string;
}

// Uma cor DISTINTA por métrica (uso categórico, não semântico): a barra do
// gráfico e a bolinha do sidebar leem o MESMO metric.color, então cada tipo
// fica visualmente único e casa com seu próprio gráfico. Tokens da paleta
// canônica (docs/CHART_COLORS.md), escolhidos para máxima separação de matiz.
const PBX_METRICS: RankingMetric[] = [
  { key: "calls", label: "Chamadas", field: "call_total", format: "int", direction: "higher", excludeZeroCalls: false, color: CHART_COLORS.total },
  { key: "talk", label: "Tempo falado", field: "billsec", format: "duration", direction: "higher", excludeZeroCalls: false, color: CHART_COLORS.answered },
  { key: "tma", label: "TMA", field: "tma", format: "duration", direction: "higher", excludeZeroCalls: true, color: CHART_COLORS.outbound },
];

const CC_METRICS: RankingMetric[] = [
  ...PBX_METRICS,
  { key: "productivity", label: "Produtividade", field: "logged_occupation_productive", format: "percent", direction: "higher", excludeZeroCalls: false, color: CHART_COLORS.inbound },
  { key: "tmo", label: "TMO", field: "tmo", format: "duration", direction: "higher", excludeZeroCalls: true, color: CHART_COLORS.transfer },
];

export const RANKING_METRICS: Record<ReportType, RankingMetric[]> = {
  pbx: PBX_METRICS,
  cc: CC_METRICS,
};

/** Campo do nome do agente/ramal por tipo de relatório. */
export const NAME_FIELD: Record<ReportType, "name" | "agent_name"> = {
  pbx: "name",
  cc: "agent_name",
};
