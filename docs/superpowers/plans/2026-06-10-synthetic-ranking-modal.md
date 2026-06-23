# Synthetic Ranking Modal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a chart-icon button to the Sintético (PBX + CC) report toolbars that opens a wide modal with one horizontal-bar comparison chart per metric, ranking agents/ramais over the report's currently-selected period.

**Architecture:** Frontend-only. A shared module under `src/modules/common/synthetic-ranking/` fetches the existing synthetic endpoint once with `mode=total&limit=10000` (inheriting the table's date range), then ranks/slices client-side. No backend change, no new route, no new DB table. The endpoint already aggregates per-ramal and returns every KPI; its server-side `ORDER BY` is inert for ranking (hardcoded `extension ASC`), so ordering happens in the browser.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5.3, SWR 2, recharts 2.12, lucide-react, Tailwind. Catalog components via the `@/components` barrel (golden rule — never import `@/components/ui/*` in feature code).

**Verification strategy (codebase-aligned):** This frontend has **no unit-test runner**. The mandatory gates (per `ez-call-frontend/CLAUDE.md`) are `npx tsc --noEmit` and `npm run lint`, plus Playwright for behavioral homologation. The one piece of pure logic (`buildRanking`) is verified test-first with a runnable `npx tsx` assertion script (`tsx` is an installed devDependency). All commands below are run from `ez-call-frontend/`.

**Commits:** Commit steps assume `ez-call-frontend` is its own git repo and the user wants per-task commits. If the user prefers a single commit or no commits, skip the commit steps — they do not affect correctness.

---

## File Structure

**New files (all under `src/modules/common/synthetic-ranking/`):**

- `ranking-metrics.ts` — types (`ReportType`, `RankingDirection`, `RankingFormat`, `RankingMetric`) + the `RANKING_METRICS` config (PBX: 3 metrics, CC: 5) + `NAME_FIELD` map. Pure data/types; no runtime imports.
- `build-ranking.ts` — `RankingItem` type + `buildRanking()` pure function (filter → sort by direction → stable tie-break). Type-only imports → safe to import from a standalone `tsx` script.
- `format-metric.ts` — `formatMetricValue()` (int / duration via `sec2time` / percent).
- `use-synthetic-ranking.ts` — SWR hook; calls the right synthetic API by `reportType`.
- `ranking-chart.tsx` — one horizontal-bar comparison chart for a metric (top-5 + "ver mais" expand).
- `synthetic-ranking-modal.tsx` — wide `Dialog`; owns the fetch + loading/empty states; renders one `RankingChart` per metric.
- `synthetic-ranking-button.tsx` — the toolbar icon button; owns the modal open state.
- `index.ts` — barrel re-exporting `SyntheticRankingButton` and types.

**New script:**

- `scripts/check-synthetic-ranking.ts` — runnable assertions for `buildRanking`.

**Modified files:**

- `src/views/PbxRelatorioSintetico.tsx:60-78` — inject `<SyntheticRankingButton reportType="pbx" .../>` into the `ActionBar`.
- `src/views/CallCenterRelatorioSintetico.tsx:59-77` — inject `<SyntheticRankingButton reportType="cc" .../>` into the `ActionBar`.

---

## Task 1: Metrics config + types

**Files:**
- Create: `src/modules/common/synthetic-ranking/ranking-metrics.ts`

- [ ] **Step 1: Write the file**

```tsx
/**
 * Ranking — catálogo de métricas
 *
 * Fonte de verdade das métricas comparáveis por ramal/agente no modal de
 * ranking do Sintético. PBX expõe 3 (volume, tempo falado, TMA); CC expõe os
 * mesmos 3 + produtividade + TMO (campos de jornada que só existem no CC).
 *
 * @module modules/common/synthetic-ranking/ranking-metrics
 */

import type { CcSyntheticRow } from "@/types/reports";

export type ReportType = "pbx" | "cc";

/** Direção "boa" da métrica: maior melhor (volume) ou menor melhor (TMA/TMO). */
export type RankingDirection = "higher" | "lower";

/** Como formatar o valor exibido na barra. */
export type RankingFormat = "int" | "duration" | "percent";

export interface RankingMetric {
  /** Chave estável (key de lista React, dataKey lógico). */
  key: string;
  /** Rótulo PT-BR exibido no cabeçalho do gráfico. */
  label: string;
  /** Campo lido da linha sintética (superset = CcSyntheticRow). */
  field: keyof CcSyntheticRow;
  format: RankingFormat;
  direction: RankingDirection;
  /** Médias (TMA/TMO) excluem ramais sem chamada (evita ruído/÷0). */
  excludeZeroCalls: boolean;
}

const PBX_METRICS: RankingMetric[] = [
  { key: "calls", label: "Chamadas", field: "call_total", format: "int", direction: "higher", excludeZeroCalls: false },
  { key: "talk", label: "Tempo falado", field: "billsec", format: "duration", direction: "higher", excludeZeroCalls: false },
  { key: "tma", label: "TMA", field: "tma", format: "duration", direction: "lower", excludeZeroCalls: true },
];

const CC_METRICS: RankingMetric[] = [
  ...PBX_METRICS,
  { key: "productivity", label: "Produtividade", field: "logged_occupation_productive", format: "percent", direction: "higher", excludeZeroCalls: false },
  { key: "tmo", label: "TMO", field: "tmo", format: "duration", direction: "lower", excludeZeroCalls: true },
];

export const RANKING_METRICS: Record<ReportType, RankingMetric[]> = {
  pbx: PBX_METRICS,
  cc: CC_METRICS,
};

/** Campo do nome do agente/ramal por tipo de relatório. */
export const NAME_FIELD: Record<ReportType, "name" | "agent_name"> = {
  pbx: "name",
  cc: "agent_name",
};
```

- [ ] **Step 2: Verify types compile**

Run: `npx tsc --noEmit`
Expected: PASS (no errors). If `CcSyntheticRow` import path is wrong, confirm it in `src/types/reports.ts` (it is defined there, lines ~90-110).

- [ ] **Step 3: Commit**

```bash
git add src/modules/common/synthetic-ranking/ranking-metrics.ts
git commit -m "feat(ranking): synthetic ranking metric catalog"
```

---

## Task 2: Pure ranking logic (test-first)

**Files:**
- Create: `src/modules/common/synthetic-ranking/build-ranking.ts`
- Test: `scripts/check-synthetic-ranking.ts`

- [ ] **Step 1: Write the failing assertion script**

```ts
/**
 * Runnable assertions for buildRanking (this repo has no unit-test runner).
 * Run: npx tsx scripts/check-synthetic-ranking.ts
 */
import { buildRanking } from "../src/modules/common/synthetic-ranking/build-ranking";
import type { RankingMetric } from "../src/modules/common/synthetic-ranking/ranking-metrics";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

const rows = [
  { extension: "1001", name: "Joao", agent_name: "Joao", call_total: 10, billsec: 100, tma: 30 },
  { extension: "1002", name: "Ana", agent_name: "Ana", call_total: 0, billsec: 0, tma: 5 },
  { extension: "1003", name: "Bia", agent_name: "Bia", call_total: 20, billsec: 50, tma: 90 },
] as any;

const higher: RankingMetric = { key: "calls", label: "Chamadas", field: "call_total", format: "int", direction: "higher", excludeZeroCalls: false };
const lowerAvg: RankingMetric = { key: "tma", label: "TMA", field: "tma", format: "duration", direction: "lower", excludeZeroCalls: true };

// higher → desc by value
const a = buildRanking(rows, higher, "name");
assert(a.map((i) => i.extension).join(",") === "1003,1001,1002", "higher must sort desc by value");
assert(a[0].label === "1003 · Bia", "label is `ext · name`");

// lower + excludeZeroCalls → asc by value, zero-call ramal dropped
const b = buildRanking(rows, lowerAvg, "name");
assert(b.length === 2, "excludeZeroCalls drops call_total==0 rows");
assert(b.map((i) => i.extension).join(",") === "1001,1003", "lower must sort asc by value");

console.log("OK: buildRanking assertions passed");
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx tsx scripts/check-synthetic-ranking.ts`
Expected: FAIL — `Cannot find module '../src/modules/common/synthetic-ranking/build-ranking'` (file not created yet).

- [ ] **Step 3: Write the implementation**

```tsx
/**
 * Ranking — construção da lista ordenada
 *
 * Função pura: dado o conjunto de linhas sintéticas (1 por ramal, mode=total)
 * e uma métrica, devolve a lista comparativa já filtrada e ordenada pela
 * direção da métrica. Sem dependências de runtime com alias → testável via tsx.
 *
 * @module modules/common/synthetic-ranking/build-ranking
 */

import type { CcSyntheticRow, PbxSyntheticRow } from "@/types/reports";
import type { RankingMetric } from "./ranking-metrics";

export type SyntheticRankingRow = PbxSyntheticRow | CcSyntheticRow;

export interface RankingItem {
  extension: string;
  /** "1001 · João" */
  label: string;
  value: number;
}

export function buildRanking(
  rows: SyntheticRankingRow[],
  metric: RankingMetric,
  nameField: "name" | "agent_name",
): RankingItem[] {
  const source = metric.excludeZeroCalls
    ? rows.filter((r) => Number(r.call_total) > 0)
    : rows;

  const items: RankingItem[] = source.map((r) => {
    const record = r as unknown as Record<string, unknown>;
    const name = String(record[nameField] ?? "").trim();
    const ext = String(r.extension);
    return {
      extension: ext,
      label: name ? `${ext} · ${name}` : ext,
      value: Number(record[metric.field] ?? 0),
    };
  });

  items.sort((a, b) => {
    const diff = metric.direction === "lower" ? a.value - b.value : b.value - a.value;
    // Empate → ordem estável por ramal.
    return diff !== 0 ? diff : a.extension.localeCompare(b.extension);
  });

  return items;
}
```

- [ ] **Step 4: Run the assertions to verify they pass**

Run: `npx tsx scripts/check-synthetic-ranking.ts`
Expected: `OK: buildRanking assertions passed`

- [ ] **Step 5: Verify types compile**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/modules/common/synthetic-ranking/build-ranking.ts scripts/check-synthetic-ranking.ts
git commit -m "feat(ranking): pure buildRanking with runnable assertions"
```

---

## Task 3: Value formatter

**Files:**
- Create: `src/modules/common/synthetic-ranking/format-metric.ts`

- [ ] **Step 1: Write the file**

```tsx
/**
 * Ranking — formatação de valor por tipo de métrica
 *
 * Reusa `sec2time` (mesmo formatador da tabela sintética) para durações,
 * mantendo consistência de exibição com o relatório.
 *
 * @module modules/common/synthetic-ranking/format-metric
 */

import { sec2time } from "@/lib/formatters";
import type { RankingFormat } from "./ranking-metrics";

export function formatMetricValue(value: number, format: RankingFormat): string {
  switch (format) {
    case "int":
      return String(Math.round(value));
    case "duration":
      return sec2time(value);
    case "percent":
      return `${value}%`;
  }
}
```

- [ ] **Step 2: Verify types compile**

Run: `npx tsc --noEmit`
Expected: PASS. If `sec2time` import fails, confirm path `@/lib/formatters` (defined there, lines ~69-76).

- [ ] **Step 3: Commit**

```bash
git add src/modules/common/synthetic-ranking/format-metric.ts
git commit -m "feat(ranking): metric value formatter"
```

---

## Task 4: Data hook

**Files:**
- Create: `src/modules/common/synthetic-ranking/use-synthetic-ranking.ts`

- [ ] **Step 1: Write the file**

```tsx
/**
 * Ranking — hook de dados
 *
 * Busca UMA vez todas as linhas sintéticas do período (mode=total, sem
 * paginação real via limit alto), herdando o range da tela. SWR direto (não
 * `useGenericData`) — é um fetch singleton, não uma listagem paginada.
 * Só busca quando `enabled` (modal aberto) e há range completo.
 *
 * @module modules/common/synthetic-ranking/use-synthetic-ranking
 */

"use client";

import useSWR from "swr";
import { pbxApi } from "@/lib/api/pbx";
import { callCenterApi } from "@/lib/api/call-center";
import type { ReportType } from "./ranking-metrics";
import type { SyntheticRankingRow } from "./build-ranking";

/** Limite alto p/ trazer todos os ramais numa página (cardinalidade pequena). */
const RANKING_LIMIT = 10000;

export function useSyntheticRanking(
  reportType: ReportType,
  range: { start_date?: string; end_date?: string },
  enabled: boolean,
) {
  const start = range.start_date ?? null;
  const end = range.end_date ?? null;
  const key =
    enabled && start && end
      ? `synthetic-ranking:${reportType}:${start}:${end}`
      : null;

  return useSWR<SyntheticRankingRow[]>(
    key,
    async () => {
      const params = new URLSearchParams({
        mode: "total",
        limit: String(RANKING_LIMIT),
        start_date: start as string,
        end_date: end as string,
      }).toString();

      const api = reportType === "pbx" ? pbxApi : callCenterApi;
      const res = await api.getSynthetic(params);
      if (res.error || !res.data) {
        throw new Error(res.error ?? "Falha ao carregar o ranking.");
      }
      const body = res.data as { data?: SyntheticRankingRow[] };
      return body.data ?? [];
    },
    { revalidateOnFocus: false },
  );
}
```

- [ ] **Step 2: Verify types compile**

Run: `npx tsc --noEmit`
Expected: PASS. Confirms `pbxApi`/`callCenterApi` are exported from `@/lib/api/pbx` / `@/lib/api/call-center` (they are — same exports used by `usePbxSyntheticReport`).

- [ ] **Step 3: Commit**

```bash
git add src/modules/common/synthetic-ranking/use-synthetic-ranking.ts
git commit -m "feat(ranking): SWR data hook over the synthetic endpoint"
```

---

## Task 5: Ranking chart component

**Files:**
- Create: `src/modules/common/synthetic-ranking/ranking-chart.tsx`

Mirrors the existing horizontal bar chart at `src/modules/dialer/dialer-outcome-chart.tsx` (`layout="vertical"`, category `YAxis`).

- [ ] **Step 1: Write the file**

```tsx
/**
 * Ranking — gráfico de comparação de uma métrica
 *
 * Barra horizontal comparando agentes/ramais numa métrica. Mostra top-5 por
 * padrão; "ver mais" expande para todos (área rolável). Ordenação já vem
 * pronta de `buildRanking` (ciente da direção da métrica).
 *
 * @module modules/common/synthetic-ranking/ranking-chart
 */

"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Button } from "@/components";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { RankingMetric } from "./ranking-metrics";
import type { RankingItem } from "./build-ranking";
import { formatMetricValue } from "./format-metric";

const TOP_N = 5;
const ROW_HEIGHT = 34;

interface RankingChartProps {
  metric: RankingMetric;
  items: RankingItem[];
}

export function RankingChart({ metric, items }: RankingChartProps) {
  const [expanded, setExpanded] = useState(false);

  const visible = useMemo(
    () => (expanded ? items : items.slice(0, TOP_N)),
    [expanded, items],
  );

  const chartHeight = Math.max(visible.length, 1) * ROW_HEIGHT + 24;
  const fmt = (v: number) => formatMetricValue(v, metric.format);

  return (
    <div className="rounded-xl bg-card border border-border p-5 shadow-sm">
      <header className="mb-4 flex items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-foreground tracking-tight">
          {metric.label}
        </h3>
        <span className="text-xs text-muted-foreground">
          {metric.direction === "lower" ? "menor é melhor · " : ""}
          {items.length} ramais
        </span>
      </header>

      {items.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-muted-foreground"
          style={{ height: TOP_N * ROW_HEIGHT }}
        >
          Sem dados para esta métrica.
        </div>
      ) : (
        <div style={{ maxHeight: 380, overflowY: expanded ? "auto" : "visible" }}>
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart
              layout="vertical"
              data={visible}
              margin={{ top: 4, right: 56, left: 8, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="1 4"
                stroke="hsl(var(--border))"
                horizontal={false}
                opacity={0.5}
              />
              <XAxis
                type="number"
                hide
                domain={[0, "dataMax"]}
              />
              <YAxis
                type="category"
                dataKey="label"
                stroke="transparent"
                tick={{ fontSize: 11, style: { fill: "hsl(var(--foreground))" } }}
                tickLine={false}
                axisLine={false}
                width={150}
              />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                  fontSize: 12,
                  boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                  padding: "8px 12px",
                }}
                labelClassName="font-semibold text-foreground text-xs mb-1"
                itemStyle={{ padding: "2px 0" }}
                cursor={{ fill: "hsl(var(--muted-foreground))", opacity: 0.08 }}
                formatter={(value: number) => [fmt(value), metric.label]}
              />
              <Bar
                dataKey="value"
                name={metric.label}
                fill={CHART_COLORS.inbound}
                radius={[0, 4, 4, 0]}
                label={{
                  position: "right",
                  fontSize: 11,
                  fill: "hsl(var(--muted-foreground))",
                  formatter: (value: number) => fmt(value),
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {items.length > TOP_N && (
        <div className="mt-3 text-center">
          <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Ver menos" : `Ver todos (${items.length})`}
          </Button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify types compile**

Run: `npx tsc --noEmit`
Expected: PASS. If `recharts` `label.formatter` typing complains, the `(value: number) => string` form matches recharts 2.12's `LabelProps`. If `Button` `variant="ghost"`/`size="sm"` are rejected, confirm variants in `src/components/Button.tsx` (`ghost` and `sm` exist).

- [ ] **Step 3: Lint**

Run: `npm run lint`
Expected: PASS (no errors in the new file).

- [ ] **Step 4: Commit**

```bash
git add src/modules/common/synthetic-ranking/ranking-chart.tsx
git commit -m "feat(ranking): horizontal bar comparison chart with expand"
```

---

## Task 6: Ranking modal

**Files:**
- Create: `src/modules/common/synthetic-ranking/synthetic-ranking-modal.tsx`

- [ ] **Step 1: Write the file**

```tsx
/**
 * Ranking — modal comparativo do Sintético
 *
 * Dialog largo (6xl) com um gráfico de comparação por tipo de referência.
 * Herda o período da tela; força mode=total; ignora filtro de ramal (ranking
 * é comparação entre todos). PBX = 3 gráficos; CC = 5.
 *
 * @module modules/common/synthetic-ranking/synthetic-ranking-modal
 */

"use client";

import { Dialog, Loading, EmptyState } from "@/components";
import { RANKING_METRICS, NAME_FIELD } from "./ranking-metrics";
import type { ReportType } from "./ranking-metrics";
import { useSyntheticRanking } from "./use-synthetic-ranking";
import { buildRanking } from "./build-ranking";
import { RankingChart } from "./ranking-chart";

interface SyntheticRankingModalProps {
  reportType: ReportType;
  range: { start_date?: string; end_date?: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatPtRange(range: { start_date?: string; end_date?: string }): string {
  const toPt = (iso?: string) => {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-");
    return d && m && y ? `${d}/${m}/${y}` : iso;
  };
  return `${toPt(range.start_date)} – ${toPt(range.end_date)}`;
}

export function SyntheticRankingModal({
  reportType,
  range,
  open,
  onOpenChange,
}: SyntheticRankingModalProps) {
  const { data, error, isLoading } = useSyntheticRanking(reportType, range, open);

  const title = `Ranking — Sintético ${reportType === "pbx" ? "PBX" : "Call Center"}`;
  const metrics = RANKING_METRICS[reportType];
  const nameField = NAME_FIELD[reportType];
  const rows = data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} maxWidth="6xl">
      <div className="space-y-5">
        <p className="text-xs text-muted-foreground">
          Período {formatPtRange(range)} · considera todos os ramais do período.
        </p>

        {error ? (
          <EmptyState
            title="Erro ao carregar o ranking"
            description={error instanceof Error ? error.message : String(error)}
          />
        ) : isLoading ? (
          <div className="py-12">
            <Loading />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="Sem dados no período"
            description="Não há registros sintéticos para o período selecionado."
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {metrics.map((metric) => (
              <RankingChart
                key={metric.key}
                metric={metric}
                items={buildRanking(rows, metric, nameField)}
              />
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify types compile**

Run: `npx tsc --noEmit`
Expected: PASS. If `Loading` or `EmptyState` are NOT exported from the `@/components` barrel, open `src/components/index.ts` to confirm the export names (the sibling view `src/views/QueuesSlaEvolution.tsx` imports `EmptyState`; `Loading` is a catalog component). Adjust the import to the correct exported name if needed.

- [ ] **Step 3: Lint**

Run: `npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/modules/common/synthetic-ranking/synthetic-ranking-modal.tsx
git commit -m "feat(ranking): wide modal with one comparison chart per metric"
```

---

## Task 7: Toolbar button + module barrel

**Files:**
- Create: `src/modules/common/synthetic-ranking/synthetic-ranking-button.tsx`
- Create: `src/modules/common/synthetic-ranking/index.ts`

- [ ] **Step 1: Write the button**

```tsx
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
```

- [ ] **Step 2: Write the barrel**

```tsx
/**
 * Ranking comparativo do Sintético — barrel público.
 * @module modules/common/synthetic-ranking
 */

export { SyntheticRankingButton } from "./synthetic-ranking-button";
export type { ReportType } from "./ranking-metrics";
```

- [ ] **Step 3: Verify types compile + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: PASS. Confirms `Button` `size="icon"` exists (it does — `Button.tsx` size variants include `icon`).

- [ ] **Step 4: Commit**

```bash
git add src/modules/common/synthetic-ranking/synthetic-ranking-button.tsx src/modules/common/synthetic-ranking/index.ts
git commit -m "feat(ranking): toolbar button + module barrel"
```

---

## Task 8: Wire into the PBX Sintético view

**Files:**
- Modify: `src/views/PbxRelatorioSintetico.tsx`

- [ ] **Step 1: Add the import**

Add to the import block (after the existing `ActionBar` import near line 23):

```tsx
import { SyntheticRankingButton } from "@/modules/common/synthetic-ranking";
```

- [ ] **Step 2: Inject the button into the ActionBar**

In the `<ActionBar>` (currently `DateRangePicker` → `Button "Baixar"` → `PbxReportFilters`), insert the ranking button **between** the `DateRangePicker` and the "Baixar" `Button`. The resulting `ActionBar` must read exactly:

```tsx
          <ActionBar>
            <DateRangePicker
              value={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
              onValueChange={(range) => applyFilters(range)}
            />
            <SyntheticRankingButton
              reportType="pbx"
              range={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
            />
            <Button variant="outline" size="md" onClick={handleDownload}>
              Baixar
            </Button>
            <PbxReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="synthetic"
            />
          </ActionBar>
```

- [ ] **Step 3: Verify types compile + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/views/PbxRelatorioSintetico.tsx
git commit -m "feat(ranking): add ranking button to PBX synthetic report"
```

---

## Task 9: Wire into the Call Center Sintético view

**Files:**
- Modify: `src/views/CallCenterRelatorioSintetico.tsx`

- [ ] **Step 1: Add the import**

Add to the import block (after the existing `ActionBar` import near line 20):

```tsx
import { SyntheticRankingButton } from "@/modules/common/synthetic-ranking";
```

- [ ] **Step 2: Inject the button into the ActionBar**

Insert the ranking button between the `DateRangePicker` and the "Baixar" `Button`. The resulting `ActionBar` must read exactly:

```tsx
          <ActionBar>
            <DateRangePicker
              value={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
              onValueChange={(range) => applyFilters(range)}
            />
            <SyntheticRankingButton
              reportType="cc"
              range={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
            />
            <Button variant="outline" size="md" onClick={handleDownload}>
              Baixar
            </Button>
            <CcReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="synthetic"
            />
          </ActionBar>
```

- [ ] **Step 3: Verify types compile + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/views/CallCenterRelatorioSintetico.tsx
git commit -m "feat(ranking): add ranking button to CC synthetic report"
```

---

## Task 10: Build + Playwright homologation

**Files:** none (verification only).

- [ ] **Step 1: Production build sanity**

Run: `npm run build`
Expected: build succeeds with no type errors.

- [ ] **Step 2: Homologate PBX ranking (Playwright MCP)**

Use the Playwright MCP tools against the running dev app (accessed via `http://localhost:88` — never `:3000`, per CLAUDE.md cookie rule). Steps:

1. `browser_navigate` → `http://localhost:88/pbx/reports/synthetic` (log in if redirected).
2. Confirm the date range is populated (default range); if empty, set a range with data via the DateRangePicker.
3. `browser_click` the chart-icon button (aria-label "Ranking comparativo").
4. `browser_snapshot` → assert the dialog "Ranking — Sintético PBX" is open and shows exactly **3** chart headers: "Chamadas", "Tempo falado", "TMA".
5. Pick one ramal visible in both the table and the "Chamadas" chart; assert the chart value matches the table's "Total" for that ramal (same period).
6. `browser_click` "Ver todos (N)" on one chart → assert more bars render and the area scrolls.
7. `browser_take_screenshot` for the record.

Expected: 3 charts, values match the table, expand works.

- [ ] **Step 3: Homologate CC ranking (Playwright MCP)**

1. `browser_navigate` → `http://localhost:88/call-center/reports/synthetic`.
2. Click the ranking button.
3. `browser_snapshot` → assert dialog "Ranking — Sintético Call Center" shows exactly **5** chart headers: "Chamadas", "Tempo falado", "TMA", "Produtividade", "TMO".
4. Assert "Produtividade" bars render as `%` and "TMO"/"TMA" as durations (`mm:ss`/`hh:mm:ss`). Ranking is a NEUTRAL comparison (highest value at top) — there is no "menor é melhor"/best-worst label.
5. Cross-check one ramal's "Chamadas" value against the table "Total".
6. `browser_take_screenshot`.

Expected: 5 charts, correct formats, value parity with the table.

- [ ] **Step 4: Empty-state check**

Set the date range to a period with no data; open the modal; assert the "Sem dados no período" empty state renders (no chart errors in `browser_console_messages`).

- [ ] **Step 5: Final commit (docs/screenshots, if any)**

```bash
git add -A
git commit -m "test(ranking): playwright homologation of synthetic ranking modal"
```

---

## Self-Review Notes (author)

- **Spec coverage:** entry button (Tasks 7-9) · wide modal grid (Task 6) · horizontal bars top-5 + expand (Task 5) · PBX 3 / CC 5 metric catalog (Task 1) · frontend-only via existing endpoint `mode=total&limit=10000` (Task 4) · direction-aware + exclude-zero averages (Tasks 1-2) · formatters reuse `sec2time` (Task 3) · empty/error states + z-index handled by Dialog (Task 6/10). All §-items in the spec map to a task.
- **Deferred spec §9 decisions (confirm before/at execution):** (a) "Melhores ⇄ Piores" toggle — **NOT included** in this plan (kept scope tight; `buildRanking` direction already surfaces the leaders; adding a global flip is a small follow-up). (b) Top-N default = **5** with "Ver todos" — included.
- **Does not herit `type`/`extension` filter** — the hook sends only `mode=total` + period (Task 4), per spec §5.
- **Demo/presentation mode:** the modal reuses `getSynthetic` (already wrapped in `withPresentation`), so demo mode serves whatever the existing report dataset handler returns for `mode=total` — possibly fewer rows than `limit=10000`. Acceptable; perfecting a dedicated presentation handler is out of scope.
- **Risk to verify during execution:** that `?limit=10000` is not capped server-side by `Controller::paginationParam` (Task 10 build/homologation will reveal truncation if present — if so, the fix is a 1-line cap raise in the PHP controllers, or paginate-and-concat in the hook).
