/**
 * Ranking — navegação de métricas (sidebar)
 *
 * Seletor das métricas comparáveis do Ranking. Data-driven a partir de
 * RANKING_METRICS: lista vertical em md+ (sidebar) e fileira de pills rolável
 * em telas estreitas. Item ativo destacado; bolinha na cor da barra do gráfico.
 *
 * @module modules/common/synthetic-ranking/ranking-metric-nav
 */

"use client";

import type { RankingMetric } from "./ranking-metrics";

interface RankingMetricNavProps {
  metrics: RankingMetric[];
  activeKey: string;
  onSelect: (key: string) => void;
}

export function RankingMetricNav({
  metrics,
  activeKey,
  onSelect,
}: RankingMetricNavProps) {
  return (
    <nav
      role="tablist"
      aria-orientation="vertical"
      aria-label="Métrica do ranking"
      className="flex shrink-0 gap-1 overflow-x-auto pb-1 md:sticky md:top-4 md:w-48 md:flex-col md:self-start md:overflow-x-visible md:pb-0 md:p-5"
    >
      {metrics.map((metric) => {
        const active = metric.key === activeKey;
        return (
          <button
            key={metric.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(metric.key)}
            className={[
              "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition-colors md:w-full",
              active
                ? "bg-secondary font-medium text-foreground"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
            ].join(" ")}
          >
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: metric.color }}
            />
            {metric.label}
          </button>
        );
      })}
    </nav>
  );
}
