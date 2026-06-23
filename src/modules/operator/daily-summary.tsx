/**
 * DailySummary
 *
 * "Resumo do dia" — card único com seletor de direção (Tudo / Recebidas /
 * Originadas), cada botão exibindo sua contagem. Abre sempre em "Tudo".
 * Abaixo: linha de 4 KPIs (Total / Atendidas / Não atendidas / TMA) +
 * BarChart de 24h empilhando Atendidas (base) × Não atendidas (topo).
 *
 * Cor codifica desfecho (não direção), pois "Tudo" soma as direções.
 * Séries e stats vêm prontos de `useLastCalls` (`summary` + `stats`).
 *
 * @module modules/operator/daily-summary
 */

"use client";

import { useState } from "react";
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
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Clock,
  PhoneIncoming,
  PhoneOutgoing,
  Layers,
} from "lucide-react";
import { useLastCalls } from "@/hooks/use-operator";
import { sec2time } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/chart-colors";
import Loading from "@/components/Loading";
import { EmptyState } from "@/modules/common";
import type {
  OperatorCallStats,
  OperatorCallTimeSeriesPoint,
} from "@/types/operator";

type Direction = "all" | "inbound" | "outbound";

interface DirectionConfig {
  key: Direction;
  label: string;
  icon: typeof Phone;
  /** classe de cor do ícone quando o botão está ativo */
  accentClass: string;
}

const DIRECTIONS: DirectionConfig[] = [
  {
    key: "all",
    label: "Tudo",
    icon: Layers,
    accentClass: "text-foreground",
  },
  {
    key: "inbound",
    label: "Recebidas",
    icon: PhoneIncoming,
    accentClass: "text-blue-600 dark:text-blue-400",
  },
  {
    key: "outbound",
    label: "Originadas",
    icon: PhoneOutgoing,
    accentClass: "text-amber-600 dark:text-amber-400",
  },
];

interface KpiBlockProps {
  icon: typeof Phone;
  label: string;
  value: string | number;
  iconClass: string;
}

function KpiBlock({ icon: Icon, label, value, iconClass }: KpiBlockProps) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card/40 px-4 py-3">
      <div
        className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${iconClass}`}
      >
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-semibold">
          {label}
        </p>
        <p className="text-xl font-bold text-foreground font-mono leading-tight truncate">
          {value}
        </p>
      </div>
    </div>
  );
}

interface SummaryPanelProps {
  stats: OperatorCallStats;
  series: OperatorCallTimeSeriesPoint[];
}

function SummaryPanel({ stats, series }: SummaryPanelProps) {
  const empty = stats.totalCalls === 0;

  return (
    <div className="space-y-4">
      {/* Linha de 4 KPIs ocupando 100% — segue a direção selecionada */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBlock
          icon={Phone}
          label="Total"
          value={stats.totalCalls}
          iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400"
        />
        <KpiBlock
          icon={PhoneCall}
          label="Atendidas"
          value={stats.answeredCalls}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400"
        />
        <KpiBlock
          icon={PhoneOff}
          label="Não atendidas"
          value={stats.noAnsweredCalls}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950/30 dark:text-red-400"
        />
        <KpiBlock
          icon={Clock}
          label="TMA"
          value={sec2time(stats.tma)}
          iconClass="bg-violet-100 text-violet-600 dark:bg-violet-950/30 dark:text-violet-400"
        />
      </div>

      {/* Gráfico de barras empilhadas — 100% width, 220px de altura */}
      {empty ? (
        <div className="flex items-center justify-center text-xs text-muted-foreground h-[220px] border border-dashed border-border rounded-lg">
          Sem dados para o gráfico nesta categoria.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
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
              dy={4}
              interval={2}
            />
            <YAxis
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--muted-foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              width={32}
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
              cursor={{ fill: "hsl(var(--muted-foreground))", fillOpacity: 0.08 }}
            />
            <Legend
              align="center"
              wrapperStyle={{
                fontSize: 12,
                paddingTop: 8,
                color: "hsl(var(--muted-foreground))",
              }}
              iconType="circle"
              iconSize={8}
            />
            <Bar
              dataKey="answered"
              name="Atendidas"
              stackId="calls"
              fill={CHART_COLORS.answered_strong}
            />
            <Bar
              dataKey="abandoned"
              name="Não atendidas"
              stackId="calls"
              fill={CHART_COLORS.attention}
              radius={[0, 0, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export function DailySummary() {
  const { summary, stats, isLoading } = useLastCalls();
  const [direction, setDirection] = useState<Direction>("all");

  if (isLoading) {
    return <Loading />;
  }

  if (stats.totalCalls === 0) {
    return (
      <EmptyState
        icon={PhoneCall}
        title="Sem chamadas hoje"
        description="Suas métricas de chamadas aparecerão aqui."
        compact
      />
    );
  }

  // Contagem exibida em cada botão do seletor (perfil do agente num relance).
  const counts: Record<Direction, number> = {
    all: stats.totalCalls,
    inbound: summary.inbound.totalCalls,
    outbound: summary.outbound.totalCalls,
  };

  // Stats + série da direção ativa. "all" usa o agregado total já pronto
  // (`stats`, com TMA combinado) + a série combinada.
  const view =
    direction === "inbound"
      ? { stats: summary.inbound, series: summary.inboundSeries }
      : direction === "outbound"
        ? { stats: summary.outbound, series: summary.outboundSeries }
        : { stats, series: summary.combinedSeries };

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
      {/* Header com seletor de direção (Tudo / Recebidas / Originadas) */}
      <div className="flex items-center justify-between gap-4 border-b border-border -mx-5 px-5 pb-3">
        <h2 className="text-base font-semibold text-foreground tracking-tight">
          Resumo do dia
        </h2>
        <div
          role="radiogroup"
          aria-label="Direção das chamadas"
          className="inline-flex items-center rounded-lg bg-muted p-0.5"
        >
          {DIRECTIONS.map((d) => {
            const isActive = d.key === direction;
            const Icon = d.icon;
            return (
              <button
                key={d.key}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setDirection(d.key)}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                  isActive
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon size={14} className={isActive ? d.accentClass : ""} />
                {d.label}
                <span
                  className={cn(
                    "font-mono tabular-nums",
                    isActive ? "text-foreground" : "text-muted-foreground/70",
                  )}
                >
                  {counts[d.key]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <SummaryPanel stats={view.stats} series={view.series} />
    </div>
  );
}
