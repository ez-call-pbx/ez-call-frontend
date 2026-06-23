/**
 * KpiStrip
 *
 * Faixa horizontal de N KpiCard responsiva para o header de painéis.
 * Responsivo: 1 col mobile, 2 col sm, N col em md+.
 *
 * @module modules/monitoring/_shared/kpi-strip
 */

"use client";

import type { LucideIcon } from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";

export interface KpiStripItem {
  label: string;
  value: number;
  icon?: LucideIcon;
  tone?: "indigo" | "emerald" | "amber" | "sky" | "violet" | "rose";
}

interface KpiStripProps {
  items: KpiStripItem[];
}

const COLS: Record<number, string> = {
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
  6: "md:grid-cols-6",
};

export function KpiStrip({ items }: KpiStripProps) {
  const col = COLS[items.length] ?? "md:grid-cols-4";
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${col} gap-3`}>
      {items.map((it) => (
        <KpiCard
          key={it.label}
          label={it.label}
          kpi={{ value: it.value }}
          icon={it.icon}
          tone={it.tone ?? "indigo"}
          layout="responsive-split"
        />
      ))}
    </div>
  );
}
