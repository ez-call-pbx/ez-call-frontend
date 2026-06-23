/**
 * AllItemsDialog
 *
 * Modal "Ver todos" para complementar `TopNGrid`. Mostra a lista completa
 * de `RankedItem` com busca por nome e ordenação por métrica (chamadas,
 * received, made).
 *
 * @module components/dashboard/AllItemsDialog
 */

"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Dialog } from "@/components";
import { Input } from "@/components/Form";
import { MetricCardWithSparkline } from "./MetricCardWithSparkline";
import type { RankedItem } from "@/types/dashboard";

export interface AllItemsDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  items: RankedItem[];
  /** Lookup para `subMetric.value` (ex: contagem de ramais por departamento). */
  subMetric?: {
    label: string;
    valueById: Record<string, number>;
  };
  onItemClick?: (item: RankedItem) => void;
  /** Se presente, o título de cada card vira link para `linkFor(item)`. */
  linkFor?: (item: RankedItem) => string;
  /** Se presente, renderiza um selo ao lado do nome de cada item (ex.: badge "Discador"). */
  badgeFor?: (item: RankedItem) => React.ReactNode;
}

type SortKey = "total" | "received" | "made" | "name";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "total", label: "Mais chamadas" },
  { value: "received", label: "Mais recebidas" },
  { value: "made", label: "Mais originadas" },
  { value: "name", label: "Nome (A→Z)" },
];

export function AllItemsDialog({
  open,
  onClose,
  title,
  items,
  subMetric,
  onItemClick,
  linkFor,
  badgeFor,
}: AllItemsDialogProps) {
  const [query, setQuery] = React.useState("");
  const [sortKey, setSortKey] = React.useState<SortKey>("total");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const result = q
      ? items.filter((i) => i.name.toLowerCase().includes(q))
      : items;

    return [...result].sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name, "pt-BR");
      return b[sortKey] - a[sortKey];
    });
  }, [items, query, sortKey]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`${title} · ${items.length} ${items.length === 1 ? "item" : "itens"}`}
      maxWidth="5xl"
      fullContent
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              name="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome..."
              icon={<Search className="w-4 h-4" />}
              iconPosition="start"
            />
          </div>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Nenhum item encontrado para &quot;{query}&quot;.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[60vh] overflow-y-auto pr-1">
            {filtered.map((item) => (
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
          </div>
        )}
      </div>
    </Dialog>
  );
}
