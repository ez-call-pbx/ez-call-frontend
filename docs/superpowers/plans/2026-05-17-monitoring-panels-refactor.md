# Monitoring Panels Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refatorar os 4 painéis de monitoramento do EzCall v2 para paridade visual e estrutural com o `ez-call-front` em produção (Dashboard real em `/monitoring`, Agentes em DataTable, filtros via FilterDrawer, KPI strips, empty state em Filas, grid denso em Ramais).

**Architecture:** Não-destrutivo sobre a infra existente. Preservamos `MonitoringShell`, `use-monitoring.ts`, mock WS, tipos, `_shared/{live-timer,status-utils,connection-indicator,multi-select-standalone}.tsx`, `AgentProfileSheet`, `QueueCard`. Refazemos `panel-header`, painéis principais, e adicionamos shared (KpiStrip, OptionsButton, RealtimeLineChart) + dashboard panel novo. Reutilizamos componentes catalogados (`FilterDrawer`, `SlideOver`, `Switch standalone`, `KpiCard`, `DataTable`) — zero novo primitivo.

**Tech Stack:** Next.js 14 App Router · TypeScript strict · Tailwind · shadcn/ui · Recharts 2.12 (já instalado) · SWR · WebSocket nativo · React Hook Form (não usado nos filtros — Switch standalone via `forceStandalone`).

**Spec:** `docs/superpowers/specs/2026-05-17-monitoring-panels-refactor-design.md`

**Branch:** master (sem worktree, sem commits automáticos — usuário commitará ao final de cada fase).

---

## File Structure

### Criar
- `src/modules/monitoring/_shared/kpi-strip.tsx` — wrap horizontal de N `KpiCard`
- `src/modules/monitoring/_shared/options-button.tsx` — botão hambúrguer com badge de count
- `src/modules/monitoring/_shared/realtime-buffer.ts` — hook puro `useRealtimeBuffer(sample, size=10, interval=1000)`
- `src/modules/monitoring/dashboard/dashboard-panel.tsx` — orquestrador da rota raiz
- `src/modules/monitoring/dashboard/dashboard-options-sheet.tsx` — FilterDrawer wrapper para Dashboard
- `src/modules/monitoring/dashboard/section.tsx` — bloco "Projetos" ou "Departamentos" (KPIs + MultiSelect + Chart)
- `src/modules/monitoring/dashboard/realtime-line-chart.tsx` — Recharts LineChart consumindo buffer
- `src/modules/monitoring/dashboard/derive-counts.ts` — funções puras `countByStatus(panel, statusId, filterKeys)`
- `src/modules/monitoring/agents/agent-table.tsx` — DataTable com 8 colunas
- `src/modules/monitoring/agents/agent-options-sheet.tsx` — FilterDrawer wrapper para Agentes
- `src/modules/monitoring/agents/agent-kpi-derive.ts` — funções puras de contagem dos 5 KPIs
- `src/modules/monitoring/queues/queues-empty-state.tsx` — prompt central + CTA
- `src/modules/monitoring/queues/queue-options-sheet.tsx` — FilterDrawer wrapper para Filas
- `src/modules/monitoring/extensions/extension-card-compact.tsx` — card denso para grid 5-col
- `src/modules/monitoring/extensions/extension-options-sheet.tsx` — FilterDrawer wrapper para Ramais
- `src/modules/monitoring/extensions/extension-kpi-derive.ts` — funções puras de contagem dos 4 KPIs

### Modificar
- `src/modules/monitoring/_shared/panel-header.tsx` — simplificação (remove slot filters inline; adiciona slot kpi + slot trailing)
- `src/modules/monitoring/agents/agents-panel.tsx` — usa KpiStrip + AgentTable + OptionsButton
- `src/modules/monitoring/queues/queues-panel.tsx` — usa KpiStrip + EmptyState + OptionsButton
- `src/modules/monitoring/extensions/extensions-panel.tsx` — usa KpiStrip + ExtensionCardCompact + OptionsButton
- `src/app/(protected)/monitoring/page.tsx` — remove redirect, renderiza `<DashboardPanel />`
- `src/components/MonitoringShell.tsx` — remove entry "Overview" se houver

### Deletar
- `src/app/(protected)/monitoring/overview/page.tsx`
- `src/modules/monitoring/overview/overview-panel.tsx`
- `src/modules/monitoring/overview/` (pasta inteira se ficar vazia)
- `src/modules/monitoring/agents/agent-filters.tsx` (substituído por sheet)

### Atualizar AGENTS.md
- Substituir seção "Painéis de Monitoramento" pela nova estrutura

---

## Modelo de Implementer por Fase

| Fase | Modelo recomendado | Justificativa |
|---|---|---|
| 0 — Audit | sonnet | Leitura/diagnóstico, não escreve código |
| 1 — Shared | haiku | Mecânico: wrappers sobre componentes catalogados |
| 2 — PanelHeader refactor | haiku | Edição focada em 1 arquivo |
| 3 — Dashboard | sonnet | Composição mais elaborada com chart |
| 4 — Agentes (DataTable) | sonnet | Múltiplos arquivos + integração SWR + LiveTimer |
| 5 — Filas | haiku | Empty state + drawer simples |
| 6 — Ramais | haiku | Card compacto + grouping |
| 7 — Cleanup | haiku | Deleção + AGENTS.md |

---

## Phase 0 — Audit & Setup

### Task 0.1: Confirmar estado atual e branch

**Files:** nenhum (read-only)

- [ ] **Step 1: Verificar branch e working tree**

Run:
```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
git status
git branch --show-current
```
Expected: branch `master`, uncommitted changes ok (não criar commits — usuário faz).

- [ ] **Step 2: Confirmar dev server está up**

Run: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000`
Expected: `200` ou `307`. Se não, parar e avisar usuário.

- [ ] **Step 3: Baseline TypeScript**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | tail -20`
Expected: zero erros (estado de partida limpo). Se houver erros pré-existentes, anotar antes de prosseguir.

---

## Phase 1 — Shared Components

### Task 1.1: KpiStrip

**Files:**
- Create: `src/modules/monitoring/_shared/kpi-strip.tsx`

- [ ] **Step 1: Implementar `KpiStrip`**

```tsx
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
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Verificar TypeScript**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "kpi-strip\|KpiStrip" || echo OK`
Expected: `OK`.

### Task 1.2: OptionsButton

**Files:**
- Create: `src/modules/monitoring/_shared/options-button.tsx`

- [ ] **Step 1: Implementar `OptionsButton`**

```tsx
/**
 * OptionsButton
 *
 * Botão hambúrguer para abrir o drawer de opções de monitoramento.
 * Renderiza badge com contagem de filtros ativos quando > 0.
 *
 * @module modules/monitoring/_shared/options-button
 */

"use client";

import { Menu } from "lucide-react";
import { Button } from "@/components/Button";
import { Badge } from "@/components/Badge";
import { Tooltip } from "@/components/Tooltip";

interface OptionsButtonProps {
  onClick: () => void;
  activeFiltersCount?: number;
}

export function OptionsButton({ onClick, activeFiltersCount = 0 }: OptionsButtonProps) {
  return (
    <Tooltip
      content={
        activeFiltersCount > 0
          ? `${activeFiltersCount} filtro(s) ativo(s)`
          : "Opções do monitoramento"
      }
    >
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={onClick}
        className="relative"
        aria-label="Opções do monitoramento"
      >
        <Menu size={18} />
        {activeFiltersCount > 0 && (
          <Badge
            variant="destructive"
            className="ml-1 h-5 min-w-5 px-1.5 text-[10px]"
            type="quantity"
            position="top-right"
          >
            {activeFiltersCount}
          </Badge>
        )}
      </Button>
    </Tooltip>
  );
}
```

- [ ] **Step 2: Verificar TypeScript**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "options-button\|OptionsButton" || echo OK`
Expected: `OK`.

### Task 1.3: realtime-buffer hook

**Files:**
- Create: `src/modules/monitoring/_shared/realtime-buffer.ts`

- [ ] **Step 1: Implementar hook**

```ts
/**
 * useRealtimeBuffer
 *
 * Mantém buffer rolante de amostras tickadas a cada `interval` ms.
 * Replica a estratégia do ez-call-front (10 snapshots @ 1s) para alimentar
 * line charts sem séries históricas do servidor.
 *
 * @module modules/monitoring/_shared/realtime-buffer
 */

"use client";

import { useEffect, useRef, useState } from "react";

export interface BufferEntry<T> {
  t: string;
  sample: T;
}

function nowLabel(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function useRealtimeBuffer<T>(
  sampleFn: () => T,
  size = 10,
  interval = 1000,
): BufferEntry<T>[] {
  const [buffer, setBuffer] = useState<BufferEntry<T>[]>([]);
  const sampleRef = useRef(sampleFn);
  sampleRef.current = sampleFn;

  useEffect(() => {
    const tick = setInterval(() => {
      setBuffer((b) => {
        const next: BufferEntry<T> = { t: nowLabel(), sample: sampleRef.current() };
        const out = [...b, next];
        return out.length > size ? out.slice(-size) : out;
      });
    }, interval);
    return () => clearInterval(tick);
  }, [size, interval]);

  return buffer;
}
```

- [ ] **Step 2: Verificar TypeScript**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "realtime-buffer" || echo OK`
Expected: `OK`.

---

## Phase 2 — Panel Header Simplification

### Task 2.1: Simplificar `panel-header.tsx`

**Files:**
- Modify: `src/modules/monitoring/_shared/panel-header.tsx`

- [ ] **Step 1: Reler o arquivo atual** (entender quais paineis o consomem)

Run: `grep -rn "PanelHeader\b" /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/src/modules/monitoring/`
Expected: listagem de consumidores em agents/queues/extensions/overview.

- [ ] **Step 2: Reescrever para 3 slots**

```tsx
/**
 * PanelHeader
 *
 * Cabeçalho sticky dos painéis de monitoramento. Layout horizontal:
 *  - esquerda: título + ConnectionIndicator + lastUpdate
 *  - centro: slot livre (geralmente KpiStrip)
 *  - direita: slot trailing (geralmente OptionsButton)
 *
 * NÃO contém mais filtros inline — esses migraram para FilterDrawer/Sheet.
 *
 * @module modules/monitoring/_shared/panel-header
 */

"use client";

import type { ReactNode } from "react";
import { ConnectionIndicator } from "./connection-indicator";
import type { ConnectionStatus } from "@/hooks/use-monitoring";

interface PanelHeaderProps {
  title: string;
  connectionStatus: ConnectionStatus;
  lastUpdate?: Date;
  /** KPI strip ou outro conteúdo central (opcional). */
  kpi?: ReactNode;
  /** Botão de opções/hambúrguer ou outras ações à direita. */
  trailing?: ReactNode;
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function PanelHeader({
  title,
  connectionStatus,
  lastUpdate,
  kpi,
  trailing,
}: PanelHeaderProps) {
  return (
    <div className="sticky top-0 z-20 -mx-6 px-6 py-4 bg-background/95 backdrop-blur border-b border-border">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <ConnectionIndicator status={connectionStatus} />
          <h1 className="text-lg font-semibold text-foreground truncate">
            {title}
          </h1>
          {lastUpdate && (
            <span className="text-xs text-muted-foreground hidden md:inline">
              atualizado às {formatTime(lastUpdate)}
            </span>
          )}
        </div>
        {trailing && <div className="flex-shrink-0">{trailing}</div>}
      </div>
      {kpi && <div className="mt-4">{kpi}</div>}
    </div>
  );
}
```

- [ ] **Step 3: Verificar TS e consumidores**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | tail -20`
Expected: erros somente onde Phase 4/5/6 ainda vão tocar (consumidores atuais passam props como `summary` ou `filters` que deixaram de existir). Anotar erros para corrigir nas próximas fases.

> **Nota para o implementer:** Não corrigir os consumidores aqui — eles serão reescritos nas fases 4/5/6. Se o build do dev server ficar quebrado, é esperado e será resolvido até o fim da fase 6.

---

## Phase 3 — Dashboard novo (`/monitoring`)

### Task 3.1: Funções puras `derive-counts`

**Files:**
- Create: `src/modules/monitoring/dashboard/derive-counts.ts`

- [ ] **Step 1: Implementar funções puras**

```ts
/**
 * derive-counts
 *
 * Funções puras de derivação para o Dashboard de Monitoramento.
 * Recebem o estado WS bruto e retornam contagens por status, com filtro
 * opcional por grupo (projeto ou departamento).
 *
 * Mapeamento de status_id (Asterisk):
 *   "1" / "0" — idle / not registered → Indisponível
 *   "4" — Originando (saída)
 *   "5" — Recebendo (entrada)
 *   "6" — Em ligação (estabelecida)
 *   outros → Indisponível
 *
 * @module modules/monitoring/dashboard/derive-counts
 */

import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export type CountKey = "originando" | "recebendo" | "emLigacao" | "indisponivel";

export interface CountSample {
  originando: number;
  recebendo: number;
  emLigacao: number;
  indisponivel: number;
}

export function countByStatus(
  panel: MonitoringPanelState,
  extensionFilter?: Set<string>,
): CountSample {
  const out: CountSample = {
    originando: 0,
    recebendo: 0,
    emLigacao: 0,
    indisponivel: 0,
  };
  const entries = Object.entries(panel.extensionsStatus);
  for (const [ext, status] of entries) {
    if (extensionFilter && !extensionFilter.has(ext)) continue;
    switch (status) {
      case "4":
        out.originando += 1;
        break;
      case "5":
        out.recebendo += 1;
        break;
      case "6":
        out.emLigacao += 1;
        break;
      default:
        out.indisponivel += 1;
    }
  }
  return out;
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "derive-counts" || echo OK`
Expected: `OK`.

### Task 3.2: `RealtimeLineChart`

**Files:**
- Create: `src/modules/monitoring/dashboard/realtime-line-chart.tsx`

- [ ] **Step 1: Implementar chart**

```tsx
/**
 * RealtimeLineChart
 *
 * Line chart Recharts com 4 séries (Originando, Em Ligação, Recebendo,
 * Indisponível). Consome buffer rolante de amostras geradas a cada 1s
 * (ver `useRealtimeBuffer`). Sem animação para evitar jank.
 *
 * @module modules/monitoring/dashboard/realtime-line-chart
 */

"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { BufferEntry } from "../_shared/realtime-buffer";
import type { CountSample } from "./derive-counts";

interface RealtimeLineChartProps {
  buffer: BufferEntry<CountSample>[];
  height?: number;
}

export function RealtimeLineChart({ buffer, height = 240 }: RealtimeLineChartProps) {
  const data = buffer.map((b) => ({
    t: b.t,
    originando: b.sample.originando,
    recebendo: b.sample.recebendo,
    emLigacao: b.sample.emLigacao,
    indisponivel: b.sample.indisponivel,
  }));

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground rounded-md border border-dashed border-border"
        style={{ height }}
      >
        Aguardando dados em tempo real…
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="1 4"
          stroke="hsl(var(--border))"
          vertical={false}
          opacity={0.5}
        />
        <XAxis
          dataKey="t"
          tick={{ fontSize: 11, style: { fill: "hsl(var(--muted-foreground))" } }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, style: { fill: "hsl(var(--muted-foreground))" } }}
          tickLine={false}
          axisLine={false}
          width={28}
          allowDecimals={false}
        />
        <Tooltip
          contentStyle={{
            background: "hsl(var(--popover))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} iconType="circle" iconSize={8} />
        <Line
          type="monotone"
          dataKey="originando"
          name="Originando"
          stroke={CHART_COLORS.warning}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="emLigacao"
          name="Em ligação"
          stroke={CHART_COLORS.success}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="recebendo"
          name="Recebendo"
          stroke={CHART_COLORS.inbound}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="indisponivel"
          name="Indisponível"
          stroke={CHART_COLORS.danger}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "realtime-line-chart" || echo OK`
Expected: `OK`.

### Task 3.3: `DashboardSection`

**Files:**
- Create: `src/modules/monitoring/dashboard/section.tsx`

- [ ] **Step 1: Implementar section**

```tsx
/**
 * DashboardSection
 *
 * Bloco "Projetos" ou "Departamentos" do Dashboard de Monitoramento.
 * Composto por KpiStrip (4 cards) + MultiSelect de grupos + RealtimeLineChart.
 *
 * @module modules/monitoring/dashboard/section
 */

"use client";

import { Activity, PhoneCall, PhoneIncoming, PhoneOff } from "lucide-react";
import { KpiStrip } from "../_shared/kpi-strip";
import { MultiSelectStandalone } from "../_shared/multi-select-standalone";
import { RealtimeLineChart } from "./realtime-line-chart";
import type { BufferEntry } from "../_shared/realtime-buffer";
import type { CountSample } from "./derive-counts";

interface DashboardSectionProps {
  title: string;
  options: { value: string; label: string }[];
  selected: string[];
  onSelectedChange: (values: string[]) => void;
  current: CountSample;
  buffer: BufferEntry<CountSample>[];
}

export function DashboardSection({
  title,
  options,
  selected,
  onSelectedChange,
  current,
  buffer,
}: DashboardSectionProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground tracking-tight uppercase">
          {title}
        </h2>
        <div className="w-72">
          <MultiSelectStandalone
            options={options}
            value={selected}
            onChange={onSelectedChange}
            placeholder={`${options.length} ${title.toLowerCase()}…`}
          />
        </div>
      </div>

      <KpiStrip
        items={[
          { label: "Originando", value: current.originando, tone: "amber", icon: PhoneCall },
          { label: "Em ligação", value: current.emLigacao, tone: "emerald", icon: Activity },
          { label: "Recebendo", value: current.recebendo, tone: "sky", icon: PhoneIncoming },
          { label: "Indisponível", value: current.indisponivel, tone: "rose", icon: PhoneOff },
        ]}
      />

      <div className="rounded-xl border border-border bg-card p-4">
        <RealtimeLineChart buffer={buffer} />
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "dashboard/section" || echo OK`
Expected: `OK`.

### Task 3.4: `DashboardOptionsSheet`

**Files:**
- Create: `src/modules/monitoring/dashboard/dashboard-options-sheet.tsx`

- [ ] **Step 1: Implementar drawer**

```tsx
/**
 * DashboardOptionsSheet
 *
 * SlideOver com opções do Dashboard de Monitoramento:
 *  - toggles "Projetos" e "Departamentos" (visibilidade das sections)
 *  - persistência dos estados via callbacks (controlled)
 *
 * Usa SlideOver direto (não FilterDrawer) porque não há aplicar/limpar —
 * mudanças tomam efeito imediato.
 *
 * @module modules/monitoring/dashboard/dashboard-options-sheet
 */

"use client";

import SlideOver from "@/components/SlideOver";
import { Switch } from "@/components/Form/Fields/Switch";

interface DashboardOptionsSheetProps {
  open: boolean;
  onClose: () => void;
  showProjects: boolean;
  showDepartments: boolean;
  onShowProjectsChange: (v: boolean) => void;
  onShowDepartmentsChange: (v: boolean) => void;
}

export function DashboardOptionsSheet({
  open,
  onClose,
  showProjects,
  showDepartments,
  onShowProjectsChange,
  onShowDepartmentsChange,
}: DashboardOptionsSheetProps) {
  return (
    <SlideOver
      isOpen={open}
      onClose={onClose}
      title="Opções do Monitoramento"
      subtitle="Dashboard"
      width="md"
    >
      <div className="space-y-6">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Exibir
          </p>
          <Switch
            name="showProjects"
            label="Projetos"
            checked={showProjects}
            onCheckedChange={onShowProjectsChange}
            forceStandalone
          />
          <Switch
            name="showDepartments"
            label="Departamentos"
            checked={showDepartments}
            onCheckedChange={onShowDepartmentsChange}
            forceStandalone
          />
        </div>
      </div>
    </SlideOver>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "dashboard-options-sheet" || echo OK`
Expected: `OK`.

### Task 3.5: `DashboardPanel`

**Files:**
- Create: `src/modules/monitoring/dashboard/dashboard-panel.tsx`

- [ ] **Step 1: Implementar orquestrador**

```tsx
/**
 * DashboardPanel
 *
 * Página raiz `/monitoring`. Dashboard com 2 sections (Projetos / Departamentos),
 * cada uma com 4 KPIs + MultiSelect + Recharts line chart acumulando 10 amostras
 * a 1s. Toggles para esconder qualquer das sections.
 *
 * @module modules/monitoring/dashboard/dashboard-panel
 */

"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/api/base";
import { PanelHeader } from "../_shared/panel-header";
import { OptionsButton } from "../_shared/options-button";
import { useRealtimeBuffer } from "../_shared/realtime-buffer";
import { DashboardSection } from "./section";
import { DashboardOptionsSheet } from "./dashboard-options-sheet";
import { countByStatus } from "./derive-counts";

interface FlatOption { value: string; label: string }
interface AgentActiveRow {
  extension: string;
  project_id?: number | string | null;
  project_name?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
}

export function DashboardPanel() {
  const panel = useMonitoringPanel();

  const { data: projects = [] } = useSWR<FlatOption[]>(
    "/projects/list",
    swrFetcher,
  );
  const { data: departments = [] } = useSWR<FlatOption[]>(
    "/departments/list",
    swrFetcher,
  );
  const { data: agentsActive = [] } = useSWR<AgentActiveRow[]>(
    "/panel/agents/active",
    swrFetcher,
  );

  const [showProjects, setShowProjects] = useState(true);
  const [showDepartments, setShowDepartments] = useState(true);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);

  // Constrói índice extension → project_id / department_id a partir do /panel/agents/active
  const extByProject = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of agentsActive) {
      if (!a.project_id) continue;
      const key = String(a.project_id);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(a.extension);
    }
    return map;
  }, [agentsActive]);

  const extByDepartment = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of agentsActive) {
      if (!a.department_id) continue;
      const key = String(a.department_id);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(a.extension);
    }
    return map;
  }, [agentsActive]);

  // Filter sets — undefined = "todos" (sem filtro)
  const projectsFilterSet = useMemo(() => {
    if (selectedProjects.length === 0) return undefined;
    const s = new Set<string>();
    for (const k of selectedProjects) extByProject.get(k)?.forEach((e) => s.add(e));
    return s;
  }, [selectedProjects, extByProject]);

  const departmentsFilterSet = useMemo(() => {
    if (selectedDepartments.length === 0) return undefined;
    const s = new Set<string>();
    for (const k of selectedDepartments) extByDepartment.get(k)?.forEach((e) => s.add(e));
    return s;
  }, [selectedDepartments, extByDepartment]);

  const currentProjects = countByStatus(panel, projectsFilterSet);
  const currentDepartments = countByStatus(panel, departmentsFilterSet);

  const bufferProjects = useRealtimeBuffer(() => countByStatus(panel, projectsFilterSet), 10, 1000);
  const bufferDepartments = useRealtimeBuffer(() => countByStatus(panel, departmentsFilterSet), 10, 1000);

  return (
    <div className="px-6 pb-10">
      <PanelHeader
        title="Dashboard de Monitoramento"
        connectionStatus={panel.connectionStatus}
        lastUpdate={panel.lastUpdate}
        trailing={<OptionsButton onClick={() => setOptionsOpen(true)} />}
      />

      <div className="mt-6 space-y-10">
        {showProjects && (
          <DashboardSection
            title="Projetos"
            options={projects}
            selected={selectedProjects}
            onSelectedChange={setSelectedProjects}
            current={currentProjects}
            buffer={bufferProjects}
          />
        )}
        {showDepartments && (
          <DashboardSection
            title="Departamentos"
            options={departments}
            selected={selectedDepartments}
            onSelectedChange={setSelectedDepartments}
            current={currentDepartments}
            buffer={bufferDepartments}
          />
        )}
        {!showProjects && !showDepartments && (
          <div className="rounded-md border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            Habilite ao menos uma section nas opções (botão à direita).
          </div>
        )}
      </div>

      <DashboardOptionsSheet
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        showProjects={showProjects}
        showDepartments={showDepartments}
        onShowProjectsChange={setShowProjects}
        onShowDepartmentsChange={setShowDepartments}
      />
    </div>
  );
}
```

- [ ] **Step 2: Atualizar a rota raiz `/monitoring`**

Modify: `src/app/(protected)/monitoring/page.tsx` — substituir TODO o conteúdo por:

```tsx
/**
 * /monitoring — Dashboard de Monitoramento (em tempo real)
 *
 * @module app/(protected)/monitoring/page
 */

import { DashboardPanel } from "@/modules/monitoring/dashboard/dashboard-panel";

export const dynamic = "force-dynamic";

export default function MonitoringDashboardPage() {
  return <DashboardPanel />;
}
```

- [ ] **Step 3: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | tail -10`
Expected: erros remanescentes apenas nos painéis ainda não refeitos (agents/queues/extensions consumindo PanelHeader com props antigas).

- [ ] **Step 4: Smoke visual**

Abrir `http://localhost:3000/monitoring` em browser. Esperado:
- Header com título "Dashboard de Monitoramento" + indicador de conexão + botão hambúrguer
- Section "Projetos" com 4 KPI cards (zerados ou com valores reais dependendo do modo apresentação) + MultiSelect + box do chart
- Section "Departamentos" idem
- Após 1-2s, primeira amostra aparece no chart; após 10s, buffer cheio

---

## Phase 4 — Agentes (DataTable)

### Task 4.1: `agent-kpi-derive`

**Files:**
- Create: `src/modules/monitoring/agents/agent-kpi-derive.ts`

- [ ] **Step 1: Implementar funções puras**

```ts
/**
 * agent-kpi-derive
 *
 * Funções puras para os 5 KPIs do painel de Agentes:
 *  - Operadores (total logados)
 *  - Ociosos (idle ≥ threshold)
 *  - Em Pausa (eventStatus com pausa ativa)
 *  - Discando (status_id "4")
 *  - Em Ligação (status_id "5" ou "6")
 *
 * @module modules/monitoring/agents/agent-kpi-derive
 */

import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export interface AgentKpiCounts {
  operadores: number;
  ociosos: number;
  emPausa: number;
  discando: number;
  emLigacao: number;
}

export function deriveAgentKpis(
  panel: MonitoringPanelState,
  idleMinThreshold = 3,
): AgentKpiCounts {
  const operadores = panel.loggedExtensions.length;

  const idleThresholdSec = idleMinThreshold * 60;
  let ociosos = 0;
  for (const v of Object.values(panel.idlesAgents)) {
    if (typeof v === "number" && v >= idleThresholdSec) ociosos += 1;
  }

  let emPausa = 0;
  for (const ev of Object.values(panel.eventStatus)) {
    if (ev && ev.status !== "LOCKED") emPausa += 1;
  }

  let discando = 0;
  let emLigacao = 0;
  for (const status of Object.values(panel.extensionsStatus)) {
    if (status === "4") discando += 1;
    else if (status === "5" || status === "6") emLigacao += 1;
  }

  return { operadores, ociosos, emPausa, discando, emLigacao };
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "agent-kpi-derive" || echo OK`
Expected: `OK`.

### Task 4.2: `AgentTable`

**Files:**
- Create: `src/modules/monitoring/agents/agent-table.tsx`

- [ ] **Step 1: Implementar tabela**

```tsx
/**
 * AgentTable
 *
 * Tabela densa do painel de Agentes — espelha colunas do ez-call-front:
 *  Nome · Projeto · Turno · Ramal · DND · Status · Tempo · Número
 *
 * Clique na linha abre o `AgentProfileSheet` (preservado da implementação anterior).
 *
 * @module modules/monitoring/agents/agent-table
 */

"use client";

import { DataTable } from "@/components";
import { AgentStatusBadge } from "./agent-status-badge";
import { useLiveTimer } from "../_shared/live-timer-context";
import { deriveAgentStatus } from "./agent-utils";
import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export interface AgentRow {
  extension: string;
  name: string;
  project_name?: string;
  shift?: string;
  startedAt?: number;
  callerNumber?: string;
}

interface AgentTableProps {
  rows: AgentRow[];
  panel: MonitoringPanelState;
  onSelectRow: (extension: string) => void;
}

function formatDuration(ms: number): string {
  if (ms <= 0) return "—";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function AgentTable({ rows, panel, onSelectRow }: AgentTableProps) {
  const now = useLiveTimer();

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          <DataTable.HeaderCell>Projeto</DataTable.HeaderCell>
          <DataTable.HeaderCell>Turno</DataTable.HeaderCell>
          <DataTable.HeaderCell>Ramal</DataTable.HeaderCell>
          <DataTable.HeaderCell>DND</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Tempo</DataTable.HeaderCell>
          <DataTable.HeaderCell>Número</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {rows.map((row) => {
          const derived = deriveAgentStatus(row.extension, panel);
          const dnd = panel.extensionsDnd.includes(Number(row.extension));
          const tempo = row.startedAt ? formatDuration(now - row.startedAt) : "—";
          return (
            <DataTable.Row
              key={row.extension}
              onClick={() => onSelectRow(row.extension)}
              className="cursor-pointer hover:bg-muted/40"
            >
              <DataTable.Cell>{row.name}</DataTable.Cell>
              <DataTable.Cell>{row.project_name ?? "—"}</DataTable.Cell>
              <DataTable.Cell>{row.shift ?? "—"}</DataTable.Cell>
              <DataTable.Cell className="font-mono">{row.extension}</DataTable.Cell>
              <DataTable.Cell>{dnd ? "Sim" : "—"}</DataTable.Cell>
              <DataTable.Cell>
                <AgentStatusBadge status={derived} />
              </DataTable.Cell>
              <DataTable.Cell align="right" className="font-mono tabular-nums">
                {tempo}
              </DataTable.Cell>
              <DataTable.Cell className="font-mono">
                {row.callerNumber ?? "—"}
              </DataTable.Cell>
            </DataTable.Row>
          );
        })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "agent-table" || echo OK`
Expected: `OK` (ou erro se DataTable.Row não aceita onClick — neste caso, ler `src/components/DataTable.tsx` e adicionar/usar prop existente; se DataTable.Row não suportar, envolver com `<tr role="button">` via children ou ajustar — anotar para revisão).

### Task 4.3: `AgentOptionsSheet`

**Files:**
- Create: `src/modules/monitoring/agents/agent-options-sheet.tsx`

- [ ] **Step 1: Implementar drawer**

```tsx
/**
 * AgentOptionsSheet
 *
 * FilterDrawer para o painel de Agentes. Seções:
 *  - Filtros: Nome/Ramal (busca), Turno, Projetos (multi)
 *  - Status (max 4: Disponivel, Em Pausa, Em Ligação, Ociosos)
 *  - Ociosos (toggle + minutos)
 *  - Filtrar Membros (toggle Mostrar Deslogados)
 *
 * @module modules/monitoring/agents/agent-options-sheet
 */

"use client";

import { Input } from "@/components/Form/Fields/Input";
import { Select } from "@/components/Form/Fields/Select";
import { Switch } from "@/components/Form/Fields/Switch";
import { FilterDrawer } from "@/components/FilterDrawer";
import { MultiSelectStandalone } from "../_shared/multi-select-standalone";

export interface AgentFilters {
  search: string;
  shift: string;
  projectIds: string[];
  statuses: string[];
  idleEnabled: boolean;
  idleMinutes: number;
  showOffline: boolean;
}

export const DEFAULT_AGENT_FILTERS: AgentFilters = {
  search: "",
  shift: "",
  projectIds: [],
  statuses: [],
  idleEnabled: false,
  idleMinutes: 3,
  showOffline: false,
};

interface AgentOptionsSheetProps {
  filters: AgentFilters;
  onChange: (next: AgentFilters) => void;
  onApply: () => void;
  onClear: () => void;
  projects: { value: string; label: string }[];
  activeFiltersCount: number;
}

const SHIFT_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "INTEGRAL", label: "Integral" },
  { value: "MANHA", label: "Manhã" },
  { value: "TARDE", label: "Tarde" },
];

const STATUS_OPTIONS = [
  { value: "disponivel", label: "Disponível" },
  { value: "pausa", label: "Em Pausa" },
  { value: "ligacao", label: "Em Ligação" },
  { value: "ocioso", label: "Ociosos" },
];

export function AgentOptionsSheet({
  filters,
  onChange,
  onApply,
  onClear,
  projects,
  activeFiltersCount,
}: AgentOptionsSheetProps) {
  const upd = <K extends keyof AgentFilters>(key: K, value: AgentFilters[K]) =>
    onChange({ ...filters, [key]: value });

  const toggleStatus = (s: string) => {
    if (filters.statuses.includes(s)) {
      upd("statuses", filters.statuses.filter((x) => x !== s));
    } else if (filters.statuses.length < 4) {
      upd("statuses", [...filters.statuses, s]);
    }
  };

  return (
    <FilterDrawer
      title="Opções do Monitoramento"
      description="Agentes"
      filters={filters as unknown as Record<string, unknown>}
      onApplyFilters={onApply}
      onClearFilters={onClear}
      triggerButtonText="Opções"
      activeFiltersCount={activeFiltersCount}
      width="md"
    >
      <div className="space-y-6">
        <Input
          name="search"
          label="Nome ou Ramal"
          value={filters.search}
          onChange={(e) => upd("search", e.target.value)}
          placeholder="Buscar…"
        />

        <Select
          name="shift"
          label="Turno"
          value={filters.shift}
          onValueChange={(v) => upd("shift", v)}
          options={SHIFT_OPTIONS}
        />

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Projetos</label>
          <MultiSelectStandalone
            options={projects}
            value={filters.projectIds}
            onChange={(v) => upd("projectIds", v)}
            placeholder="Todos os projetos"
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Status (max 4)</p>
          <div className="grid grid-cols-2 gap-2">
            {STATUS_OPTIONS.map((opt) => {
              const checked = filters.statuses.includes(opt.value);
              return (
                <label
                  key={opt.value}
                  className="flex items-center gap-2 text-sm text-foreground cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStatus(opt.value)}
                    className="accent-primary"
                  />
                  {opt.label}
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <Switch
            name="idleEnabled"
            label="Considerar ociosos"
            checked={filters.idleEnabled}
            onCheckedChange={(v) => upd("idleEnabled", v)}
            forceStandalone
          />
          {filters.idleEnabled && (
            <Input
              name="idleMinutes"
              label="Minutos (mín. 3)"
              type="number"
              value={String(filters.idleMinutes)}
              onChange={(e) => upd("idleMinutes", Math.max(3, Number(e.target.value) || 3))}
            />
          )}
        </div>

        <Switch
          name="showOffline"
          label="Mostrar Deslogados"
          checked={filters.showOffline}
          onCheckedChange={(v) => upd("showOffline", v)}
          forceStandalone
        />
      </div>
    </FilterDrawer>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "agent-options-sheet" || echo OK`
Expected: `OK`. Se Select não aceitar `onValueChange` standalone, ajustar para `value`/`onChange` conforme `Form/Fields/Select.tsx`.

### Task 4.4: Reescrever `AgentsPanel`

**Files:**
- Modify: `src/modules/monitoring/agents/agents-panel.tsx` (rewrite completo)

- [ ] **Step 1: Substituir todo o conteúdo**

```tsx
/**
 * AgentsPanel
 *
 * Painel `/monitoring/agentes` — 5 KPIs no header + DataTable densa.
 * Filtros via FilterDrawer (OptionsButton no header).
 *
 * @module modules/monitoring/agents/agents-panel
 */

"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Users, Coffee, Phone, PhoneCall, Activity } from "lucide-react";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/api/base";
import { PanelHeader } from "../_shared/panel-header";
import { KpiStrip } from "../_shared/kpi-strip";
import { OptionsButton } from "../_shared/options-button";
import { LiveTimerProvider } from "../_shared/live-timer-context";
import { AgentTable, type AgentRow } from "./agent-table";
import { AgentProfileSheet } from "./agent-profile-sheet";
import {
  AgentOptionsSheet,
  DEFAULT_AGENT_FILTERS,
  type AgentFilters,
} from "./agent-options-sheet";
import { deriveAgentKpis } from "./agent-kpi-derive";
import { deriveAgentStatus } from "./agent-utils";

interface AgentActiveRow {
  extension: string;
  name: string;
  project_id?: number | string | null;
  project_name?: string | null;
  shift?: string | null;
}

function countActiveFilters(f: AgentFilters): number {
  let n = 0;
  if (f.search) n += 1;
  if (f.shift) n += 1;
  if (f.projectIds.length > 0) n += 1;
  if (f.statuses.length > 0) n += 1;
  if (f.idleEnabled) n += 1;
  if (f.showOffline) n += 1;
  return n;
}

export function AgentsPanel() {
  const panel = useMonitoringPanel();
  const { data: agentsActive = [] } = useSWR<AgentActiveRow[]>(
    "/panel/agents/active",
    swrFetcher,
  );
  const { data: projects = [] } = useSWR<{ value: string; label: string }[]>(
    "/projects/list",
    swrFetcher,
  );

  const [filters, setFilters] = useState<AgentFilters>(DEFAULT_AGENT_FILTERS);
  const [pending, setPending] = useState<AgentFilters>(DEFAULT_AGENT_FILTERS);
  const [selectedExt, setSelectedExt] = useState<string | null>(null);

  const kpis = deriveAgentKpis(panel, filters.idleEnabled ? filters.idleMinutes : 3);

  const rows = useMemo<AgentRow[]>(() => {
    const list = agentsActive.map((a) => {
      const startedAt = readStartedAt(panel, a.extension);
      return {
        extension: a.extension,
        name: a.name,
        project_name: a.project_name ?? undefined,
        shift: a.shift ?? undefined,
        startedAt,
        callerNumber: readCallerNumber(panel, a.extension),
      };
    });

    return list.filter((r) => {
      // Mostrar Deslogados? Por padrão escondemos quem não está logado.
      const isLogged = panel.loggedExtensions.includes(Number(r.extension));
      if (!filters.showOffline && !isLogged) return false;

      // Busca
      if (filters.search) {
        const q = filters.search.toLowerCase();
        if (!r.extension.includes(q) && !r.name.toLowerCase().includes(q)) return false;
      }

      // Turno
      if (filters.shift && r.shift !== filters.shift) return false;

      // Projetos
      if (filters.projectIds.length > 0) {
        const pid = agentsActive.find((a) => a.extension === r.extension)?.project_id;
        if (!pid || !filters.projectIds.includes(String(pid))) return false;
      }

      // Status (deriveAgentStatus retorna AgentStatusAlias; mapeamos)
      if (filters.statuses.length > 0) {
        const s = deriveAgentStatus(r.extension, panel);
        const matches =
          (filters.statuses.includes("disponivel") && s === "disponivel") ||
          (filters.statuses.includes("pausa") &&
            (s === "pausa_produtiva" || s === "pausa_improdutiva")) ||
          (filters.statuses.includes("ligacao") &&
            (s === "emuso" || s === "recebendo" || s === "originando")) ||
          (filters.statuses.includes("ocioso") && s === "ocioso");
        if (!matches) return false;
      }

      return true;
    });
  }, [agentsActive, panel, filters]);

  return (
    <LiveTimerProvider>
      <div className="px-6 pb-10">
        <PanelHeader
          title="Agentes"
          connectionStatus={panel.connectionStatus}
          lastUpdate={panel.lastUpdate}
          kpi={
            <KpiStrip
              items={[
                { label: "Operadores", value: kpis.operadores, tone: "indigo", icon: Users },
                { label: "Ociosos", value: kpis.ociosos, tone: "violet", icon: Coffee },
                { label: "Em Pausa", value: kpis.emPausa, tone: "rose", icon: Coffee },
                { label: "Discando", value: kpis.discando, tone: "amber", icon: PhoneCall },
                { label: "Em Ligação", value: kpis.emLigacao, tone: "emerald", icon: Activity },
              ]}
            />
          }
          trailing={
            <AgentOptionsSheet
              filters={pending}
              onChange={setPending}
              onApply={() => setFilters(pending)}
              onClear={() => {
                setPending(DEFAULT_AGENT_FILTERS);
                setFilters(DEFAULT_AGENT_FILTERS);
              }}
              projects={projects}
              activeFiltersCount={countActiveFilters(filters)}
            />
          }
        />

        <div className="mt-6">
          <AgentTable rows={rows} panel={panel} onSelectRow={setSelectedExt} />
        </div>

        {selectedExt && (
          <AgentProfileSheet
            extension={selectedExt}
            open={!!selectedExt}
            onClose={() => setSelectedExt(null)}
          />
        )}
      </div>
    </LiveTimerProvider>
  );
}

function readStartedAt(panel: ReturnType<typeof useMonitoringPanel>, ext: string): number | undefined {
  const calls = panel.extensionsCalls[ext] as Record<string, { startedAt?: number }> | undefined;
  if (!calls) return undefined;
  for (const v of Object.values(calls)) {
    if (typeof v?.startedAt === "number") return v.startedAt;
  }
  return undefined;
}

function readCallerNumber(panel: ReturnType<typeof useMonitoringPanel>, ext: string): string | undefined {
  const calls = panel.extensionsCalls[ext] as Record<string, { caller?: string; src?: string; dst?: string }> | undefined;
  if (!calls) return undefined;
  for (const v of Object.values(calls)) {
    return v?.caller ?? v?.src ?? v?.dst ?? undefined;
  }
  return undefined;
}
```

> **Nota para o implementer:** Se `AgentOptionsSheet` retornar diretamente o `FilterDrawer` (que já inclui seu próprio botão trigger), o `OptionsButton` é redundante aqui — usar `<AgentOptionsSheet>` como `trailing` substitui o `OptionsButton`. Está assim no código acima. Se decidir manter o `OptionsButton` separado, ajustar `AgentOptionsSheet` para receber `open`/`onClose` externos e usar `SlideOver` direto.

- [ ] **Step 2: Deletar `agent-filters.tsx`**

Run: `rm /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/src/modules/monitoring/agents/agent-filters.tsx`

- [ ] **Step 3: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "agents-panel\|agent-filters" || echo OK`
Expected: `OK`.

- [ ] **Step 4: Smoke visual**

Abrir `http://localhost:3000/monitoring/agentes`. Esperado: 5 KPI cards + tabela densa com 8 colunas + botão "Opções" no header.

---

## Phase 5 — Filas

### Task 5.1: `QueuesEmptyState`

**Files:**
- Create: `src/modules/monitoring/queues/queues-empty-state.tsx`

- [ ] **Step 1: Implementar empty state**

```tsx
/**
 * QueuesEmptyState
 *
 * Prompt central exibido quando nenhuma fila está selecionada. Botão
 * abre o drawer de opções para que o usuário escolha as filas.
 *
 * @module modules/monitoring/queues/queues-empty-state
 */

"use client";

import { ListFilter } from "lucide-react";
import { Button } from "@/components/Button";

interface QueuesEmptyStateProps {
  onOpenOptions: () => void;
}

export function QueuesEmptyState({ onOpenOptions }: QueuesEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
      <p className="text-lg font-medium text-foreground">
        Selecione a(s) fila(s) no menu lateral
      </p>
      <p className="text-sm text-muted-foreground max-w-md">
        Use o botão de opções para escolher quais filas monitorar.
      </p>
      <Button variant="primary" onClick={onOpenOptions}>
        <ListFilter size={16} />
        Abrir opções
      </Button>
    </div>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "queues-empty-state" || echo OK`
Expected: `OK`.

### Task 5.2: `QueueOptionsSheet`

**Files:**
- Create: `src/modules/monitoring/queues/queue-options-sheet.tsx`

- [ ] **Step 1: Implementar drawer**

```tsx
/**
 * QueueOptionsSheet
 *
 * SlideOver de opções do painel de Filas. Mudanças tomam efeito imediato
 * (sem aplicar/limpar como FilterDrawer). Usa SlideOver direto.
 *
 * @module modules/monitoring/queues/queue-options-sheet
 */

"use client";

import SlideOver from "@/components/SlideOver";
import { Switch } from "@/components/Form/Fields/Switch";
import { MultiSelectStandalone } from "../_shared/multi-select-standalone";

export interface QueueFilters {
  queueIds: string[];
  statuses: string[];
  showOfflineMembers: boolean;
  showAgents: boolean;
  showExtensions: boolean;
  idleEnabled: boolean;
}

export const DEFAULT_QUEUE_FILTERS: QueueFilters = {
  queueIds: [],
  statuses: [],
  showOfflineMembers: false,
  showAgents: true,
  showExtensions: true,
  idleEnabled: false,
};

interface QueueOptionsSheetProps {
  open: boolean;
  onClose: () => void;
  filters: QueueFilters;
  onChange: (next: QueueFilters) => void;
  queues: { value: string; label: string }[];
}

const STATUS_OPTIONS = [
  { value: "disponivel", label: "Disponível" },
  { value: "pausa", label: "Em Pausa" },
  { value: "ligacao", label: "Em Ligação" },
  { value: "ocioso", label: "Ociosos" },
];

export function QueueOptionsSheet({
  open,
  onClose,
  filters,
  onChange,
  queues,
}: QueueOptionsSheetProps) {
  const upd = <K extends keyof QueueFilters>(key: K, value: QueueFilters[K]) =>
    onChange({ ...filters, [key]: value });

  const toggleStatus = (s: string) => {
    if (filters.statuses.includes(s)) {
      upd("statuses", filters.statuses.filter((x) => x !== s));
    } else if (filters.statuses.length < 4) {
      upd("statuses", [...filters.statuses, s]);
    }
  };

  return (
    <SlideOver
      isOpen={open}
      onClose={onClose}
      title="Opções do Monitoramento"
      subtitle="Filas"
      width="md"
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Filtrar Filas (até 5)</p>
          <MultiSelectStandalone
            options={queues}
            value={filters.queueIds.slice(0, 5)}
            onChange={(v) => upd("queueIds", v.slice(0, 5))}
            placeholder="Selecione até 5 filas"
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Status (max 4)</p>
          <div className="grid grid-cols-2 gap-2">
            {STATUS_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.statuses.includes(opt.value)}
                  onChange={() => toggleStatus(opt.value)}
                  className="accent-primary"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Filtrar Membros</p>
          <Switch
            name="showOfflineMembers"
            label="Exibir indisponíveis / Offline"
            checked={filters.showOfflineMembers}
            onCheckedChange={(v) => upd("showOfflineMembers", v)}
            forceStandalone
          />
          <Switch
            name="showAgents"
            label="Exibir Agentes"
            checked={filters.showAgents}
            onCheckedChange={(v) => upd("showAgents", v)}
            forceStandalone
          />
          <Switch
            name="showExtensions"
            label="Exibir Ramais"
            checked={filters.showExtensions}
            onCheckedChange={(v) => upd("showExtensions", v)}
            forceStandalone
          />
        </div>

        <Switch
          name="idleEnabled"
          label="Considerar ociosos"
          checked={filters.idleEnabled}
          onCheckedChange={(v) => upd("idleEnabled", v)}
          forceStandalone
        />
      </div>
    </SlideOver>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "queue-options-sheet" || echo OK`
Expected: `OK`.

### Task 5.3: Reescrever `QueuesPanel`

**Files:**
- Modify: `src/modules/monitoring/queues/queues-panel.tsx` (rewrite completo)

- [ ] **Step 1: Substituir todo o conteúdo**

```tsx
/**
 * QueuesPanel
 *
 * Painel `/monitoring/filas` — empty state quando vazio, KpiStrip + grid
 * de QueueCard quando filas selecionadas.
 *
 * @module modules/monitoring/queues/queues-panel
 */

"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Activity, Clock } from "lucide-react";
import { useQueuesMonitoring } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/api/base";
import { PanelHeader } from "../_shared/panel-header";
import { KpiStrip } from "../_shared/kpi-strip";
import { OptionsButton } from "../_shared/options-button";
import { QueuesEmptyState } from "./queues-empty-state";
import { QueueCard } from "./queue-card";
import {
  QueueOptionsSheet,
  DEFAULT_QUEUE_FILTERS,
  type QueueFilters,
} from "./queue-options-sheet";

function countActive(f: QueueFilters): number {
  let n = 0;
  if (f.queueIds.length > 0) n += 1;
  if (f.statuses.length > 0) n += 1;
  if (f.showOfflineMembers) n += 1;
  if (f.idleEnabled) n += 1;
  if (!f.showAgents) n += 1;
  if (!f.showExtensions) n += 1;
  return n;
}

export function QueuesPanel() {
  const state = useQueuesMonitoring();
  const { data: queueOptions = [] } = useSWR<{ value: string; label: string }[]>(
    "/queues/list",
    swrFetcher,
  );

  const [filters, setFilters] = useState<QueueFilters>(DEFAULT_QUEUE_FILTERS);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const selectedQueues = useMemo(() => {
    if (filters.queueIds.length === 0) return [];
    return state.queues.filter((q) => filters.queueIds.includes(q.id));
  }, [state.queues, filters.queueIds]);

  const totalTalking = selectedQueues.reduce(
    (acc, q) => acc + q.members.filter((m) => m.state.toLowerCase().includes("busy")).length,
    0,
  );
  const totalWaiting = selectedQueues.reduce((acc, q) => acc + q.waiting_calls.length, 0);

  return (
    <div className="px-6 pb-10">
      <PanelHeader
        title="Filas"
        connectionStatus={state.connectionStatus}
        kpi={
          filters.queueIds.length > 0 ? (
            <KpiStrip
              items={[
                { label: "Falando", value: totalTalking, tone: "emerald", icon: Activity },
                { label: "Em espera", value: totalWaiting, tone: "amber", icon: Clock },
              ]}
            />
          ) : undefined
        }
        trailing={
          <OptionsButton
            onClick={() => setOptionsOpen(true)}
            activeFiltersCount={countActive(filters)}
          />
        }
      />

      <div className="mt-6">
        {filters.queueIds.length === 0 ? (
          <QueuesEmptyState onOpenOptions={() => setOptionsOpen(true)} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {selectedQueues.map((q) => (
              <QueueCard
                key={q.id}
                queue={q}
                showOfflineMembers={filters.showOfflineMembers}
                showAgents={filters.showAgents}
                showExtensions={filters.showExtensions}
              />
            ))}
          </div>
        )}
      </div>

      <QueueOptionsSheet
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        filters={filters}
        onChange={setFilters}
        queues={queueOptions}
      />
    </div>
  );
}
```

- [ ] **Step 2: Adaptar `QueueCard` para aceitar props novas (opcional)**

Read: `src/modules/monitoring/queues/queue-card.tsx` — se props `showOfflineMembers`/`showAgents`/`showExtensions` não existem, adicionar como **opcionais** com defaults (`true`, `true`, `true`) e filtrar membros internamente. Se for grande, anotar como follow-up e remover as props da chamada acima.

- [ ] **Step 3: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "queues-panel\|queue-card" || echo OK`
Expected: `OK`.

- [ ] **Step 4: Smoke visual**

Abrir `http://localhost:3000/monitoring/filas`. Esperado: empty state com botão "Abrir opções"; após selecionar filas no drawer, mostrar KpiStrip + grid.

---

## Phase 6 — Ramais (grid denso)

### Task 6.1: `extension-kpi-derive`

**Files:**
- Create: `src/modules/monitoring/extensions/extension-kpi-derive.ts`

- [ ] **Step 1: Implementar funções puras**

```ts
/**
 * extension-kpi-derive
 *
 * Funções puras para os 4 KPIs do painel de Ramais:
 *  - Ramais (total registrados)
 *  - Originando (status "4")
 *  - Recebendo (status "5")
 *  - Em Ligação (status "6")
 *
 * @module modules/monitoring/extensions/extension-kpi-derive
 */

import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export interface ExtensionKpiCounts {
  total: number;
  originando: number;
  recebendo: number;
  emLigacao: number;
}

export function deriveExtensionKpis(panel: MonitoringPanelState): ExtensionKpiCounts {
  let total = 0;
  let originando = 0;
  let recebendo = 0;
  let emLigacao = 0;
  for (const status of Object.values(panel.extensionsStatus)) {
    total += 1;
    if (status === "4") originando += 1;
    else if (status === "5") recebendo += 1;
    else if (status === "6") emLigacao += 1;
  }
  return { total, originando, recebendo, emLigacao };
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "extension-kpi-derive" || echo OK`
Expected: `OK`.

### Task 6.2: `ExtensionCardCompact`

**Files:**
- Create: `src/modules/monitoring/extensions/extension-card-compact.tsx`

- [ ] **Step 1: Implementar card denso**

```tsx
/**
 * ExtensionCardCompact
 *
 * Card compacto vertical para grid 5-col denso (Ramal · Nome · Status · Tempo).
 * Mais condensado que o ExtensionCard original.
 *
 * @module modules/monitoring/extensions/extension-card-compact
 */

"use client";

import { useLiveTimer } from "../_shared/live-timer-context";
import { cn } from "@/lib/utils";

interface ExtensionCardCompactProps {
  extension: string;
  name?: string;
  statusCode: string;
  startedAt?: number;
  callerNumber?: string;
  dnd?: boolean;
}

const STATUS_TONE: Record<string, { label: string; cls: string }> = {
  "1": { label: "Disponível", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" },
  "4": { label: "Originando", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
  "5": { label: "Recebendo", cls: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-400" },
  "6": { label: "Em Ligação", cls: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400" },
  "0": { label: "Indisponível", cls: "bg-muted text-muted-foreground" },
  "2": { label: "Indisponível", cls: "bg-muted text-muted-foreground" },
  "3": { label: "Indisponível", cls: "bg-muted text-muted-foreground" },
};

function formatDuration(ms: number): string {
  if (ms <= 0) return "—";
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ExtensionCardCompact({
  extension,
  name,
  statusCode,
  startedAt,
  callerNumber,
  dnd,
}: ExtensionCardCompactProps) {
  const now = useLiveTimer();
  const tone = STATUS_TONE[statusCode] ?? STATUS_TONE["0"];
  const tempo = startedAt ? formatDuration(now - startedAt) : "—";

  return (
    <div className="rounded-lg border border-border bg-card p-3 flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-lg font-bold font-mono text-foreground">{extension}</span>
        {dnd && <span className="text-[10px] uppercase text-rose-500">DND</span>}
      </div>
      <span className="text-xs text-foreground truncate">{name ?? "—"}</span>
      <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium w-fit", tone.cls)}>
        {tone.label}
      </span>
      <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground tabular-nums">
        <span>{tempo}</span>
        <span className="truncate">{callerNumber ?? ""}</span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "extension-card-compact" || echo OK`
Expected: `OK`.

### Task 6.3: `ExtensionOptionsSheet`

**Files:**
- Create: `src/modules/monitoring/extensions/extension-options-sheet.tsx`

- [ ] **Step 1: Implementar drawer**

```tsx
/**
 * ExtensionOptionsSheet
 *
 * SlideOver de opções do painel de Ramais. Toggles imediatos +
 * MultiSelects para Projetos/Departamentos.
 *
 * @module modules/monitoring/extensions/extension-options-sheet
 */

"use client";

import SlideOver from "@/components/SlideOver";
import { Switch } from "@/components/Form/Fields/Switch";
import { MultiSelectStandalone } from "../_shared/multi-select-standalone";

export interface ExtensionFilters {
  showOffline: boolean;
  showSelectedProjects: boolean;
  showSelectedDepartments: boolean;
  groupByDepartment: boolean;
  groupByProject: boolean;
  projectIds: string[];
  departmentIds: string[];
  idleEnabled: boolean;
}

export const DEFAULT_EXTENSION_FILTERS: ExtensionFilters = {
  showOffline: false,
  showSelectedProjects: false,
  showSelectedDepartments: false,
  groupByDepartment: false,
  groupByProject: false,
  projectIds: [],
  departmentIds: [],
  idleEnabled: false,
};

interface ExtensionOptionsSheetProps {
  open: boolean;
  onClose: () => void;
  filters: ExtensionFilters;
  onChange: (next: ExtensionFilters) => void;
  projects: { value: string; label: string }[];
  departments: { value: string; label: string }[];
}

export function ExtensionOptionsSheet({
  open,
  onClose,
  filters,
  onChange,
  projects,
  departments,
}: ExtensionOptionsSheetProps) {
  const upd = <K extends keyof ExtensionFilters>(key: K, value: ExtensionFilters[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <SlideOver
      isOpen={open}
      onClose={onClose}
      title="Opções do Monitoramento"
      subtitle="Ramais"
      width="md"
    >
      <div className="space-y-6">
        <Switch
          name="showOffline"
          label="Exibir indisponíveis / Offline"
          checked={filters.showOffline}
          onCheckedChange={(v) => upd("showOffline", v)}
          forceStandalone
        />

        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Exibir selecionados</p>
          <Switch
            name="showSelectedProjects"
            label="Projetos"
            checked={filters.showSelectedProjects}
            onCheckedChange={(v) => upd("showSelectedProjects", v)}
            forceStandalone
          />
          <Switch
            name="showSelectedDepartments"
            label="Departamentos"
            checked={filters.showSelectedDepartments}
            onCheckedChange={(v) => upd("showSelectedDepartments", v)}
            forceStandalone
          />
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Agrupar Ramais</p>
          <Switch
            name="groupByDepartment"
            label="por Departamento"
            checked={filters.groupByDepartment}
            onCheckedChange={(v) =>
              onChange({ ...filters, groupByDepartment: v, groupByProject: v ? false : filters.groupByProject })
            }
            forceStandalone
          />
          <Switch
            name="groupByProject"
            label="por Projeto"
            checked={filters.groupByProject}
            onCheckedChange={(v) =>
              onChange({ ...filters, groupByProject: v, groupByDepartment: v ? false : filters.groupByDepartment })
            }
            forceStandalone
          />
        </div>

        <div className="space-y-3">
          <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Filtros</p>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Projeto</label>
            <MultiSelectStandalone
              options={projects}
              value={filters.projectIds}
              onChange={(v) => upd("projectIds", v)}
              placeholder="Todos os projetos"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Departamentos</label>
            <MultiSelectStandalone
              options={departments}
              value={filters.departmentIds}
              onChange={(v) => upd("departmentIds", v)}
              placeholder="Todos os departamentos"
            />
          </div>
        </div>

        <Switch
          name="idleEnabled"
          label="Considerar ociosos"
          checked={filters.idleEnabled}
          onCheckedChange={(v) => upd("idleEnabled", v)}
          forceStandalone
        />
      </div>
    </SlideOver>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "extension-options-sheet" || echo OK`
Expected: `OK`.

### Task 6.4: Reescrever `ExtensionsPanel`

**Files:**
- Modify: `src/modules/monitoring/extensions/extensions-panel.tsx` (rewrite completo)

- [ ] **Step 1: Substituir todo o conteúdo**

```tsx
/**
 * ExtensionsPanel
 *
 * Painel `/monitoring/ramais` — 4 KPIs + grid denso 5-col com agrupamento
 * opcional por Departamento ou Projeto.
 *
 * @module modules/monitoring/extensions/extensions-panel
 */

"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Activity, PhoneCall, PhoneIncoming, Smartphone } from "lucide-react";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/api/base";
import { PanelHeader } from "../_shared/panel-header";
import { KpiStrip } from "../_shared/kpi-strip";
import { OptionsButton } from "../_shared/options-button";
import { LiveTimerProvider } from "../_shared/live-timer-context";
import { ExtensionCardCompact } from "./extension-card-compact";
import {
  ExtensionOptionsSheet,
  DEFAULT_EXTENSION_FILTERS,
  type ExtensionFilters,
} from "./extension-options-sheet";
import { deriveExtensionKpis } from "./extension-kpi-derive";

interface AgentActiveRow {
  extension: string;
  name?: string;
  project_id?: number | string | null;
  project_name?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
}

function countActive(f: ExtensionFilters): number {
  let n = 0;
  if (f.showOffline) n += 1;
  if (f.projectIds.length > 0) n += 1;
  if (f.departmentIds.length > 0) n += 1;
  if (f.groupByDepartment || f.groupByProject) n += 1;
  if (f.idleEnabled) n += 1;
  return n;
}

export function ExtensionsPanel() {
  const panel = useMonitoringPanel();
  const { data: agentsActive = [] } = useSWR<AgentActiveRow[]>(
    "/panel/agents/active",
    swrFetcher,
  );
  const { data: projects = [] } = useSWR<{ value: string; label: string }[]>(
    "/projects/list",
    swrFetcher,
  );
  const { data: departments = [] } = useSWR<{ value: string; label: string }[]>(
    "/departments/list",
    swrFetcher,
  );

  const [filters, setFilters] = useState<ExtensionFilters>(DEFAULT_EXTENSION_FILTERS);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const kpis = deriveExtensionKpis(panel);

  const cards = useMemo(() => {
    const byExt = new Map<string, AgentActiveRow>();
    for (const a of agentsActive) byExt.set(a.extension, a);

    const list = Object.entries(panel.extensionsStatus).map(([ext, status]) => {
      const info = byExt.get(ext);
      const calls = panel.extensionsCalls[ext] as Record<string, { startedAt?: number; caller?: string }> | undefined;
      let startedAt: number | undefined;
      let callerNumber: string | undefined;
      if (calls) {
        for (const v of Object.values(calls)) {
          if (typeof v?.startedAt === "number") startedAt = v.startedAt;
          if (v?.caller) callerNumber = v.caller;
        }
      }
      return {
        extension: ext,
        name: info?.name,
        statusCode: status,
        startedAt,
        callerNumber,
        dnd: panel.extensionsDnd.includes(Number(ext)),
        project_id: info?.project_id ? String(info.project_id) : undefined,
        department_id: info?.department_id ? String(info.department_id) : undefined,
      };
    });

    return list.filter((c) => {
      if (!filters.showOffline && (c.statusCode === "0" || c.statusCode === "2")) return false;
      if (filters.projectIds.length > 0 && (!c.project_id || !filters.projectIds.includes(c.project_id))) return false;
      if (filters.departmentIds.length > 0 && (!c.department_id || !filters.departmentIds.includes(c.department_id))) return false;
      return true;
    });
  }, [agentsActive, panel, filters]);

  // Grouping
  const groups = useMemo(() => {
    if (!filters.groupByDepartment && !filters.groupByProject) {
      return [{ key: "all", label: null, cards }];
    }
    const keyFn = filters.groupByDepartment
      ? (c: (typeof cards)[number]) => c.department_id ?? "—"
      : (c: (typeof cards)[number]) => c.project_id ?? "—";
    const labelMap = new Map<string, string>(
      (filters.groupByDepartment ? departments : projects).map((o) => [o.value, o.label]),
    );
    const acc = new Map<string, typeof cards>();
    for (const c of cards) {
      const k = keyFn(c);
      if (!acc.has(k)) acc.set(k, []);
      acc.get(k)!.push(c);
    }
    return Array.from(acc.entries()).map(([k, list]) => ({
      key: k,
      label: labelMap.get(k) ?? "Sem grupo",
      cards: list,
    }));
  }, [cards, filters.groupByDepartment, filters.groupByProject, departments, projects]);

  return (
    <LiveTimerProvider>
      <div className="px-6 pb-10">
        <PanelHeader
          title="Ramais"
          connectionStatus={panel.connectionStatus}
          lastUpdate={panel.lastUpdate}
          kpi={
            <KpiStrip
              items={[
                { label: "Ramais", value: kpis.total, tone: "indigo", icon: Smartphone },
                { label: "Originando", value: kpis.originando, tone: "amber", icon: PhoneCall },
                { label: "Recebendo", value: kpis.recebendo, tone: "sky", icon: PhoneIncoming },
                { label: "Em Ligação", value: kpis.emLigacao, tone: "emerald", icon: Activity },
              ]}
            />
          }
          trailing={
            <OptionsButton onClick={() => setOptionsOpen(true)} activeFiltersCount={countActive(filters)} />
          }
        />

        <div className="mt-6 space-y-8">
          {groups.map((g) => (
            <section key={g.key}>
              {g.label && (
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                  {g.label}
                </h3>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {g.cards.map((c) => (
                  <ExtensionCardCompact
                    key={c.extension}
                    extension={c.extension}
                    name={c.name}
                    statusCode={c.statusCode}
                    startedAt={c.startedAt}
                    callerNumber={c.callerNumber}
                    dnd={c.dnd}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>

        <ExtensionOptionsSheet
          open={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          filters={filters}
          onChange={setFilters}
          projects={projects}
          departments={departments}
        />
      </div>
    </LiveTimerProvider>
  );
}
```

- [ ] **Step 2: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | grep "extensions-panel" || echo OK`
Expected: `OK`.

- [ ] **Step 3: Smoke visual**

Abrir `http://localhost:3000/monitoring/ramais`. Esperado: 4 KPIs + grid 5-col denso.

---

## Phase 7 — Cleanup

### Task 7.1: Remover rota e painel `overview`

**Files:**
- Delete: `src/app/(protected)/monitoring/overview/page.tsx`
- Delete: `src/modules/monitoring/overview/overview-panel.tsx`
- Delete: `src/modules/monitoring/overview/` (pasta inteira)

- [ ] **Step 1: Conferir imports de Overview**

Run: `grep -rn "overview-panel\|OverviewPanel" /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/src/ || echo "no references"`
Expected: somente referências no MonitoringShell (que serão tratadas em 7.2) e no próprio arquivo.

- [ ] **Step 2: Deletar**

Run:
```bash
rm -rf /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/src/app/\(protected\)/monitoring/overview
rm -rf /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/src/modules/monitoring/overview
```

### Task 7.2: Atualizar `MonitoringShell` (remover entry Overview)

**Files:**
- Modify: `src/components/MonitoringShell.tsx`

- [ ] **Step 1: Ler arquivo e localizar `MENU`**

Run: `grep -n "Overview\|overview" /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/src/components/MonitoringShell.tsx`
Expected: linhas com entry "Overview" no array MENU.

- [ ] **Step 2: Remover a entry "Overview" do array `MENU`**

Editar removendo o objeto correspondente (deixar apenas Dashboard, Agentes, Filas, Ramais).

- [ ] **Step 3: Verificar TS**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | tail -10`
Expected: zero erros.

### Task 7.3: Atualizar `AGENTS.md`

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Localizar seção atual**

Run: `grep -n "Painéis de Monitoramento\|monitoring/" /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/AGENTS.md | head -10`
Expected: linhas com a seção atual escrita em 2026-05-16.

- [ ] **Step 2: Substituir o conteúdo da seção**

Texto novo (em PT-BR):

```markdown
### Painéis de Monitoramento

Quatro rotas dentro do shell `MonitoringShell` (top-bar sem sidebar):

- `/monitoring` — **Dashboard** com 2 sections (Projetos / Departamentos), cada uma com 4 KPI cards (Originando · Em ligação · Recebendo · Indisponível) + MultiSelect + `RealtimeLineChart` (Recharts) acumulando 10 amostras a 1s. Toggles "Projetos" / "Departamentos" no SlideOver de opções.
- `/monitoring/agentes` — `AgentTable` (DataTable densa, 8 colunas: Nome · Projeto · Turno · Ramal · DND · Status · Tempo · Número) + 5 KPI cards no header (Operadores · Ociosos · Em Pausa · Discando · Em Ligação). Click na linha abre `AgentProfileSheet`.
- `/monitoring/filas` — Empty state central com prompt "Selecione a(s) fila(s)" quando vazio; 2 KPI cards (Falando · Em espera) + grid de `QueueCard` quando filas selecionadas.
- `/monitoring/ramais` — 4 KPI cards (Ramais · Originando · Recebendo · Em Ligação) + grid 5-col denso de `ExtensionCardCompact` com agrupamento opcional por Departamento ou Projeto.

**Filtros** ficam em `SlideOver`/`FilterDrawer` (botão `OptionsButton` com badge de count no header). Não há filtros inline. Mudanças no Dashboard e Filas/Ramais tomam efeito imediato; Agentes tem "Aplicar" via FilterDrawer.

**Componentes catalogados reutilizados:** `FilterDrawer`, `SlideOver`, `Switch standalone`, `KpiCard`, `DataTable`, `MultiSelectStandalone`. Chart via Recharts (lib já presente). Sem dependências novas.

**Realtime:** `useRealtimeBuffer<T>(sampleFn, size=10, interval=1000)` no `_shared/` replica a estratégia do ez-call-front (snapshots client-side a cada 1s, slice -10) para alimentar charts sem séries históricas do servidor.

**Auth WS:** cookie `EZCALL` automático do browser (mantemos `credentials: "include"`). Em modo apresentação, o mock WS in-process do `lib/presentation/monitoring-ws/` substitui o WebSocket real.

**Páginas removidas em 2026-05-17:** `/monitoring/overview` (Dashboard virou a home do monitoramento).
```

- [ ] **Step 3: Verificar TS final**

Run: `cd ez-call-frontend && npx tsc --noEmit 2>&1 | tail -5`
Expected: zero erros.

### Task 7.4: Smoke Playwright das 4 rotas

**Files:** nenhum (validação)

- [ ] **Step 1: Validar `/monitoring`**

Abrir `http://localhost:3000/monitoring`, esperar 3s, conferir:
- Título "Dashboard de Monitoramento"
- 2 sections com 4 KPIs cada
- Chart de linha renderiza após 1-2s

- [ ] **Step 2: Validar `/monitoring/agentes`**

Conferir:
- 5 KPI cards
- Tabela com 8 colunas e ≥ 1 linha (modo apresentação ligado)
- Botão "Opções" abre drawer

- [ ] **Step 3: Validar `/monitoring/filas`**

Conferir:
- Empty state inicial
- Selecionar 1-2 filas no drawer → grid + KPIs aparecem

- [ ] **Step 4: Validar `/monitoring/ramais`**

Conferir:
- 4 KPI cards
- Grid 5-col denso
- Agrupamento muda layout quando ativado

---

## Self-Review

**1. Spec coverage:**
- ✅ Dashboard novo em `/monitoring` com 2 sections + chart → Tasks 3.1–3.5
- ✅ Agentes com DataTable + 5 KPIs → Tasks 4.1–4.4
- ✅ Filas com empty state + drawer → Tasks 5.1–5.3
- ✅ Ramais com grid denso + agrupamento + drawer → Tasks 6.1–6.4
- ✅ Overview removido → Task 7.1
- ✅ MonitoringShell atualizado → Task 7.2
- ✅ AGENTS.md atualizado → Task 7.3
- ✅ FilterDrawer/SlideOver/Switch/KpiCard/DataTable/MultiSelectStandalone reutilizados → todas as fases

**2. Placeholder scan:**
- Sem TBD/TODO/"add appropriate error handling".
- Cada step com código completo ou comando exato.
- "Nota para o implementer" usado apenas quando uma decisão de fallback é legítima (Step 2 da Task 4.4).

**3. Type consistency:**
- `AgentFilters` (4.3) com mesmos campos em 4.4 ✓
- `QueueFilters` (5.2) com mesmos campos em 5.3 ✓
- `ExtensionFilters` (6.3) com mesmos campos em 6.4 ✓
- `CountSample` definido em 3.1, usado em 3.2/3.3/3.5 ✓
- `BufferEntry<T>` definido em 1.3, usado em 3.2/3.3/3.5 ✓
- `MonitoringPanelState` (existente no projeto) consumido consistentemente ✓
- `KpiStripItem` definido em 1.1, usado em 4.4/5.3/6.4 (todos via `items` prop) ✓

**Riscos conhecidos:**
- `DataTable.Row` pode não aceitar `onClick` — Task 4.2 Step 2 prevê verificação.
- `QueueCard` pode não aceitar as 3 props novas — Task 5.3 Step 2 prevê fallback (remover da chamada).
- Selects/Inputs do `Form/Fields/*` podem ter assinaturas standalone ligeiramente diferentes — verificar nas tasks 4.3/5.2/6.3.
