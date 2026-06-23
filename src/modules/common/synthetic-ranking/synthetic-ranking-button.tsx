/**
 * Ranking — botão da ActionBar
 *
 * Ícone de gráfico ao lado do filtro nas telas de Sintético. Abre o modal de
 * ranking com o período atual da tela. Desabilitado sem range completo.
 *
 * @module modules/common/synthetic-ranking/synthetic-ranking-button
 */

"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { Button } from "@/components";
import type { ReportType } from "./ranking-metrics";
import { SyntheticRankingModal } from "./synthetic-ranking-modal";

interface SyntheticRankingButtonProps {
  reportType: ReportType;
  range: { start_date?: string; end_date?: string };
}

export function SyntheticRankingButton({ reportType, range }: SyntheticRankingButtonProps) {
  const [open, setOpen] = useState(false);
  const disabled = !range.start_date || !range.end_date;

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        onClick={() => setOpen(true)}
        disabled={disabled}
        title="Ranking comparativo"
        aria-label="Ranking comparativo"
      >
        <BarChart3 size={18} />
      </Button>
      <SyntheticRankingModal
        reportType={reportType}
        range={range}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
