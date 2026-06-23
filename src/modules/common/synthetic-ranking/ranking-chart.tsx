/**
 * Ranking — gráfico de comparação de uma métrica
 *
 * Barra horizontal comparando agentes/ramais numa métrica. Mostra top-5 por
 * padrão; "ver mais" expande para todos (área rolável). Ordenação já vem
 * pronta de `buildRanking` (ciente da direção da métrica).
 *
 * @module modules/common/synthetic-ranking/ranking-chart
 */

"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Button, Card } from "@/components";
import type { RankingMetric } from "./ranking-metrics";
import type { RankingItem } from "./build-ranking";
import { formatMetricValue } from "./format-metric";

const DEFAULT_TOP_N = 5;
const ROW_HEIGHT = 34;
/** Largura reservada ao rótulo do eixo (ramal · nome). */
const LABEL_WIDTH = 168;
/** SVG <text> não trunca sozinho; cortamos com reticências (nome completo no <title>). */
const LABEL_MAX = 24;
const truncateLabel = (value: string) =>
  value.length > LABEL_MAX ? `${value.slice(0, LABEL_MAX - 1)}…` : value;

/**
 * Sobe na árvore do DOM a partir de `from` até o primeiro ancestral rolável
 * (no caso do Ranking, o backdrop do Dialog) e rola-o para o topo. Usado ao
 * recolher ("Ver menos"): com a lista longa, a página fica rolada e o modal
 * encolhido sairia da viewport.
 */
function scrollEnclosingScrollerToTop(from: HTMLElement | null) {
  let el: HTMLElement | null = from?.parentElement ?? null;
  while (el) {
    const overflowY = getComputedStyle(el).overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      el.scrollHeight > el.clientHeight
    ) {
      el.scrollTo({ top: 0 });
      return;
    }
    el = el.parentElement;
  }
}

/**
 * Tick custom do eixo Y: renderiza UMA linha SVG (o <Text> padrão do recharts
 * quebra em várias linhas quando não cabe na largura) + trunca com "…" e expõe
 * o nome completo no <title> (tooltip nativo ao passar o mouse no rótulo).
 */
function RankingAxisTick(props: {
  x?: number;
  y?: number;
  payload?: { value?: string };
}) {
  const { x = 0, y = 0, payload } = props;
  const full = String(payload?.value ?? "");
  return (
    <text
      x={x}
      y={y}
      dy={4}
      textAnchor="end"
      fontSize={11}
      fill="hsl(var(--foreground))"
    >
      {truncateLabel(full)}
      <title>{full}</title>
    </text>
  );
}

interface RankingChartProps {
  metric: RankingMetric;
  items: RankingItem[];
  /** Quantas barras mostrar antes do "Ver todos". Default 5. */
  topN?: number;
}

export function RankingChart({ metric, items, topN = DEFAULT_TOP_N }: RankingChartProps) {
  const [expanded, setExpanded] = useState(false);

  const visible = useMemo(
    () => (expanded ? items : items.slice(0, topN)),
    [expanded, items, topN],
  );

  const chartHeight = Math.max(visible.length, 1) * ROW_HEIGHT + 24;
  const fmt = (v: number) => formatMetricValue(v, metric.format);

  return (
    <Card>
      <header className="mb-4 flex items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-foreground tracking-tight">
          {metric.label}
        </h3>
        <span className="text-xs text-muted-foreground">
          {items.length} {items.length === 1 ? "ramal" : "ramais"}
        </span>
      </header>

      {items.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-muted-foreground"
          style={{ height: topN * ROW_HEIGHT }}
        >
          Sem dados para esta métrica.
        </div>
      ) : (
        <div>
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart
              layout="vertical"
              data={visible}
              margin={{ top: 4, right: 56, left: 8, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="1 4"
                stroke="hsl(var(--border))"
                horizontal={false}
                opacity={0.5}
              />
              <XAxis
                type="number"
                hide
                domain={[0, "dataMax"]}
              />
              <YAxis
                type="category"
                dataKey="label"
                stroke="transparent"
                tick={<RankingAxisTick />}
                tickLine={false}
                axisLine={false}
                width={LABEL_WIDTH}
              />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                  fontSize: 12,
                  boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                  padding: "8px 12px",
                }}
                labelClassName="font-semibold text-foreground text-xs mb-1"
                itemStyle={{ padding: "2px 0" }}
                cursor={{ fill: "hsl(var(--muted-foreground))", opacity: 0.08 }}
                formatter={(value: number) => [fmt(value), metric.label]}
              />
              <Bar
                dataKey="value"
                name={metric.label}
                fill={metric.color}
                radius={[0, 4, 4, 0]}
                label={{
                  position: "right",
                  fontSize: 11,
                  fill: "hsl(var(--muted-foreground))",
                  formatter: (value: number) => fmt(value),
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {items.length > topN && (
        <div className="mt-3 text-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              // Ao recolher, rola o modal de volta ao topo (senão o modal
              // encolhido fica fora da viewport com a página rolada).
              if (expanded) scrollEnclosingScrollerToTop(e.currentTarget);
              setExpanded((v) => !v);
            }}
          >
            {expanded ? "Ver menos" : `Ver todos (${items.length})`}
          </Button>
        </div>
      )}
    </Card>
  );
}
