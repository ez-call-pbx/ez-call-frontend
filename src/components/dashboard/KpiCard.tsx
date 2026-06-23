/**
 * KpiCard
 *
 * Card de KPI executivo. Header com pílula de ícone + label uppercase.
 * Valor grande com tabular-nums. Linha de delta com seta + comparativo,
 * OU barra de progresso (quando `progress` é passado em vez de delta).
 *
 * @module components/dashboard/KpiCard
 */

"use client";

import * as React from "react";
import { ArrowUp, ArrowDown, type LucideIcon } from "lucide-react";
import { Card } from "@/components";
import { cn } from "@/lib/utils";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { KpiValue } from "@/types/dashboard";

export interface KpiCardProps {
  label: string;
  kpi: KpiValue;
  /** Sufixo após o valor (ex: "%"). */
  suffix?: string;
  /** Ícone lucide à esquerda (em pílula colorida). */
  icon?: LucideIcon;
  /** Tom da pílula. Default `indigo`. */
  tone?: "indigo" | "emerald" | "amber" | "sky" | "violet" | "rose";
  /** Direção considerada "boa" para colorir o delta verde. Default `up`. */
  goodDirection?: "up" | "down";
  /**
   * Quando definido, mostra barra de progresso em vez de delta.
   * Útil para "ramais ativos: 72/86" (progress = 0.84).
   */
  progress?: { ratio: number; caption: string };
  /**
   * Formatador customizado do valor — default é `Intl.NumberFormat("pt-BR")`.
   * Útil para tempo (ex.: `(n) => formatSeconds(n)` retornando `"1:32"`).
   * Quando passado, `suffix` continua aplicável (ex.: "m:ss").
   */
  format?: (value: number) => string;
  /**
   * Layout do card:
   * - `stacked` (default): ícone+label em cima, valor embaixo (visual executivo).
   * - `responsive-split`: stacked em telas pequenas, side-by-side em lg+
   *   (ícone+label esquerda, valor direita). Útil em strips densos onde o
   *   valor fica mais legível ao lado do label em telas largas.
   */
  layout?: "stacked" | "responsive-split";
  className?: string;
}

/**
 * Mapa de tom para cor pastel exata. Usado inline (não Tailwind class) para
 * casar com a paleta `CHART_COLORS` do `ez-call-bi` — saturação baixa,
 * funciona em light/dark sem variar.
 */
const TONE_COLOR: Record<string, string> = {
  indigo: CHART_COLORS.purple, // lavender
  emerald: CHART_COLORS.success, // sage teal
  amber: CHART_COLORS.warning, // pale gold
  sky: CHART_COLORS.inbound, // steel blue
  violet: CHART_COLORS.purple,
  rose: CHART_COLORS.danger, // dusty rose
};

function formatNumber(n: number): string {
  return new Intl.NumberFormat("pt-BR").format(n);
}

export function KpiCard({
  label,
  kpi,
  suffix,
  icon: Icon,
  tone = "indigo",
  goodDirection = "up",
  progress,
  format,
  layout = "stacked",
  className,
}: KpiCardProps) {
  const { value, delta } = kpi;
  const displayValue = format ? format(value) : formatNumber(value);
  const color = TONE_COLOR[tone] ?? CHART_COLORS.primary;
  const isGood = delta && delta.direction === goodDirection;
  const deltaColor = delta
    ? isGood
      ? CHART_COLORS.success
      : CHART_COLORS.danger
    : undefined;

  const isSplit = layout === "responsive-split";

  return (
    <Card
      className={cn(
        "p-5 transition-all duration-150",
        // Em `responsive-split`: stacked abaixo de lg, side-by-side a partir de lg.
        // Em `stacked`: sempre coluna.
        isSplit
          ? "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4"
          : "flex flex-col gap-3",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        {Icon ? (
          <span
            className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0"
            style={{ backgroundColor: `${color}22`, color }}
          >
            <Icon size={16} />
          </span>
        ) : null}
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
      </div>

      {/* Wrapper do valor + delta/progress. Em split, fica à direita em lg+. */}
      <div
        className={cn(
          "flex flex-col gap-3",
          isSplit && "lg:items-end lg:text-right lg:gap-1.5",
        )}
      >
        <div className="flex items-baseline gap-1.5">
          <span className="text-4xl font-bold text-foreground tabular-nums tracking-tight leading-none">
            {displayValue}
          </span>
          {suffix ? (
            <span className="text-lg font-semibold text-muted-foreground">
              {suffix}
            </span>
          ) : null}
        </div>

        {progress ? (
          <div className="space-y-1.5">
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(0, Math.min(100, progress.ratio * 100))}%`,
                  backgroundColor: color,
                }}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {progress.caption}
            </span>
          </div>
        ) : (
          delta && (
            <div
              className="flex items-center gap-1 text-xs"
              style={{ color: deltaColor }}
            >
              {delta.direction === "up" ? (
                <ArrowUp size={12} strokeWidth={2.5} />
              ) : (
                <ArrowDown size={12} strokeWidth={2.5} />
              )}
              <span className="font-semibold tabular-nums">
                {Math.abs(delta.percent).toFixed(1)}%
              </span>
              <span className="text-muted-foreground font-normal">
                vs. ontem
              </span>
            </div>
          )
        )}
      </div>
    </Card>
  );
}
