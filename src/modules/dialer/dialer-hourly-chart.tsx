/**
 * DialerHourlyChart
 *
 * Barras agrupadas "Discagens × Atendidas por hora (hoje)". Consome o array
 * `hourly` do `GET /dialer/overview` — ESPARSO (o backend manda só as horas com
 * dado, p/ não inflar o payload polado a 5s); este componente preenche o eixo
 * 0–23 internamente (gaps = 0), mantendo o alinhamento por horário. `dialed` em
 * teal (outbound), `answered` em verde (atendidas) — paleta canônica `CHART_COLORS`.
 *
 * Card/visual espelham `components/dashboard/TemporalCallChart` (tooltip, grid,
 * eixos, legenda) — não reutilizado direto porque aquele consome `TemporalPoint`
 * (timestamp + 3 séries) e este é hour-as-string + 2 séries semânticas.
 *
 * @module modules/dialer/dialer-hourly-chart
 */

"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { CHART_COLORS } from "@/lib/chart-colors";

export interface DialerHourlyPoint {
  hour: number;
  dialed: number;
  answered: number;
}

export interface DialerHourlyChartProps {
  data: DialerHourlyPoint[];
  height?: number;
  title?: string;
}

export function DialerHourlyChart({
  data,
  height = 280,
  title = "Discagens por hora (hoje)",
}: DialerHourlyChartProps) {
  // Backend manda só as horas COM dado (esparso). Preenchemos o eixo 0–23 aqui,
  // alinhando cada bucket ao seu horário (horas ausentes = 0).
  const byHour = new Map((data ?? []).map((p) => [p.hour, p]));
  const formatted = Array.from({ length: 24 }, (_, h) => {
    const p = byHour.get(h);
    return {
      hour: h,
      dialed: p ? p.dialed : 0,
      answered: p ? p.answered : 0,
      label: `${String(h).padStart(2, "0")}h`,
    };
  });

  const hasVolume = (data ?? []).some((p) => p.dialed > 0 || p.answered > 0);

  return (
    <div className="rounded-xl bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <header className="mb-4">
        <h2 className="text-base font-semibold text-foreground tracking-tight">
          {title}
        </h2>
      </header>

      {!hasVolume ? (
        <div
          className="flex items-center justify-center text-sm text-muted-foreground"
          style={{ height }}
        >
          Nenhuma discagem hoje ainda.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart
            data={formatted}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
            barGap={2}
          >
            <CartesianGrid
              strokeDasharray="1 4"
              stroke="hsl(var(--border))"
              vertical={false}
              opacity={0.5}
            />
            <XAxis
              dataKey="label"
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--muted-foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              interval={1}
              dy={6}
            />
            <YAxis
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--muted-foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              width={36}
              allowDecimals={false}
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
            />
            <Legend
              wrapperStyle={{
                fontSize: 12,
                paddingTop: 12,
                color: "hsl(var(--muted-foreground))",
              }}
              iconType="circle"
              iconSize={8}
            />
            <Bar
              dataKey="dialed"
              name="Discagens"
              fill={CHART_COLORS.outbound}
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="answered"
              name="Atendidas"
              fill={CHART_COLORS.answered_strong}
              radius={[0, 0, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
