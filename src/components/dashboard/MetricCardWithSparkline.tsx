/**
 * MetricCardWithSparkline
 *
 * Card refinado para item ranqueado:
 *  - Header: pílula colorida com inicial + nome (trunca)
 *  - Linha do total: valor grande "N chamadas" à esquerda + atendidas (✓) /
 *    não-atendidas (✗) à direita, lado a lado (só ícone + número)
 *  - Sparkline SVG no rodapé (largura cheia)
 *
 * Pílula recebe cor derivada do hash do nome — variedade visual sem
 * exigir paleta manual por item.
 *
 * @module components/dashboard/MetricCardWithSparkline
 */

"use client";

import * as React from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Card } from "@/components";
import { cn } from "@/lib/utils";
import { PIE_COLORS } from "@/lib/chart-colors";
import { SparklineBullets } from "./SparklineBullets";
import type { RankedItem } from "@/types/dashboard";

export interface MetricCardWithSparklineProps {
  item: RankedItem;
  subMetric?: { label: string; value: number };
  onClick?: () => void;
  /** Se presente, o TÍTULO (nome) vira um link para essa URL (ex.: resumo do item). */
  titleHref?: string;
  /** Selo opcional ao lado do nome (ex.: badge "Discador" em filas de campanha). */
  badge?: React.ReactNode;
  className?: string;
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat("pt-BR").format(n);
}

/**
 * Pílulas usam a paleta pastel `PIE_COLORS` aplicada como `color` inline
 * (não classes Tailwind). Backgound = cor com alpha ~16% via `${color}28`;
 * texto = cor cheia. Mesmo princípio do ez-call-bi: saturação baixa,
 * funciona em light/dark sem precisar variar.
 */
function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++)
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PIE_COLORS[hash % PIE_COLORS.length];
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "·";
  return trimmed[0].toUpperCase();
}

export function MetricCardWithSparkline({
  item,
  subMetric,
  onClick,
  titleHref,
  badge,
  className,
}: MetricCardWithSparklineProps) {
  const interactive = Boolean(onClick);
  const color = React.useMemo(() => pickColor(item.name), [item.name]);
  const initial = React.useMemo(() => getInitial(item.name), [item.name]);

  return (
    <Card
      className={cn(
        "p-5 flex flex-col gap-4 transition-all duration-150",
        "hover:-translate-y-0.5",
        interactive && "cursor-pointer",
        className,
      )}
      onClick={onClick}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="flex items-center justify-center w-9 h-9 rounded-lg text-sm font-semibold shrink-0"
          style={{ backgroundColor: `${color}22`, color: color }}
          aria-hidden
        >
          {initial}
        </span>
        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="text-sm font-semibold text-foreground truncate leading-tight">
              {titleHref ? (
                <Link
                  href={titleHref}
                  onClick={(e) => e.stopPropagation()}
                  className="outline-none hover:text-primary hover:underline focus-visible:text-primary focus-visible:underline"
                >
                  {item.name}
                </Link>
              ) : (
                item.name
              )}
            </h3>
            {badge ? <span className="shrink-0">{badge}</span> : null}
          </div>
          {subMetric ? (
            <span className="text-[11px] text-muted-foreground mt-0">
              {formatNumber(subMetric.value)} {subMetric.label}
            </span>
          ) : null}
        </div>
      </div>

      {/*
        Linha do total: valor + "chamadas" à esquerda; atendidas (✓) /
        não-atendidas (✗) à direita, LADO A LADO. `shrink-0` nos indicadores
        garante que não comprimem; o lado esquerdo não disputa (número curto).
      */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl font-bold text-foreground tabular-nums leading-none tracking-tight">
            {formatNumber(item.total)}
          </span>
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            chamadas
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 text-xs tabular-nums leading-none opacity-50 p-1 border border-muted bg-muted rounded-md">
          <span
            className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-500"
            title="Atendidas"
          >
            <Check size={13} className="shrink-0" aria-hidden />
            <span className="font-semibold">{formatNumber(item.answered)}</span>
          </span>
          <span
            className="inline-flex items-center gap-1 text-rose-500"
            title="Não atendidas"
          >
            <X size={13} className="shrink-0" aria-hidden />
            <span className="font-semibold">
              {formatNumber(item.noAnswered)}
            </span>
          </span>
        </div>
      </div>

      <SparklineBullets
        values={item.sparkline}
        maxPoints={16}
        height={32}
        color={color}
        className="-mx-1 -mb-1"
      />
    </Card>
  );
}
