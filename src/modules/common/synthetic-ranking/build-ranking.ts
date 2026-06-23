/**
 * Ranking — construção da lista ordenada
 *
 * Função pura: dado o conjunto de linhas sintéticas (1 por ramal, mode=total)
 * e uma métrica, devolve a lista comparativa já filtrada e ordenada pela
 * direção da métrica. Sem dependências de runtime com alias → testável via tsx.
 *
 * @module modules/common/synthetic-ranking/build-ranking
 */

import type { CcSyntheticRow, PbxSyntheticRow } from "@/types/reports";
import type { RankingMetric } from "./ranking-metrics";

export type SyntheticRankingRow = PbxSyntheticRow | CcSyntheticRow;

export interface RankingItem {
  extension: string;
  /** "1001 · João" */
  label: string;
  value: number;
}

export function buildRanking(
  rows: SyntheticRankingRow[],
  metric: RankingMetric,
  nameField: "name" | "agent_name",
): RankingItem[] {
  const source = metric.excludeZeroCalls
    ? rows.filter((r) => Number(r.call_total) > 0)
    : rows;

  const items: RankingItem[] = source.map((r) => {
    const record = r as unknown as Record<string, unknown>;
    const name = String(record[nameField] ?? "").trim();
    const ext = String(r.extension);
    const rawValue = Number(record[metric.field] ?? 0);
    return {
      extension: ext,
      label: name ? `${ext} · ${name}` : ext,
      value: Number.isNaN(rawValue) ? 0 : rawValue,
    };
  });

  items.sort((a, b) => {
    const diff = metric.direction === "lower" ? a.value - b.value : b.value - a.value;
    // Empate → ordem estável por ramal (numérica, e.g. "999" < "1001").
    return diff !== 0 ? diff : a.extension.localeCompare(b.extension, undefined, { numeric: true });
  });

  return items;
}
