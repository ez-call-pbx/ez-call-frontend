/**
 * Ranking — modal comparativo do Sintético
 *
 * Dialog largo (6xl) com um gráfico de comparação por tipo de referência.
 * Herda o período da tela; força mode=total; ignora filtro de ramal (ranking
 * é comparação entre todos). PBX = 3 gráficos; CC = 5.
 *
 * @module modules/common/synthetic-ranking/synthetic-ranking-modal
 */

"use client";

import { useState } from "react";
import { Dialog, Loading } from "@/components";
import { EmptyState } from "@/modules/common/empty-state";
import { RANKING_METRICS, NAME_FIELD } from "./ranking-metrics";
import type { ReportType } from "./ranking-metrics";
import { useSyntheticRanking } from "./use-synthetic-ranking";
import { buildRanking } from "./build-ranking";
import { RankingChart } from "./ranking-chart";
import { RankingMetricNav } from "./ranking-metric-nav";

/** Quantas barras o gráfico único mostra antes do "Ver todos". */
const RANKING_TOP_N = 10;

interface SyntheticRankingModalProps {
  reportType: ReportType;
  range: { start_date?: string; end_date?: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatPtRange(range: {
  start_date?: string;
  end_date?: string;
}): string {
  const toPt = (iso?: string) => {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-");
    return d && m && y ? `${d}/${m}/${y}` : iso;
  };
  return `${toPt(range.start_date)} – ${toPt(range.end_date)}`;
}

export function SyntheticRankingModal({
  reportType,
  range,
  open,
  onOpenChange,
}: SyntheticRankingModalProps) {
  const { data, error, isLoading } = useSyntheticRanking(
    reportType,
    range,
    open,
  );

  const title = `Ranking — Sintético ${reportType === "pbx" ? "PBX" : "Call Center"}`;
  const metrics = RANKING_METRICS[reportType];
  const nameField = NAME_FIELD[reportType];
  const rows = data ?? [];

  // Métrica selecionada. Sempre reabre em "Chamadas" (metrics[0]) ao abrir o
  // modal — reset feito durante o render (padrão "ajustar estado quando uma
  // prop muda", sem Effect; ver react.dev/learn/you-might-not-need-an-effect).
  const [activeKey, setActiveKey] = useState(metrics[0].key);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setActiveKey(metrics[0].key);
  }

  const activeMetric = metrics.find((m) => m.key === activeKey) ?? metrics[0];

  return (
    <Dialog
      open={open}
      fullContent={true}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="6xl"
    >
      {error ? (
        <EmptyState
          title="Erro ao carregar o ranking"
          description={error instanceof Error ? error.message : String(error)}
        />
      ) : isLoading ? (
        <div className="py-12">
          <Loading />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Sem dados no período"
          description="Não há registros sintéticos para o período selecionado."
        />
      ) : (
        <div className="flex min-h-[420px] flex-col gap-4 md:flex-row md:gap-0">
          <RankingMetricNav
            metrics={metrics}
            activeKey={activeKey}
            onSelect={setActiveKey}
          />
          <div className="min-w-0 flex-1 space-y-3 md:border-l md:border-border md:p-5">
            <p className="text-xs text-muted-foreground">
              Período {formatPtRange(range)} · considera todos os ramais do
              período.
            </p>
            <RankingChart
              metric={activeMetric}
              items={buildRanking(rows, activeMetric, nameField)}
              topN={RANKING_TOP_N}
            />
          </div>
        </div>
      )}
    </Dialog>
  );
}
