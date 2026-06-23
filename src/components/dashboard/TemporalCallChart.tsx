/**
 * TemporalCallChart
 *
 * Gráfico de área temporal com 3 séries (Total / Recebidas / Originadas).
 * Com `groupByHour`, agrega os pontos recebidos (ex.: buckets de 10min) por
 * HORA antes de plotar — usado pelas dashboards (janela de 24h).
 *
 * Auto-format do timestamp Asterisk-style (`YYYYMMDDHHMMSS`).
 *
 * @module components/dashboard/TemporalCallChart
 */

"use client";

import * as React from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { TemporalPoint } from "@/types/dashboard";

export interface TemporalCallChartProps {
  data: TemporalPoint[];
  height?: number;
  hideLegend?: boolean;
  /**
   * Agrupa os pontos por HORA (soma as séries) antes de plotar. Use nas
   * dashboards, onde os dados chegam em buckets de 10min mas a leitura é por
   * hora. Default `false` (preserva o grão original — ex.: SLA/histórico por dia).
   */
  groupByHour?: boolean;
  /** Título exibido acima do gráfico. */
  title?: string;
  /** Subtítulo discreto após o título. */
  subtitle?: string;
  /**
   * Rótulos das séries (legenda e tooltip). Default: `{ total: "Total",
   * received: "Recebidas", made: "Originadas" }`. Útil para
   * contextos onde a semântica é outra (ex.: Filas → Total/Atendidas/Abandonadas).
   * O shape `TemporalPoint` permanece — só renomeia o display.
   */
  seriesLabels?: {
    total?: string;
    received?: string;
    made?: string;
  };
}

// Aceita 4 formatos de timestamp:
//  - Unix epoch em segundos  (10 dígitos, ex: "1779740400")
//  - Unix epoch em ms        (13 dígitos)
//  - Asterisk-style          ("YYYYMMDDHHMMSS" — 14 dígitos)
//  - ISO-like                ("YYYY-MM-DD HH:mm:ss" ou ISO 8601)
function parseTimestamp(ts: string): Date | null {
  if (!ts) return null;
  if (/^\d+$/.test(ts)) {
    if (ts.length === 10) return new Date(Number(ts) * 1000);
    if (ts.length === 13) return new Date(Number(ts));
    if (ts.length >= 12) {
      const d = new Date(
        Number(ts.slice(0, 4)),
        Number(ts.slice(4, 6)) - 1,
        Number(ts.slice(6, 8)),
        Number(ts.slice(8, 10)),
        Number(ts.slice(10, 12)),
        ts.length >= 14 ? Number(ts.slice(12, 14)) : 0,
      );
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  const d = new Date(ts.includes("T") ? ts : ts.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatTimestamp(ts: string, spanHours: number): string {
  const d = parseTimestamp(ts);
  if (!d) return ts;
  if (spanHours > 24) {
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function computeSpanHours(data: TemporalPoint[]): number {
  if (data.length < 2) return 0;
  const first = parseTimestamp(data[0].timestamp);
  const last = parseTimestamp(data[data.length - 1].timestamp);
  if (!first || !last) return 0;
  return (last.getTime() - first.getTime()) / 3_600_000;
}

const HOUR_MS = 3_600_000;

/**
 * Agrupa pontos (ex.: buckets de 10min) por HORA, somando as séries, e devolve
 * uma série CONTÍNUA: toda hora da 1ª com dado até `max(última hora, agora)` é
 * emitida — horas sem chamada viram zero. Assim o eixo nunca fica com um ponto
 * solto: se há dado só às 16h e agora são 19h, aparecem os marcos 16/17/18/19
 * (17–19 zerados). Sem dado nenhum → vazio (mostra o estado "Sem dados").
 */
function groupPointsByHour(data: TemporalPoint[]): TemporalPoint[] {
  const byHour = new Map<number, TemporalPoint>();
  for (const p of data) {
    const d = parseTimestamp(p.timestamp);
    if (!d) continue;
    d.setMinutes(0, 0, 0);
    const key = d.getTime();
    const acc = byHour.get(key);
    if (acc) {
      acc.total += p.total;
      acc.received += p.received;
      acc.made += p.made;
    } else {
      byHour.set(key, {
        timestamp: String(Math.floor(key / 1000)), // epoch (s) → parseTimestamp ok
        total: p.total,
        received: p.received,
        made: p.made,
      });
    }
  }
  if (byHour.size === 0) return [];

  const hours = Array.from(byHour.keys()).sort((a, b) => a - b);
  const nowHour = new Date();
  nowHour.setMinutes(0, 0, 0);
  const startMs = hours[0];
  // estende até a hora corrente (rastro até agora), nunca antes da última com dado
  const endMs = Math.max(hours[hours.length - 1], nowHour.getTime());

  const out: TemporalPoint[] = [];
  // guarda defensiva: a janela é de 24h, mas limita a ~1 semana p/ dado anômalo
  for (let t = startMs, i = 0; t <= endMs && i < 168; t += HOUR_MS, i++) {
    out.push(
      byHour.get(t) ?? {
        timestamp: String(Math.floor(t / 1000)),
        total: 0,
        received: 0,
        made: 0,
      },
    );
  }
  return out;
}

export function TemporalCallChart({
  data,
  height = 320,
  hideLegend,
  groupByHour,
  title,
  subtitle,
  seriesLabels,
}: TemporalCallChartProps) {
  const labels = {
    total: seriesLabels?.total ?? "Total",
    received: seriesLabels?.received ?? "Recebidas",
    made: seriesLabels?.made ?? "Originadas",
  };
  const points = React.useMemo(
    () => (groupByHour ? groupPointsByHour(data) : data),
    [data, groupByHour],
  );
  const spanHours = React.useMemo(() => computeSpanHours(points), [points]);

  const formattedData = React.useMemo(
    () =>
      points.map((p) => ({
        ...p,
        label: formatTimestamp(p.timestamp, spanHours),
      })),
    [points, spanHours],
  );

  const showHeader = Boolean(title);

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      {showHeader ? (
        <header className="flex items-baseline gap-2 mb-4">
          <h2 className="text-base font-semibold text-foreground tracking-tight">
            {title}
          </h2>
          {subtitle ? (
            <span className="text-xs text-muted-foreground">· {subtitle}</span>
          ) : null}
        </header>
      ) : null}

      {formattedData.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-muted-foreground"
          style={{ height }}
        >
          Sem dados para o período.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart
            data={formattedData}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="grad-total" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.total}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.total}
                  stopOpacity={0}
                />
              </linearGradient>
              <linearGradient id="grad-received" x1="0" y1="0" x2="0" y2="1">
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
              <linearGradient id="grad-made" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.outbound}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.outbound}
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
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
              cursor={{
                stroke: "hsl(var(--muted-foreground))",
                strokeOpacity: 0.4,
                strokeWidth: 1,
                strokeDasharray: "4 2",
              }}
            />
            {!hideLegend ? (
              <Legend
                wrapperStyle={{
                  fontSize: 12,
                  paddingTop: 12,
                  color: "hsl(var(--muted-foreground))",
                }}
                iconType="circle"
                iconSize={8}
              />
            ) : null}
            <Area
              type="monotone"
              dataKey="total"
              name={labels.total}
              stroke={CHART_COLORS.total}
              strokeWidth={1.5}
              fill="url(#grad-total)"
            />
            <Area
              type="monotone"
              dataKey="received"
              name={labels.received}
              stroke={CHART_COLORS.inbound}
              strokeWidth={1.5}
              fill="url(#grad-received)"
            />
            <Area
              type="monotone"
              dataKey="made"
              name={labels.made}
              stroke={CHART_COLORS.outbound}
              strokeWidth={1.5}
              fill="url(#grad-made)"
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
