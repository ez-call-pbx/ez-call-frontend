# Resumo do dia — gráfico unificado com filtro de direção — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unificar o card "Resumo do dia" do painel do operador num único gráfico de barras empilhadas (Atendidas + Não atendidas) com um seletor `Tudo · Recebidas · Originadas` que abre sempre em "Tudo", eliminando a inconsistência de abrir numa aba vazia para agentes de perfil de origem.

**Architecture:** Frontend-only. Os dados já vêm prontos de `useLastCalls()` (`stats` = agregado total, `summary.inbound/outbound` + séries por direção). A única adição de dados é uma `combinedSeries` (soma das séries inbound+outbound) no hook. O componente `DailySummary` troca as 2 abas mutuamente exclusivas por um seletor de 3 vias e o `AreaChart` por um `BarChart` empilhado.

**Tech Stack:** Next.js 14, TypeScript, recharts (já em uso), SWR, Tailwind, lucide-react.

---

## Convenções deste plano

- **Não é repositório git.** Os specs e features do projeto ficam **não commitados** (ver CLAUDE.md / memória do workspace). Por isso **não há passos de `git commit`** — cada tarefa fecha num **Checkpoint** de verificação (`tsc` limpo).
- **Sem runner de teste unitário** (não há jest/vitest; só `playwright@^1.59.1`). A verificação de cada tarefa é: `npx tsc --noEmit` (gate obrigatório do projeto) + `npm run lint` + validação visual via Playwright (MCP) ao final.
- **Dev server já está rodando** (HMR). Não subir `next dev`. Acessar **`http://localhost:88`** (não `:3000` — cookie EZCALL).
- Spec de referência: [`docs/superpowers/specs/2026-06-13-daily-summary-unified-chart-design.md`](../specs/2026-06-13-daily-summary-unified-chart-design.md).

---

## File Structure

| Arquivo | Responsabilidade | Ação |
|---|---|---|
| `src/types/operator.ts` | Tipos do painel do operador | Modificar — `OperatorCallSummary` ganha `combinedSeries` |
| `src/hooks/use-operator.ts` | Agregação de `/painel-agentes/last-calls/` | Modificar — `buildSummary` monta `combinedSeries` |
| `src/modules/operator/daily-summary.tsx` | Card "Resumo do dia" (UI) | Reescrever o miolo — seletor 3-vias + BarChart empilhado + KPIs |

Container `src/modules/operator/operator-dashboard.tsx` **não muda** (segue renderizando `<DailySummary />`).

---

## Task 1: Série combinada no data layer (tipos + hook)

**Files:**
- Modify: `src/types/operator.ts` (interface `OperatorCallSummary`)
- Modify: `src/hooks/use-operator.ts` (`buildSummary` + novo helper `sumSeries`)

- [ ] **Step 1: Adicionar `combinedSeries` ao tipo `OperatorCallSummary`**

Em `src/types/operator.ts`, na interface `OperatorCallSummary`, adicionar o campo (logo após `outboundSeries`):

```ts
/** Split summary by inbound/outbound */
export interface OperatorCallSummary {
  inbound: OperatorCallStats;
  outbound: OperatorCallStats;
  inboundSeries: OperatorCallTimeSeriesPoint[];
  outboundSeries: OperatorCallTimeSeriesPoint[];
  /** Série horária combinada (inbound + outbound) — usada no filtro "Tudo". */
  combinedSeries: OperatorCallTimeSeriesPoint[];
}
```

- [ ] **Step 2: Adicionar o helper `sumSeries` no hook**

Em `src/hooks/use-operator.ts`, inserir esta função **logo acima** de `function buildSummary(`:

```ts
/**
 * Soma duas séries horárias ponto-a-ponto (answered/abandoned). Ambas saem
 * de `emptySeries()` (24 horas, mesmos hour/label), então combinamos por
 * índice. INCOMING_BUCKETS e OUTGOING_BUCKETS não se sobrepõem, então a soma
 * não dupla-conta nenhuma chamada.
 */
function sumSeries(
  a: OperatorCallTimeSeriesPoint[],
  b: OperatorCallTimeSeriesPoint[],
): OperatorCallTimeSeriesPoint[] {
  return a.map((point, i) => ({
    hour: point.hour,
    label: point.label,
    answered: point.answered + (b[i]?.answered ?? 0),
    abandoned: point.abandoned + (b[i]?.abandoned ?? 0),
  }));
}
```

- [ ] **Step 3: Montar `combinedSeries` em `buildSummary`**

Em `src/hooks/use-operator.ts`, substituir o corpo de `buildSummary` por:

```ts
function buildSummary(raw: OperatorLastCallsRaw): OperatorCallSummary {
  const inbound = aggregateSubset(raw, INCOMING_BUCKETS);
  const outbound = aggregateSubset(raw, OUTGOING_BUCKETS);
  return {
    inbound: inbound.stats,
    outbound: outbound.stats,
    inboundSeries: inbound.series,
    outboundSeries: outbound.series,
    combinedSeries: sumSeries(inbound.series, outbound.series),
  };
}
```

- [ ] **Step 4: Checkpoint — `tsc` limpo**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros. (Confirma que `combinedSeries` está tipado e consumido coerentemente.)

---

## Task 2: Componente — estado `Direction` + seletor de 3 vias com contagem

**Files:**
- Modify: `src/modules/operator/daily-summary.tsx`

Esta tarefa troca o estado de aba binária por `Direction` ("all"|"inbound"|"outbound"), substitui `TABS`/`role="tablist"` por um `role="radiogroup"` de 3 botões com contagem, e mapeia a direção ativa para `{ stats, series }`. O `SummaryPanel` é ajustado na Task 3; aqui passamos `stats` e `series` para ele.

- [ ] **Step 1: Atualizar imports (topo do arquivo)**

Trocar o bloco de imports do recharts e dos ícones por:

```tsx
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Clock,
  PhoneIncoming,
  PhoneOutgoing,
  Layers,
} from "lucide-react";
```

(Removidos `AreaChart`/`Area`; adicionados `BarChart`/`Bar`/`Layers`. `useState` segue importado de `react`.)

- [ ] **Step 2: Substituir `Tab`/`TabConfig`/`TABS` por `Direction`/`DirectionConfig`/`DIRECTIONS`**

Trocar todo o bloco `type Tab = ...` + `interface TabConfig` + `const TABS: TabConfig[] = [...]` por:

```tsx
type Direction = "all" | "inbound" | "outbound";

interface DirectionConfig {
  key: Direction;
  label: string;
  icon: typeof Phone;
  /** classe de cor do ícone quando o botão está ativo */
  accentClass: string;
}

const DIRECTIONS: DirectionConfig[] = [
  {
    key: "all",
    label: "Tudo",
    icon: Layers,
    accentClass: "text-foreground",
  },
  {
    key: "inbound",
    label: "Recebidas",
    icon: PhoneIncoming,
    accentClass: "text-blue-600 dark:text-blue-400",
  },
  {
    key: "outbound",
    label: "Originadas",
    icon: PhoneOutgoing,
    accentClass: "text-amber-600 dark:text-amber-400",
  },
];
```

- [ ] **Step 3: Reescrever o corpo de `DailySummary`**

Substituir a função `export function DailySummary()` inteira por:

```tsx
export function DailySummary() {
  const { summary, stats, isLoading } = useLastCalls();
  const [direction, setDirection] = useState<Direction>("all");

  if (isLoading) {
    return <Loading />;
  }

  if (stats.totalCalls === 0) {
    return (
      <EmptyState
        icon={PhoneCall}
        title="Sem chamadas hoje"
        description="Suas métricas de chamadas aparecerão aqui."
        compact
      />
    );
  }

  // Contagem exibida em cada botão do seletor (perfil do agente num relance).
  const counts: Record<Direction, number> = {
    all: stats.totalCalls,
    inbound: summary.inbound.totalCalls,
    outbound: summary.outbound.totalCalls,
  };

  // Stats + série da direção ativa. "all" usa o agregado total já pronto
  // (`stats`, com TMA combinado) + a série combinada.
  const view =
    direction === "inbound"
      ? { stats: summary.inbound, series: summary.inboundSeries }
      : direction === "outbound"
        ? { stats: summary.outbound, series: summary.outboundSeries }
        : { stats, series: summary.combinedSeries };

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
      {/* Header com seletor de direção (Tudo / Recebidas / Originadas) */}
      <div className="flex items-center justify-between gap-4 border-b border-border -mx-5 px-5 pb-3">
        <h2 className="text-base font-semibold text-foreground tracking-tight">
          Resumo do dia
        </h2>
        <div
          role="radiogroup"
          aria-label="Direção das chamadas"
          className="inline-flex items-center rounded-lg bg-muted p-0.5"
        >
          {DIRECTIONS.map((d) => {
            const isActive = d.key === direction;
            const Icon = d.icon;
            return (
              <button
                key={d.key}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setDirection(d.key)}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                  isActive
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon size={14} className={isActive ? d.accentClass : ""} />
                {d.label}
                <span
                  className={cn(
                    "font-mono tabular-nums",
                    isActive
                      ? "text-foreground"
                      : "text-muted-foreground/70",
                  )}
                >
                  {counts[d.key]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <SummaryPanel stats={view.stats} series={view.series} />
    </div>
  );
}
```

- [ ] **Step 4: Checkpoint — `tsc` (espera 1 erro temporário)**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: erro **apenas** em `SummaryPanel` (ainda recebe props `fill`/`tabKey` que não passamos mais). Isso é esperado — corrigido na Task 3. Se aparecer qualquer outro erro, revisar os Steps 1–3.

---

## Task 3: Componente — `SummaryPanel` com BarChart empilhado + KPI "Não atendidas"

**Files:**
- Modify: `src/modules/operator/daily-summary.tsx` (`SummaryPanelProps` + `SummaryPanel`)

- [ ] **Step 1: Confirmar o token de cor de "Atendidas"**

Abrir `src/lib/chart-colors.ts` e `docs/CHART_COLORS.md`. Confirmar o token mapeado a **Atendidas**. O código abaixo usa `CHART_COLORS.answered` (existe: `#6ee7b7`). Se o doc prescrever um token sólido (`answered_strong`) **e ele existir** em `chart-colors.ts`, trocar `CHART_COLORS.answered` por `CHART_COLORS.answered_strong` nas duas ocorrências do Step 2. Não usar token inexistente. `CHART_COLORS.attention` (`#fdba74`) é a cor de Não atendidas.

- [ ] **Step 2: Substituir `SummaryPanelProps` + `SummaryPanel`**

Trocar a interface `SummaryPanelProps` e a função `SummaryPanel` inteira por:

```tsx
interface SummaryPanelProps {
  stats: OperatorCallStats;
  series: OperatorCallTimeSeriesPoint[];
}

function SummaryPanel({ stats, series }: SummaryPanelProps) {
  const empty = stats.totalCalls === 0;

  return (
    <div className="space-y-4">
      {/* Linha de 4 KPIs ocupando 100% — segue a direção selecionada */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiBlock
          icon={Phone}
          label="Total"
          value={stats.totalCalls}
          iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400"
        />
        <KpiBlock
          icon={PhoneCall}
          label="Atendidas"
          value={stats.answeredCalls}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400"
        />
        <KpiBlock
          icon={PhoneOff}
          label="Não atendidas"
          value={stats.noAnsweredCalls}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950/30 dark:text-red-400"
        />
        <KpiBlock
          icon={Clock}
          label="TMA"
          value={sec2time(stats.tma)}
          iconClass="bg-violet-100 text-violet-600 dark:bg-violet-950/30 dark:text-violet-400"
        />
      </div>

      {/* Gráfico de barras empilhadas — 100% width, 220px de altura */}
      {empty ? (
        <div className="flex items-center justify-center text-xs text-muted-foreground h-[220px] border border-dashed border-border rounded-lg">
          Sem dados para o gráfico nesta categoria.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid
              strokeDasharray="1 4"
              stroke="hsl(var(--border))"
              vertical={false}
              opacity={0.5}
            />
            <XAxis
              dataKey="label"
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--muted-foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              dy={4}
              interval={2}
            />
            <YAxis
              stroke="transparent"
              tick={{
                fontSize: 11,
                style: { fill: "hsl(var(--muted-foreground))" },
              }}
              tickLine={false}
              axisLine={false}
              width={32}
              allowDecimals={false}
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
              cursor={{ fill: "hsl(var(--muted-foreground))", fillOpacity: 0.08 }}
            />
            <Legend
              align="center"
              wrapperStyle={{
                fontSize: 12,
                paddingTop: 8,
                color: "hsl(var(--muted-foreground))",
              }}
              iconType="circle"
              iconSize={8}
            />
            <Bar
              dataKey="answered"
              name="Atendidas"
              stackId="calls"
              fill={CHART_COLORS.answered}
            />
            <Bar
              dataKey="abandoned"
              name="Não atendidas"
              stackId="calls"
              fill={CHART_COLORS.attention}
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
```

(Notas: `dataKey="abandoned"` mantém o campo da série; só o `name` exibido é "Não atendidas". `cursor` do tooltip vira retângulo translúcido — apropriado para barras. `radius` só no segmento de topo, arredondando o topo da barra empilhada.)

- [ ] **Step 3: Atualizar o JSDoc do topo do arquivo**

Substituir o bloco de comentário do topo (`/** DailySummary ... */`) por:

```tsx
/**
 * DailySummary
 *
 * "Resumo do dia" — card único com seletor de direção (Tudo / Recebidas /
 * Originadas), cada botão exibindo sua contagem. Abre sempre em "Tudo".
 * Abaixo: linha de 4 KPIs (Total / Atendidas / Não atendidas / TMA) +
 * BarChart de 24h empilhando Atendidas (base) × Não atendidas (topo).
 *
 * Cor codifica desfecho (não direção), pois "Tudo" soma as direções.
 * Séries e stats vêm prontos de `useLastCalls` (`summary` + `stats`).
 *
 * @module modules/operator/daily-summary
 */
```

- [ ] **Step 4: Checkpoint — `tsc` + lint limpos**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit && npm run lint`
Expected: ambos sem erro. O erro temporário da Task 2 (props `fill`/`tabKey`) deve ter sumido.

---

## Task 4: Verificação visual ao vivo (Playwright via MCP)

**Files:** nenhum (validação). Usar as ferramentas `mcp__plugin_playwright_playwright__*`.

Pré-requisito: dev server rodando (já está). Login do operador em `http://localhost:88/operator/login` com credenciais válidas (em dev, agente de teste).

- [ ] **Step 1: Navegar e tirar snapshot do estado inicial**

Navegar para `http://localhost:88/operator/dashboard`. Tirar `browser_snapshot`.
Expected: o card "Resumo do dia" abre com o seletor em **"Tudo"** (`aria-checked=true` no botão "Tudo"), KPIs mostrando o total do dia, e o BarChart renderizado. **Não** abre em "Recebidas".

- [ ] **Step 2: Conferir as contagens do seletor**

No snapshot, ler as 3 contagens (`Tudo N`, `Recebidas A`, `Originadas B`).
Expected: `N == A + B` (a soma fecha). KPI "Total" em "Tudo" == `N`.

- [ ] **Step 3: Alternar para Originadas (caso do agente de origem)**

Clicar no botão "Originadas". Snapshot.
Expected: `aria-checked=true` em Originadas; KPIs e gráfico passam a refletir só Originadas; KPI "Total" == contagem `B` do seletor.

- [ ] **Step 4: Conferir o segmento de "Recebidas" vazio (se aplicável) e o empilhamento**

Clicar em "Recebidas". Se a contagem for 0, Expected: placeholder "Sem dados para o gráfico nesta categoria." dentro do card (sem parecer bug; seletor mostra `Recebidas 0`). Voltar para "Tudo" e tirar `browser_take_screenshot`.
Expected (screenshot): barras empilhadas com **Atendidas** (verde) na base e **Não atendidas** (laranja) no topo; **legenda centralizada** sob o gráfico com os dois rótulos; rótulo "Não atendidas" (não "Abandonadas").

- [ ] **Step 5: Conferir dark mode**

Se houver toggle de tema, alternar para dark e tirar screenshot; senão, validar que as cores usam tokens `hsl(var(--*))` (já é o caso) e que o contraste de `answered`/`attention` está legível sobre o `bg-card` escuro.
Expected: gráfico e KPIs legíveis no dark.

---

## Self-Review (preenchido pelo autor do plano)

**Cobertura da spec:**
- Seletor 3-vias + default "Tudo" → Task 2. ✅
- Contagem no seletor → Task 2 (Step 3, `counts`). ✅
- KPIs seguem o filtro + "Abandonadas"→"Não atendidas" → Task 3 (Step 2). ✅
- AreaChart → BarChart empilhado, cor por desfecho, legenda centralizada → Task 3. ✅
- `combinedSeries` (tipo + hook) → Task 1. ✅
- Estados (loading / vazio global / vazio por filtro) → Task 2 (Step 3) + Task 3 (Step 2, `empty`). ✅
- Verificação (tsc/lint/Playwright, os 5 casos) → Task 4. ✅
- Não-objetivos respeitados (sem persistência, sem 4 séries, sem backend). ✅

**Placeholder scan:** sem TBD/TODO; todo passo de código mostra o código. ✅

**Consistência de tipos/nomes:** `Direction` ("all"|"inbound"|"outbound"), `counts: Record<Direction, number>`, `view = { stats, series }`, `SummaryPanelProps { stats, series }`, `combinedSeries` (tipo + hook + consumo) — coerentes entre Task 1, 2 e 3. `dataKey="answered"`/`"abandoned"` batem com os campos de `OperatorCallTimeSeriesPoint`. ✅
