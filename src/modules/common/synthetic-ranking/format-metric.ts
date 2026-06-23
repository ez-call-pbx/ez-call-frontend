/**
 * Ranking — formatação de valor por tipo de métrica
 *
 * Reusa `sec2time` (mesmo formatador da tabela sintética) para durações,
 * mantendo consistência de exibição com o relatório.
 *
 * @module modules/common/synthetic-ranking/format-metric
 */

import { sec2time } from "@/lib/formatters";
import type { RankingFormat } from "./ranking-metrics";

export function formatMetricValue(value: number, format: RankingFormat): string {
  switch (format) {
    case "int":
      return String(Math.round(value));
    case "duration":
      return sec2time(value);
    case "percent":
      // Backend entrega pontos percentuais com 2 casas (ROUND(...,2)); 2 casas fixas
      // mantém paridade exata com a coluna "% Produtivo" da tabela (ex.: "100.00%").
      return `${value.toFixed(2)}%`;
  }
}
