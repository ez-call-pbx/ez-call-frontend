/**
 * RealtimeLineChart
 *
 * Line chart Recharts com 3 séries de chamadas ativas (Originando, Em
 * Ligação, Recebendo). "Indisponível" fica fora — métrica permanece no
 * KPI card mas não polui o gráfico que foca em volume de chamadas.
 * Consome buffer rolante de amostras geradas a cada 1s (ver
 * `useRealtimeBuffer`). Sem animação para evitar jank.
 *
 * @module modules/monitoring/dashboard/realtime-line-chart
 */

"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { BufferEntry } from "../_shared/realtime-buffer";
import type { CountSample } from "./derive-counts";

interface RealtimeLineChartProps {
  buffer: BufferEntry<CountSample>[];
  height?: number;
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function RealtimeTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((acc, p) => acc + (p.value ?? 0), 0);
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="font-semibold text-foreground mb-1.5 tabular-nums">{label}</div>
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={p.dataKey ?? p.name} className="flex items-center gap-2">
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{ backgroundColor: p.color }}
            />
            <span className="text-muted-foreground flex-1">{p.name}</span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {p.value ?? 0}
            </span>
          </div>
        ))}
      </div>
      <div className="border-t border-border mt-1.5 pt-1.5 flex items-center justify-between">
        <span className="text-muted-foreground">Total</span>
        <span className="font-mono font-semibold text-foreground tabular-nums">{total}</span>
      </div>
    </div>
  );
}

export function RealtimeLineChart({ buffer, height = 240 }: RealtimeLineChartProps) {
  const data = buffer.map((b) => ({
    t: b.t,
    originando: b.sample.originando,
    recebendo: b.sample.recebendo,
    emLigacao: b.sample.emLigacao,
  }));

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground rounded-md border border-dashed border-border"
        style={{ height }}
      >
        Aguardando dados em tempo real…
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="1 4"
          stroke="hsl(var(--border))"
          vertical={false}
          opacity={0.5}
        />
        <XAxis
          dataKey="t"
          tick={{ fontSize: 11, style: { fill: "hsl(var(--muted-foreground))" } }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, style: { fill: "hsl(var(--muted-foreground))" } }}
          tickLine={false}
          axisLine={false}
          width={28}
          allowDecimals={false}
        />
        <Tooltip
          content={<RealtimeTooltip />}
          cursor={{
            stroke: "hsl(var(--muted-foreground))",
            strokeOpacity: 0.3,
            strokeDasharray: "3 3",
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" iconSize={8} />
        <Line
          type="monotone"
          dataKey="originando"
          name="Originando"
          stroke={CHART_COLORS.outbound}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="emLigacao"
          name="Em ligação"
          stroke={CHART_COLORS.answered}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="recebendo"
          name="Recebendo"
          stroke={CHART_COLORS.inbound}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
