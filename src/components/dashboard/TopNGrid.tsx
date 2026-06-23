/**
 * TopNGrid
 *
 * Grid responsivo dos top-N itens (default 4) com botão "Ver todos · N"
 * que abre `AllItemsDialog`. Cada item renderizado como
 * `MetricCardWithSparkline`.
 *
 * @module components/dashboard/TopNGrid
 */

"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { MetricCardWithSparkline } from "./MetricCardWithSparkline";
import { AllItemsDialog } from "./AllItemsDialog";
import type { RankedItem } from "@/types/dashboard";
import { topN } from "@/lib/dashboard-shape";

export interface TopNGridProps {
  title: string;
  items: RankedItem[];
  topCount?: number;
  /** Métrica usada para ordenar (default: `total`). */
  sortBy?: "total" | "received" | "made";
  /** Segunda métrica nos cards (ex: ramais/agentes ativos por item). */
  subMetric?: {
    label: string;
    valueById: Record<string, number>;
  };
  onItemClick?: (item: RankedItem) => void;
  /** Se presente, o TÍTULO de cada card vira link para `linkFor(item)` (ex.: resumo do item). */
  linkFor?: (item: RankedItem) => string;
  /** Se presente, renderiza um selo ao lado do nome de cada item (ex.: badge "Discador"). */
  badgeFor?: (item: RankedItem) => React.ReactNode;
  /** Texto opcional para a contagem de itens totais (ex: "12 ativos"). */
  subtitle?: string;
}

export function TopNGrid({
  title,
  items,
  topCount = 4,
  sortBy = "total",
  subMetric,
  onItemClick,
  linkFor,
  badgeFor,
  subtitle,
}: TopNGridProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const top = React.useMemo(
    () => topN(items, topCount, sortBy),
    [items, topCount, sortBy],
  );
  const hasMore = items.length > topCount;
  // Slots vazios do grid quando há menos itens que `topCount` — preenchidos
  // com cards-placeholder (só borda pontilhada sutil) para manter a linha
  // do grid equilibrada em vez de deixar buracos.
  const placeholderCount = Math.max(0, topCount - top.length);

  return (
    <section>
      <header className="flex items-baseline justify-between mb-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {subtitle ? (
            <span className="text-xs text-muted-foreground">· {subtitle}</span>
          ) : null}
        </div>
        {hasMore ? (
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Ver todos · {items.length}
            <ArrowRight size={12} />
          </button>
        ) : null}
      </header>

      {top.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
          Sem itens para exibir.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {top.map((item) => (
            <MetricCardWithSparkline
              key={item.id}
              item={item}
              subMetric={
                subMetric
                  ? {
                      label: subMetric.label,
                      value: subMetric.valueById[item.id] ?? 0,
                    }
                  : undefined
              }
              onClick={onItemClick ? () => onItemClick(item) : undefined}
              titleHref={linkFor ? linkFor(item) : undefined}
              badge={badgeFor ? badgeFor(item) : undefined}
            />
          ))}
          {Array.from({ length: placeholderCount }).map((_, i) => (
            <div
              key={`placeholder-${i}`}
              aria-hidden
              className="rounded-xl border border-dashed border-border bg-muted/10 min-h-[168px]"
            />
          ))}
        </div>
      )}

      <AllItemsDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={title}
        items={items}
        subMetric={subMetric}
        onItemClick={onItemClick}
        linkFor={linkFor}
        badgeFor={badgeFor}
      />
    </section>
  );
}
