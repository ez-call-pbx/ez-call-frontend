/**
 * DialerOutcomeChart — "Resultado por desfecho" da campanha (vida toda).
 *
 * Barras HORIZONTAIS dos **6 desfechos FIXOS** (não dos labels de tabulação): o backend
 * deriva o desfecho de cada disposition pelas flags (mesma precedência do TabulationService)
 * e soma — labels customizados colapsam no desfecho. Os 6 aparecem SEMPRE (mesmo zerados).
 * Cor por `key` do desfecho. Consome `overview.outcomes[]`.
 *
 * @module modules/dialer/dialer-outcome-chart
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
} from "recharts";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { CampaignOverviewOutcome } from "@/types/dialer";

// Cor por DESFECHO (key). Bloqueios em 2 tons de vermelho: lead (todo o contato) mais
// forte que phone (só 1 telefone). Sem token canônico p/ vermelho no CHART_COLORS.
const OUTCOME_COLOR: Record<string, string> = {
  SUCCESS: CHART_COLORS.answered_strong, // verde
  CALLBACK: CHART_COLORS.inbound, // azul
  RETRY: CHART_COLORS.attention, // âmbar
  FINAL: "#94a3b8", // cinza — "sem interesse" (terminal sem sucesso)
  BLOCKED_PHONE: "#fca5a5", // vermelho claro
  BLOCKED_LEAD: "#ef4444", // vermelho forte
};

function outcomeColor(key: string): string {
  return OUTCOME_COLOR[key] ?? "#94a3b8";
}

export interface DialerOutcomeChartProps {
  data: CampaignOverviewOutcome[];
  height?: number;
  title?: string;
}

export function DialerOutcomeChart({
  data,
  height = 280,
  title = "Resultado por desfecho",
}: DialerOutcomeChartProps) {
  // Mostra os 6 desfechos SEMPRE (não filtra count>0) — o backend já manda os fixos.
  const rows = data ?? [];
  const hasData = rows.length > 0;

  return (
    <div className="rounded-xl bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <header className="mb-4">
        <h2 className="text-base font-semibold text-foreground tracking-tight">
          {title}
        </h2>
      </header>

      {!hasData ? (
        <div
          className="flex items-center justify-center text-sm text-muted-foreground"
          style={{ height }}
        >
          Sem desfechos para esta campanha.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart
            layout="vertical"
            data={rows}
            margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="1 4"
              stroke="hsl(var(--border))"
              horizontal={false}
              opacity={0.5}
            />
            <XAxis
              type="number"
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--muted-foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              width={130}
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
            <Bar dataKey="count" name="Tabulações" radius={[0, 4, 4, 0]}>
              {rows.map((o) => (
                <Cell key={o.key} fill={outcomeColor(o.key)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
