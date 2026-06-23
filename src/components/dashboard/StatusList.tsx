/**
 * StatusList
 *
 * Lista compacta de itens com indicador de status colorido. Usado para:
 *  - Ramais (available / busy / paused / offline)
 *  - Agentes (mesmo conjunto)
 *  - Filas (mesmo conjunto, com semântica adaptada)
 *
 * Cabeçalho exibe contagem por status como chips clicáveis (toggle de filtro).
 * Lista é virtualmente compacta (linha 36px) com scroll vertical quando
 * passa de `maxHeight`.
 *
 * Cores via `CHART_COLORS` — mantém coerência pastel com o resto do dashboard.
 *
 * @module components/dashboard/StatusList
 */

"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/chart-colors";

export type StatusKey = "available" | "busy" | "paused" | "offline";

export interface StatusItem {
  id: string;
  name: string;
  status: StatusKey;
  /** Texto auxiliar à direita (ex: "há 3min", "fila Vendas"). */
  subLabel?: string;
}

export interface StatusListProps {
  items: StatusItem[];
  /** Altura máxima da lista antes de scroll. Default 320px. */
  maxHeight?: number;
  /** Esconde os chips de filtro (útil para listas curtas). */
  hideFilter?: boolean;
  /** Filtra ordem dos status na contagem do header. */
  statusOrder?: StatusKey[];
  className?: string;
}

const STATUS_META: Record<
  StatusKey,
  { label: string; color: string }
> = {
  available: { label: "Disponível", color: CHART_COLORS.success }, // sage teal
  busy: { label: "Em chamada", color: CHART_COLORS.warning }, // pale gold
  paused: { label: "Em pausa", color: CHART_COLORS.info }, // slate cyan
  offline: { label: "Offline", color: CHART_COLORS.muted }, // blue-grey
};

const DEFAULT_ORDER: StatusKey[] = ["available", "busy", "paused", "offline"];

export function StatusList({
  items,
  maxHeight = 320,
  hideFilter,
  statusOrder = DEFAULT_ORDER,
  className,
}: StatusListProps) {
  const [filter, setFilter] = React.useState<StatusKey | null>(null);

  /** Contagem por status — derivada do dataset, atualiza sempre. */
  const counts = React.useMemo(() => {
    const c: Record<StatusKey, number> = {
      available: 0,
      busy: 0,
      paused: 0,
      offline: 0,
    };
    for (const item of items) c[item.status] += 1;
    return c;
  }, [items]);

  const visible = React.useMemo(
    () => (filter ? items.filter((i) => i.status === filter) : items),
    [items, filter],
  );

  if (items.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center py-8 text-sm text-muted-foreground",
          className,
        )}
      >
        Nenhum item monitorado.
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {!hideFilter ? (
        <div
          role="tablist"
          aria-label="Filtrar por status"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === null}
            onClick={() => setFilter(null)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
              filter === null
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60",
            )}
          >
            Todos
            <span className="tabular-nums text-[10px] opacity-80">
              {items.length}
            </span>
          </button>
          {statusOrder.map((key) => {
            const meta = STATUS_META[key];
            const active = filter === key;
            const count = counts[key];
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(active ? null : key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60",
                )}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden
                />
                {meta.label}
                <span className="tabular-nums text-[10px] opacity-80">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        className="flex flex-col divide-y divide-border overflow-y-auto"
        style={{ maxHeight }}
      >
        {visible.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            Nenhum item com este status.
          </div>
        ) : (
          visible.map((item) => {
            const meta = STATUS_META[item.status];
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 py-2 px-0.5"
              >
                <span
                  className="inline-block h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: meta.color,
                    boxShadow: `0 0 4px ${meta.color}80`,
                  }}
                  aria-hidden
                />
                <span className="text-sm text-foreground truncate flex-1 min-w-0">
                  {item.name}
                </span>
                {item.subLabel ? (
                  <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                    {item.subLabel}
                  </span>
                ) : null}
                <span
                  className="text-[10px] uppercase tracking-wider font-medium shrink-0 hidden sm:inline"
                  style={{ color: meta.color }}
                >
                  {meta.label}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
