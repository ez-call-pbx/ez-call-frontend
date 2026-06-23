/**
 * SlaEvolutionCharts
 *
 * Dois gráficos canônicos da página de evolução de SLA:
 *  - `SlaRatesChart` — SLA% + % Abandono (linhas, eixo % 0-100)
 *  - `SlaVolumeChart` — Atendidas + Abandonadas (barras empilhadas)
 *
 * Usa as constantes visuais espelhadas de `dashboard/TemporalCallChart` /
 * `views/CallCenterOperadoresResumo` (paleta sóbria, tooltip discreto).
 *
 * @module modules/queues/sla-evolution/sla-evolution-charts
 */

"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { useMemo } from "react";
import { Card } from "@/components";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { SlaTimeseriesPoint } from "@/types/queues";

/**
 * Coerção defensiva: PDO devolve SUM/ROUND como string em algumas configs.
 * O `$casts` no model PHP cobre, mas blinda contra regressões / outros endpoints.
 */
function coerceNumericFields(data: SlaTimeseriesPoint[]): SlaTimeseriesPoint[] {
  return data.map((p) => ({
    ...p,
    total_calls: Number(p.total_calls),
    total_answered: Number(p.total_answered),
    total_abandoned: Number(p.total_abandoned),
    sla: Number(p.sla),
    per_abandon: Number(p.per_abandon),
    per_abandon_upto_20: Number(p.per_abandon_upto_20),
    per_abandon_upto_30: Number(p.per_abandon_upto_30),
  }));
}

// ─── Padronização visual recharts (espelha dashboard/TemporalCallChart) ─────

const CHART_TOOLTIP_PROPS = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
    padding: "8px 12px",
  } as const,
  labelClassName: "font-semibold text-foreground text-xs mb-1",
  itemStyle: { padding: "2px 0" },
  cursor: {
    stroke: "hsl(var(--muted-foreground))",
    strokeOpacity: 0.4,
    strokeWidth: 1,
    strokeDasharray: "4 2",
  } as const,
};

const CHART_AXIS_TICK = {
  fontSize: 11,
  style: { fill: "hsl(var(--muted-foreground))" },
};

const CHART_LEGEND_STYLE = {
  fontSize: 12,
  paddingTop: 12,
  color: "hsl(var(--muted-foreground))",
} as const;

const CHART_GRID = {
  strokeDasharray: "1 4",
  stroke: "hsl(var(--border))",
  vertical: false,
  opacity: 0.5,
} as const;

// ─── Formatters ─────────────────────────────────────────────────────────────

/** `2026-05-12` → `12/05`. Compacto para o eixo X. */
function formatBucketLabel(bucket: string): string {
  const parts = bucket.split("-");
  if (parts.length !== 3) return bucket;
  return `${parts[2]}/${parts[1]}`;
}

function fmtPct(v: number): string {
  return `${v.toFixed(1)}%`;
}

function fmtInt(v: number): string {
  return new Intl.NumberFormat("pt-BR").format(v);
}

// ─── SlaRatesChart ──────────────────────────────────────────────────────────

interface ChartProps {
  data: SlaTimeseriesPoint[];
  height?: number;
}

export function SlaRatesChart({ data, height = 320 }: ChartProps) {
  const safeData = useMemo(() => coerceNumericFields(data), [data]);
  return (
    <Card
      title="SLA e Abandono no tempo"
      description="Percentuais por período. SLA = atendidas até 20s / (total − abandonos < 10s)."
      unborder
      className="bg-card border border-border"
    >
      <div style={{ width: "100%", height }}>
        <ResponsiveContainer>
          <AreaChart
            data={safeData}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
            {/* Gradientes verticais — mesmo padrão do TemporalCallChart
                (dashboard de Volume de chamadas). `stopOpacity` 0.25 → 0
                deixa a área presente mas não-ocluir as séries vizinhas. */}
            <defs>
              <linearGradient id="grad-sla" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.inbound}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.inbound}
                  stopOpacity={0}
                />
              </linearGradient>
              <linearGradient id="grad-per-abandon" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.attention}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.attention}
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid {...CHART_GRID} />
            <XAxis
              dataKey="bucket"
              tick={CHART_AXIS_TICK}
              tickFormatter={formatBucketLabel}
              axisLine={false}
              tickLine={false}
              dy={6}
            />
            <YAxis
              tick={CHART_AXIS_TICK}
              axisLine={false}
              tickLine={false}
              width={36}
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip
              {...CHART_TOOLTIP_PROPS}
              formatter={(value: number) => fmtPct(value)}
              labelFormatter={(label: string) => formatBucketLabel(label)}
            />
            <Legend
              wrapperStyle={CHART_LEGEND_STYLE}
              iconType="circle"
              iconSize={8}
            />
            {/* SLA% em `inbound` (azul) — métrica positiva, tom frio neutro.
                % Abandono em `attention` (laranja pastel) — sinaliza algo que
                pede cuidado sem quebrar o tom cold-steel da paleta. */}
            <Area
              type="monotone"
              dataKey="sla"
              name="SLA"
              stroke={CHART_COLORS.inbound}
              strokeWidth={1.5}
              fill="url(#grad-sla)"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
            <Area
              type="monotone"
              dataKey="per_abandon"
              name="% Abandono"
              stroke={CHART_COLORS.attention}
              strokeWidth={1.5}
              fill="url(#grad-per-abandon)"
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

// ─── SlaVolumeChart ─────────────────────────────────────────────────────────

export function SlaVolumeChart({ data, height = 320 }: ChartProps) {
  const safeData = useMemo(() => coerceNumericFields(data), [data]);
  return (
    <Card
      title="Volume de chamadas"
      description="Atendidas e abandonadas por período. Altura total da barra = volume total."
      unborder
      className="bg-card border border-border"
    >
      <div style={{ width: "100%", height }}>
        <ResponsiveContainer>
          <BarChart
            data={safeData}
            margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
          >
            <CartesianGrid {...CHART_GRID} />
            <XAxis
              dataKey="bucket"
              tick={CHART_AXIS_TICK}
              tickFormatter={formatBucketLabel}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={CHART_AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={fmtInt}
            />
            <Tooltip
              {...CHART_TOOLTIP_PROPS}
              formatter={(value: number) => fmtInt(value)}
              labelFormatter={(label: string) => formatBucketLabel(label)}
            />
            <Legend
              wrapperStyle={CHART_LEGEND_STYLE}
              iconType="circle"
              iconSize={8}
            />
            {/* Atendidas em verde saturado (`answered_strong`) +
                Abandonadas em laranja (`attention`) — par coerente com a
                linha de % Abandono no chart de cima. */}
            <Bar
              dataKey="total_answered"
              name="Atendidas"
              stackId="calls"
              fill={CHART_COLORS.answered_strong}
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="total_abandoned"
              name="Abandonadas"
              stackId="calls"
              fill={CHART_COLORS.attention}
              radius={[0, 0, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
