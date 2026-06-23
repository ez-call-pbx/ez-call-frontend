/**
 * ProcessingChart — volume processado por dia (30d), barras EMPILHADAS por tipo.
 * 5 séries: Saída, Fila atendida, Fila abandonada, Entrada, Internas
 * (internal_incoming + internal_outgoing somados). Cores canônicas.
 * @module modules/settings/processing-chart
 */

"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { CHART_COLORS } from "@/lib/chart-colors";
import { formatDateOnlyPtBR } from "@/lib/formatters";
import type { ProcessingSummaryPoint } from "@/types/processing";

const SERIES: { key: string; label: string; color: string }[] = [
  { key: "outgoing", label: "Saída", color: CHART_COLORS.outbound },
  {
    key: "answered_in_queue",
    label: "Fila atendida",
    color: CHART_COLORS.answered_strong,
  },
  {
    key: "abandoned_in_queue",
    label: "Fila abandonada",
    color: CHART_COLORS.attention,
  },
  { key: "abandoned_in_ivr", label: "URA", color: CHART_COLORS.danger },
  { key: "incoming", label: "Entrada", color: CHART_COLORS.inbound },
  { key: "internas", label: "Internas", color: CHART_COLORS.muted },
];

export function ProcessingChart({
  points,
  selectedDate,
}: {
  points: ProcessingSummaryPoint[];
  selectedDate?: string | null;
}) {
  const rows = (points ?? []).map((p) => ({
    rawDate: p.date, // YYYY-MM-DD p/ casar com a linha selecionada na tabela
    date: formatDateOnlyPtBR(p.date, false), // dd/mm (sem deslocar fuso)
    outgoing: p.outgoing,
    answered_in_queue: p.answered_in_queue,
    abandoned_in_queue: p.abandoned_in_queue,
    abandoned_in_ivr: p.abandoned_in_ivr,
    incoming: p.incoming,
    internas: (p.internal_incoming ?? 0) + (p.internal_outgoing ?? 0),
  }));

  if (rows.length === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
        Sem dados de processamento no período.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="1 4"
          stroke="hsl(var(--border))"
          vertical={false}
          opacity={0.5}
        />
        <XAxis
          dataKey="date"
          stroke="transparent"
          tick={{ fontSize: 10, style: { fill: "hsl(var(--muted-foreground))" } }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          stroke="transparent"
          tick={{ fontSize: 10, style: { fill: "hsl(var(--muted-foreground))" } }}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          width={32}
        />
        <Tooltip
          contentStyle={{
            background: "hsl(var(--popover))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            fontSize: 12,
            padding: "8px 12px",
          }}
          labelClassName="font-semibold text-foreground text-xs mb-1"
          cursor={{ fill: "hsl(var(--muted-foreground))", opacity: 0.08 }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {SERIES.map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId="a"
            fill={s.color}
          >
            {rows.map((r) => (
              <Cell
                key={r.rawDate}
                fill={s.color}
                fillOpacity={
                  selectedDate && r.rawDate !== selectedDate ? 0.2 : 1
                }
              />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
