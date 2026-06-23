/**
 * DashboardLayout
 *
 * Wrapper com espaçamento consistente entre seções de dashboard.
 * Subcomponentes `KpiRow` (4 KPIs em grid 1/2/4) e `Section` (header + slot)
 * facilitam montar dashboards mantendo ritmo visual.
 *
 * @module components/dashboard/DashboardLayout
 */

"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface DashboardLayoutProps {
  children: React.ReactNode;
  className?: string;
}

export function DashboardLayout({ children, className }: DashboardLayoutProps) {
  return (
    <div className={cn("flex flex-col gap-6 py-4", className)}>
      {children}
    </div>
  );
}

export interface KpiRowProps {
  children: React.ReactNode;
  /** Quantas colunas no breakpoint mais largo. Default 4. */
  cols?: 2 | 3 | 4;
}

export function KpiRow({ children, cols = 4 }: KpiRowProps) {
  const gridCols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }[cols];

  return <div className={cn("grid grid-cols-1 gap-3", gridCols)}>{children}</div>;
}

export interface DashboardSectionProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function DashboardSection({
  title,
  subtitle,
  actions,
  children,
  className,
}: DashboardSectionProps) {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      {(title || actions) && (
        <header className="flex items-baseline justify-between">
          <div className="flex items-baseline gap-2">
            {title ? (
              <h2 className="text-base font-semibold text-foreground">
                {title}
              </h2>
            ) : null}
            {subtitle ? (
              <span className="text-xs text-muted-foreground">
                · {subtitle}
              </span>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      )}
      {children}
    </section>
  );
}
