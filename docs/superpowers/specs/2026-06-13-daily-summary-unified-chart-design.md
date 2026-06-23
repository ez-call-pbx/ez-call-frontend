# Resumo do dia — gráfico unificado com filtro de direção

- **Data:** 2026-06-13
- **Módulo:** `ez-call-frontend` — painel do operador (`/operator/dashboard`)
- **Status:** Design aprovado (brainstorm com companion visual). **NÃO commitado** — o workspace não é repositório git.
- **Tipo de mudança:** frontend-only. Sem backend, sem nova dependência (recharts já é usado).

## Problema

O card "Resumo do dia" ([`src/modules/operator/daily-summary.tsx`](../../../src/modules/operator/daily-summary.tsx)) usa **duas abas mutuamente exclusivas** — "Recebidas" e "Originadas" — e abre sempre na aba **Recebidas**. Para um agente cujo perfil é mais de origem (ex.: discador, telemarketing ativo), a tela abre numa aba quase vazia, parecendo quebrada ou "sem dados", quando na verdade o volume está todo na aba "Originadas". Isso gera **inconsistência visual dependente do perfil do agente**.

## Objetivo

Unificar em **uma visão só** que mostra, de cara, o todo do dia, com um filtro opcional por direção. O default nunca abre vazio.

As dimensões a exibir: **direção** (Recebidas × Originadas) e **desfecho** (Atendidas × Não atendidas).

## Decisões (fechadas na brainstorm)

1. **Opção A — barra empilhada + seletor de direção.** Um controle segmentado `Tudo · Recebidas · Originadas` substitui as duas abas. O gráfico vira **barra empilhada** por hora: Atendidas (base) + Não atendidas (topo).
2. **Default = "Tudo".** É o que mata a inconsistência: o card sempre abre mostrando o total do dia.
3. **Contagem dentro do seletor.** Cada botão exibe sua contagem — `Tudo 142 · Recebidas 38 · Originadas 104` — então o perfil do agente (mais origina vs recebe) fica visível num relance, sem gastar uma KPI para isso.
4. **KPIs seguem o filtro.** A linha de 4 KPIs (Total · Atendidas · Não atendidas · TMA) reflete a direção selecionada. Em "Tudo" mostra o total do dia; em "Recebidas"/"Originadas", só aquela direção.
5. **Rótulo "Não atendidas".** O KPI hoje chamado "Abandonadas" passa a "Não atendidas", alinhando KPI, legenda e a descrição do produto. (Apenas o rótulo de exibição muda; o campo de dados `noAnsweredCalls`/`abandoned` permanece.)
6. **TMA mantido.** Continua como 4ª KPI (faz sentido quando há atendidas; já trata 0 atendidas → `00:00`).
7. **Legenda centralizada** sob o gráfico (`Atendidas` / `Não atendidas`).

## Modelo de dados

Tudo já vem de `useLastCalls()` ([`src/hooks/use-operator.ts`](../../../src/hooks/use-operator.ts)). Nada novo no backend.

Hoje o hook retorna:
- `stats: OperatorCallStats` — agregado de **todos** os buckets relevantes (inbound + outbound), com TMA recalculado. **É exatamente o KPI do estado "Tudo".**
- `summary.inbound` / `summary.outbound` — stats por direção (KPIs dos estados filtrados).
- `summary.inboundSeries` / `summary.outboundSeries` — séries horárias (24 pontos) por direção, cada ponto `{ hour, label, answered, abandoned }`.

**Única adição:** uma série horária combinada para o estado "Tudo".

- Em [`src/types/operator.ts`](../../../src/types/operator.ts), adicionar `combinedSeries: OperatorCallTimeSeriesPoint[]` à interface `OperatorCallSummary`.
- Em `buildSummary()` (use-operator.ts), construir `combinedSeries` somando `inboundSeries[h] + outboundSeries[h]` elemento-a-elemento (`answered` e `abandoned`). Correto porque `INCOMING_BUCKETS` e `OUTGOING_BUCKETS` não se sobrepõem.

O `combinedSeries` **não recalcula TMA** (série não carrega TMA); o TMA combinado já vem do `stats` retornado pelo hook.

## Estrutura do componente (`daily-summary.tsx`)

### Estado

Trocar `type Tab = "inbound" | "outbound"` por:

```ts
type Direction = "all" | "inbound" | "outbound";
const [direction, setDirection] = useState<Direction>("all"); // default "all"
```

Sem persistência via `usePreference` (decisão deliberada — YAGNI): o valor do produto é justamente **sempre abrir em "Tudo"**. Mantém paridade com o `useState` atual.

### Seletor (substitui as abas)

Controle segmentado de 3 posições, cada uma com rótulo + contagem:

| Posição | Rótulo | Contagem | Stats/Série usados |
|---|---|---|---|
| `all` | Tudo | `stats.totalCalls` | `stats` + `summary.combinedSeries` |
| `inbound` | Recebidas | `summary.inbound.totalCalls` | `summary.inbound` + `summary.inboundSeries` |
| `outbound` | Originadas | `summary.outbound.totalCalls` | `summary.outbound` + `summary.outboundSeries` |

Reaproveita o markup atual do `role="tablist"` (botões pill em `bg-muted`), agora com 3 botões; ícones: `Layers`/`List` para "Tudo", `PhoneIncoming` para Recebidas, `PhoneOutgoing` para Originadas. A11y: `role="radiogroup"` + `role="radio"` `aria-checked` (semântica de filtro single-select é mais correta que `tab`).

### KPIs (sem mudança estrutural)

Mesmo `KpiBlock` e mesmo grid `grid-cols-2 lg:grid-cols-4`. Apenas: rótulo "Abandonadas" → **"Não atendidas"**. Os valores vêm do `stats` ativo conforme a tabela acima.

### Gráfico: AreaChart → BarChart empilhado

Trocar `<AreaChart>`/`<Area>` por `<BarChart>`/`<Bar>` (recharts, já importado parcialmente — trocar os imports). Eixos, grid, tooltip e responsividade (`height={220}`) preservados do atual.

```tsx
<BarChart data={series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
  <CartesianGrid strokeDasharray="1 4" vertical={false} opacity={0.5} stroke="hsl(var(--border))" />
  <XAxis dataKey="label" interval={2} tickLine={false} axisLine={false} /* ...igual ao atual */ />
  <YAxis width={32} allowDecimals={false} tickLine={false} axisLine={false} /* ... */ />
  <Tooltip /* contentStyle igual ao atual */ />
  <Legend align="center" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
  <Bar dataKey="answered"  name="Atendidas"     stackId="calls" fill={CHART_COLORS.answered}  radius={[0,0,0,0]} />
  <Bar dataKey="abandoned" name="Não atendidas" stackId="calls" fill={CHART_COLORS.attention} radius={[3,3,0,0]} />
</BarChart>
```

- **Cores desacopladas da direção.** Como "Tudo" soma as direções, a cor codifica **desfecho**, não direção: Atendidas → `CHART_COLORS.answered`; Não atendidas → `CHART_COLORS.attention` (laranja). Conferir os tokens canônicos em [`docs/CHART_COLORS.md`](../../CHART_COLORS.md) (Atendidas → `answered`/`answered_strong`, Abandonadas → `attention`). Isso remove a lógica atual de `fill` por aba (`CHART_COLORS.inbound`/`outbound`).
- `radius` só no segmento de topo (Não atendidas) para arredondar o topo da barra empilhada.
- O `dataKey` permanece `abandoned` (campo da série); só o `name` exibido é "Não atendidas". (Renomear o campo para `notAnswered` é opcional e fora de escopo — evita churn em tipo+hook.)

### Estados

- **Loading:** `<Loading />` (inalterado).
- **Vazio global** (`stats.totalCalls === 0`): `EmptyState` "Sem chamadas hoje" (inalterado).
- **Vazio por filtro** (direção ativa com 0 chamadas, ex.: agente só-origem em "Recebidas"): mantém o placeholder atual "Sem dados para o gráfico nesta categoria." dentro do card — as KPIs zeradas e o seletor (mostrando `Recebidas 0`) já comunicam o porquê.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/modules/operator/daily-summary.tsx` | Núcleo: seletor 3-vias, estado `direction`, mapeamento stats/série, KPI "Não atendidas", BarChart empilhado, legenda centralizada, cores por desfecho. Atualizar JSDoc do topo. |
| `src/hooks/use-operator.ts` | `buildSummary()` passa a montar `combinedSeries` (soma das séries). |
| `src/types/operator.ts` | `OperatorCallSummary` ganha `combinedSeries: OperatorCallTimeSeriesPoint[]`. |

Sem mudança no container [`operator-dashboard.tsx`](../../../src/modules/operator/operator-dashboard.tsx) (segue renderizando `<DailySummary />`).

## Não-objetivos (YAGNI)

- Persistir a direção escolhida entre sessões.
- Mostrar as 4 séries (direção × desfecho) ao mesmo tempo — foi descartado (Opção B/C) por densidade.
- Drill-down / modal de detalhe por hora.
- Qualquer alteração no endpoint `/painel-agentes/last-calls/` ou no shape do backend.

## Verificação

- `npx tsc --noEmit` limpo (gate obrigatório do projeto).
- Playwright em `http://localhost:88` (não `:3000` — cookie EZCALL), `/operator/dashboard`, validando:
  1. Card abre em **"Tudo"** com o total do dia (não em "Recebidas").
  2. Seletor exibe as 3 contagens corretas; somam (`Tudo == Recebidas + Originadas`).
  3. Clicar em Recebidas/Originadas troca KPIs **e** gráfico para a direção.
  4. Barra empilhada: Atendidas (base, verde) + Não atendidas (topo, laranja); legenda centralizada.
  5. Caso "agente só-origem": "Tudo" e "Originadas" cheios; "Recebidas" mostra placeholder, sem parecer bug.
- Conferir dark mode (tokens `hsl(var(--*))` já cobrem).

## Riscos / atenção

- **Paridade de soma:** garantir `combinedSeries[h].answered == inboundSeries[h].answered + outboundSeries[h].answered` (idem `abandoned`), e que o pico do eixo Y do "Tudo" bata com a soma visual das direções.
- **Token de cor:** validar contra `docs/CHART_COLORS.md` antes de fixar `answered` vs `answered_strong` para o segmento Atendidas (legibilidade do empilhamento no dark).
- **Legenda:** recharts centraliza por default, mas fixamos `align="center"` explícito para não depender de default e atender o ajuste pedido.
