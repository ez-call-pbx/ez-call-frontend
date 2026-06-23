/**
 * SlaEvolutionSummaryCards
 *
 * 4 cards de resumo da janela: SLA médio ponderado, melhor bucket, pior bucket,
 * total de chamadas. Calcula tudo a partir da série bruta (mesma matemática do
 * backend — média ponderada das somas, não média aritmética dos percentuais).
 *
 * @module modules/queues/sla-evolution/sla-evolution-summary-cards
 */

"use client";

import { useMemo } from "react";
import { Card } from "@/components";
import type { SlaTimeseriesPoint } from "@/types/queues";

interface SlaEvolutionSummaryCardsProps {
  data: SlaTimeseriesPoint[];
}

function fmtPct(value: number | string | null | undefined): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!isFinite(n)) return "-";
  return `${n.toFixed(1)}%`;
}

function fmtInt(value: number | string | null | undefined): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!isFinite(n)) return "-";
  return new Intl.NumberFormat("pt-BR").format(n);
}

export function SlaEvolutionSummaryCards({
  data,
}: SlaEvolutionSummaryCardsProps) {
  const summary = useMemo(() => {
    if (data.length === 0) {
      return {
        avgSla: 0,
        totalCalls: 0,
        best: null as { bucket: string; sla: number } | null,
        worst: null as { bucket: string; sla: number } | null,
      };
    }

    // SLA médio ponderado: replica a fórmula do backend somando tudo e dividindo
    // (NÃO média aritmética dos `sla` por bucket — isso superestima dias fracos).
    // A série já vem com totais, então reagregar é trivial.
    // Fórmula: (answered_upto_10 + answered_upto_20 totais não estão na série,
    // mas como a curva `sla` já é por bucket, usamos média ponderada por total_calls).
    // PDO devolve SUM/ROUND como string em algumas configs — coage no ponto de leitura.
    // O `$casts` no model PHP cobre, mas mantemos a coerção como defesa.
    let weightedSum = 0;
    let totalCalls = 0;
    let bestIdx = 0;
    let worstIdx = 0;

    for (let i = 0; i < data.length; i++) {
      const sla = Number(data[i].sla);
      const tc = Number(data[i].total_calls);
      weightedSum += sla * tc;
      totalCalls += tc;
      if (sla > Number(data[bestIdx].sla)) bestIdx = i;
      if (sla < Number(data[worstIdx].sla)) worstIdx = i;
    }

    const avgSla = totalCalls > 0 ? weightedSum / totalCalls : 0;

    return {
      avgSla,
      totalCalls,
      best: { bucket: data[bestIdx].bucket, sla: Number(data[bestIdx].sla) },
      worst: { bucket: data[worstIdx].bucket, sla: Number(data[worstIdx].sla) },
    };
  }, [data]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card unborder className="bg-card border border-border">
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
            SLA médio (ponderado)
          </div>
          <div className="text-2xl font-bold text-foreground">
            {fmtPct(summary.avgSla)}
          </div>
        </div>
      </Card>

      <Card unborder className="bg-card border border-border">
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
            Melhor período
          </div>
          <div className="text-2xl font-bold text-foreground">
            {summary.best ? fmtPct(summary.best.sla) : "-"}
          </div>
          <div className="text-xs text-muted-foreground">
            {summary.best?.bucket ?? ""}
          </div>
        </div>
      </Card>

      <Card unborder className="bg-card border border-border">
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
            Pior período
          </div>
          <div className="text-2xl font-bold text-foreground">
            {summary.worst ? fmtPct(summary.worst.sla) : "-"}
          </div>
          <div className="text-xs text-muted-foreground">
            {summary.worst?.bucket ?? ""}
          </div>
        </div>
      </Card>

      <Card unborder className="bg-card border border-border">
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
            Total de chamadas
          </div>
          <div className="text-2xl font-bold text-foreground">
            {fmtInt(summary.totalCalls)}
          </div>
        </div>
      </Card>
    </div>
  );
}
