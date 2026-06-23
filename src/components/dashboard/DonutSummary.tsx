/**
 * DonutSummary
 *
 * Donut chart compacto para distribuições (ex.: chamadas por tipo, ramais
 * por departamento). Consome `DonutSlice[]` (shape canônico de
 * `@/types/dashboard`).
 *
 * Visual baseado no `StandardPieChart` do ez-call-bi:
 *  - InnerRadius 60% para liberar centro (contagem total opcional)
 *  - Hover expande a fatia ativa (+6px) e desenha halo (opacity 0.3)
 *  - Fatias não-ativas escurecem para 0.3 (foco visual)
 *  - Legenda em pílulas clicáveis abaixo, sincronizadas com hover
 *  - Paleta `PIE_COLORS` (cold-steel pastel)
 *
 * @module components/dashboard/DonutSummary
 */

"use client";

import * as React from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Sector } from "recharts";
import type { PieProps } from "recharts";
import { PIE_COLORS } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";
import type { DonutSlice } from "@/types/dashboard";

export interface DonutSummaryProps {
  data: DonutSlice[];
  height?: number;
  /** Raio interno em percentual (0 = pie cheio, 60 = donut). Default 60. */
  innerRadiusPct?: number;
  /** Texto/elemento no centro do donut (ex: total). Apenas quando `innerRadiusPct > 0`. */
  centerLabel?: React.ReactNode;
  /** Esconde a legenda lateral (útil quando o consumidor renderiza sua própria). */
  hideLegend?: boolean;
  /**
   * Mapa `label → cor` para slices com semântica conhecida (ex.: Agentes por
   * estado: IDLE=verde, PAUSED=laranja). Quando ausente para um label, cai no
   * ciclo `PIE_COLORS`. Vide `docs/CHART_COLORS.md`.
   */
  colors?: Record<string, string>;
  /** Mensagem do estado vazio (todos os valores zerados). */
  emptyMessage?: string;
  className?: string;
}

/**
 * Forma ativa: cresce a fatia em 6px + desenha um halo externo a 9-11px com
 * opacity 0.3. Copiado fielmente do ez-call-bi.
 */
const renderActiveShape: PieProps["activeShape"] = (props: unknown) => {
  const {
    cx,
    cy,
    innerRadius,
    outerRadius,
    startAngle,
    endAngle,
    fill,
  } = props as {
    cx: number;
    cy: number;
    innerRadius: number;
    outerRadius: number;
    startAngle: number;
    endAngle: number;
    fill: string;
  };

  return (
    <g>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius + 6}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        opacity={1}
      />
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={outerRadius + 9}
        outerRadius={outerRadius + 11}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        opacity={0.3}
      />
    </g>
  );
};

export function DonutSummary({
  data,
  height = 280,
  innerRadiusPct = 60,
  centerLabel,
  hideLegend,
  colors,
  emptyMessage = "Sem dados para o período.",
  className,
}: DonutSummaryProps) {
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);

  const total = React.useMemo(
    () => data.reduce((sum, d) => sum + d.value, 0),
    [data],
  );

  const sliced = React.useMemo(
    () =>
      data
        .filter((d) => d.value > 0)
        .map((d, i) => ({
          ...d,
          color: colors?.[d.label] ?? PIE_COLORS[i % PIE_COLORS.length],
        })),
    [data, colors],
  );

  if (sliced.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center text-sm text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="relative">
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={sliced}
              cx="50%"
              cy="50%"
              innerRadius={`${innerRadiusPct}%`}
              outerRadius="85%"
              dataKey="value"
              nameKey="label"
              strokeWidth={0}
              activeIndex={activeIndex ?? undefined}
              activeShape={renderActiveShape}
              onMouseEnter={(_, i) => setActiveIndex(i)}
              onMouseLeave={() => setActiveIndex(null)}
              isAnimationActive={false}
            >
              {sliced.map((entry, index) => (
                <Cell
                  key={`cell-${entry.label}`}
                  fill={entry.color}
                  opacity={
                    activeIndex !== null && activeIndex !== index ? 0.3 : 1
                  }
                  style={{ transition: "opacity 0.2s ease", outline: "none" }}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: 8,
                fontSize: 12,
                boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                padding: "8px 12px",
              }}
              labelStyle={{ display: "none" }}
              formatter={(value: number, name: string) => [
                value.toLocaleString("pt-BR"),
                name,
              ]}
            />
          </PieChart>
        </ResponsiveContainer>

        {centerLabel && innerRadiusPct > 0 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {centerLabel}
          </div>
        ) : null}
      </div>

      {!hideLegend ? (
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2 px-2">
          {sliced.map((entry, index) => {
            const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : "0";
            return (
              <button
                key={`legend-${entry.label}`}
                type="button"
                className="flex items-center gap-1.5 text-xs cursor-pointer rounded px-1.5 py-0.5 transition-all hover:bg-muted/50"
                style={{
                  opacity:
                    activeIndex !== null && activeIndex !== index ? 0.3 : 1,
                  transition: "opacity 0.2s ease",
                }}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
              >
                <span
                  className="inline-block h-2 w-2 rounded-sm flex-shrink-0"
                  style={{
                    backgroundColor: entry.color,
                    boxShadow: `0 0 4px ${entry.color}60`,
                  }}
                />
                <span className="text-muted-foreground">{entry.label}</span>
                <span
                  className="font-semibold tabular-nums"
                  style={{ color: entry.color }}
                >
                  {pct}%
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
