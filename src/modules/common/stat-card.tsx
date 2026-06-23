"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * StatCard — mini-card de status/contagem dos cabeçalhos de resumo.
 *
 * Layout: bullet INLINE com o label no topo; contagem ABAIXO, alinhada à
 * esquerda (sob o bullet). Usado nos roll-ups dos resumos de Departamento,
 * Projeto e Fila (e qualquer painel com cards de contagem/status).
 *
 * @module modules/common/stat-card
 */

interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Classe Tailwind de fundo do bullet (ex.: "bg-emerald-500"). Default neutro. */
  dotClass?: string;
  /** Classe Tailwind de cor do valor (ex.: "text-emerald-600 dark:text-emerald-400"). */
  valueClass?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  dotClass = "bg-muted-foreground",
  valueClass = "text-foreground",
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-lg border bg-muted/40 px-4 py-2.5",
        className,
      )}
    >
      <div className="flex items-center gap-1.5">
        <span className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", dotClass)} />
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      </div>
      {/* pl-4 = largura do bullet (w-2.5 = 10px) + gap-1.5 (6px) → contagem alinha com o LABEL, não com o bullet. */}
      <p className={cn("pl-4 text-base font-semibold leading-tight", valueClass)}>{value}</p>
    </div>
  );
}
