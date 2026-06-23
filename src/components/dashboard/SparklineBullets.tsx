/**
 * SparklineBullets
 *
 * Mini-gráfico de linha em SVG (suave, com gradient de área abaixo). Apesar
 * do nome "Bullets" (legado da primeira versão), agora usa path SVG real
 * para ficar mais elegante. Ocupa a largura do container.
 *
 * @module components/dashboard/SparklineBullets
 */

"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SparklineBulletsProps {
  values: number[];
  /** Quantos pontos mostrar (slice no final). Default 16. */
  maxPoints?: number;
  /** Altura do componente em px. Default 32. */
  height?: number;
  /** Cor base (Tailwind text-*). Mutuamente exclusivo com `color`. */
  colorClassName?: string;
  /** Cor inline (hex/rgb). Tem precedência sobre `colorClassName`. */
  color?: string;
  className?: string;
}

/** Constrói path d="..." suavizado (curva Catmull-Rom-ish). */
function buildPath(values: number[], width: number, height: number): string {
  if (values.length === 0) return "";
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const stepX = values.length > 1 ? width / (values.length - 1) : 0;

  const points = values.map((v, i) => {
    const x = i * stepX;
    const y = height - ((v - min) / range) * height * 0.85 - height * 0.05;
    return [x, y] as const;
  });

  if (points.length === 1)
    return `M0,${points[0][1]} L${width},${points[0][1]}`;

  let path = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const cx = (x1 + x2) / 2;
    path += ` Q${cx},${y1} ${cx},${(y1 + y2) / 2} T${x2},${y2}`;
  }
  return path;
}

export function SparklineBullets({
  values,
  maxPoints = 16,
  height = 32,
  colorClassName = "text-primary",
  color,
  className,
}: SparklineBulletsProps) {
  const slice = React.useMemo(
    () => values.slice(-maxPoints),
    [values, maxPoints],
  );
  const gradientId = React.useId();

  if (slice.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center text-[10px] text-muted-foreground/40",
          className,
        )}
        style={{ height }}
      >
        —
      </div>
    );
  }

  const width = 120;
  const linePath = buildPath(slice, width, height);
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  const strokeAttr = color ?? "currentColor";

  return (
    <svg
      className={cn(color ? undefined : colorClassName, className)}
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden
      style={color ? { color } : undefined}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeAttr} stopOpacity="0.22" />
          <stop offset="100%" stopColor={strokeAttr} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeAttr}
        strokeWidth="0.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
