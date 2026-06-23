# Paleta canônica de gráficos — EzCall

> Padrão de cores para todos os gráficos (recharts) do sistema. **Leitura obrigatória** antes de criar ou alterar charts.

## Princípios

1. **Cor codifica conceito semântico, não estética livre.** Atendidas é sempre verde; Abandonadas é sempre laranja; SLA é sempre azul. Sem exceções não documentadas.
2. **Paleta cold-steel pastel** — dessaturada, fria, profissional. Funciona em tema claro e escuro sem ajuste.
3. **Token > hex literal.** Sempre `CHART_COLORS.xxx`. Hex direto em chart é considerado bug e deve virar token.
4. **A paleta tem aliases.** Vários tokens pintam o mesmo hex (ex.: `answered=success=emerald=#6ee7b7`). Use o token **semântico** — `answered` para indicar "atendidas/sucesso de chamada", `success` para "métrica positiva genérica". Mesmo pixel, intenção diferente.

## Tabela canônica conceito → token

| Conceito | Token | Hex | Aplicado em |
|---|---|---|---|
| **Atendidas / Sucesso (barras de volume)** | `answered_strong` | 🟢 `#43b085` | Charts de "atendeu × abandonou" stacked, principalmente quando o par é `attention` (laranja). |
| **Atendidas / Sucesso (linha temporal)** | `answered` | 🟢 `#6ee7b7` | Linhas de evolução de atendimentos. Mesmo conceito que `success`. |
| **Abandonadas / Não atendidas / Perdidas** | `attention` | 🟠 `#fdba74` | Tanto barras quanto linhas. Substitui `lost` (rosa) em charts — `lost` agora é só legado. |
| **SLA% / Métrica % positiva (taxa)** | `inbound` | 🔵 `#93c5fd` | Linhas de SLA, % Logado, % Ocupação, qualquer métrica percentual de qualidade. |
| **Direção INBOUND / Recebidas** | `inbound` | 🔵 `#93c5fd` | Mesmo token que SLA — convivem porque não aparecem juntas. |
| **Direção OUTBOUND / Originadas** | `outbound` | 🦆 `#0d9488` | Teal escurecido. Convenção clássica call-center (inbound azul ↔ outbound teal). Vide histórico no fim do doc. |
| **Direção INTERNAL / Internas** | `total` | 🟣 `#c4b5fd` | Lavender. |
| **Total / Volume agregado** | `total` | 🟣 `#c4b5fd` | Linha "Total" em charts de volume. |
| **TMO / Tempo médio de operação** | `total` | 🟣 `#c4b5fd` | Lavender também — está OK porque TMA (verde) e TMO (lavender) aparecem juntos em dual-axis. |
| **TMA / Tempo médio de atendimento** | `answered` | 🟢 `#6ee7b7` | Métrica positiva (TMA baixo é bom, mas no chart é a métrica relacionada a atendimento). |
| **Pausa produtiva** | `answered_strong` | 🟢 `#43b085` | Tempo produtivo do operador. |
| **Pausa improdutiva** | `attention` | 🟠 `#fdba74` | Substitui `lost` em chart de jornada. |
| **Tempo livre / Neutro** | `muted` | ⚪ `#94a3b8` | Cinza azulado. |
| **Status em pause (StatusList)** | `info` | 🔷 `#67e8f9` | Cyan — não é chart recharts, é chip de status. |
| **Status disponível (StatusList)** | `success` | 🟢 `#6ee7b7` | Idem. |
| **Status busy/em chamada (StatusList)** | `warning` | 🟡 `#fde68a` | Idem. |
| **Status offline (StatusList)** | `muted` | ⚪ `#94a3b8` | Idem. |

## Pies/Donuts — categorias

Para `<DonutSummary>` e charts de distribuição categórica:

- Se os slices têm **semântica conhecida** (produtiva/improdutiva), passe cores explícitas seguindo a tabela acima.
- Se a categoria é **livre/decorativa** (top N projetos, top N departamentos), use `PIE_COLORS[i]` cíclico — paleta de 10 tons frios já balanceada.

## Tokens deprecados (não usar em código novo)

Estão em `chart-colors.ts` por compatibilidade. Marcados com `@deprecated` no JSDoc.

| Token deprecado | Por quê | Use no lugar |
|---|---|---|
| `emerald` | Alias literal de `answered`/`success` (#6ee7b7) | `answered` ou `success` (escolha por semântica) |
| `sky` | Alias literal de `inbound`/`primary` (#93c5fd) | `inbound` |
| `primary` | Genérico — não comunica nada | `inbound` (ou outro semântico) |
| `purple` | Alias literal de `total` (#c4b5fd) | `total` |
| `teal` (#5eead4) | Sem uso em nenhum chart, semântica indefinida | — |
| `failed` | Sem uso, redundante com `muted` | `muted` |
| `queue`, `ivr`, `transfer` | Sem uso em chart algum | — |
| `lost` | Substituído por `attention` em todos os charts | `attention` |

Esses tokens **continuam exportados** — código antigo segue compilando. Linter futuro pode bloquear novos usos.

## Constantes visuais canônicas

Os 4 objetos abaixo aparecem **duplicados literalmente** em [`views/CallCenterOperadoresResumo.tsx`](../src/views/CallCenterOperadoresResumo.tsx) e [`modules/queues/sla-evolution/sla-evolution-charts.tsx`](../src/modules/queues/sla-evolution/sla-evolution-charts.tsx). Quando aparecer o **3º consumidor**, extrair para `lib/chart-style.ts`:

```ts
const CHART_TOOLTIP_PROPS = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
    padding: "8px 12px",
  } as const,
  labelClassName: "font-semibold text-foreground text-xs mb-1",
  itemStyle: { padding: "2px 0" },
  cursor: {
    stroke: "hsl(var(--muted-foreground))",
    strokeOpacity: 0.4,
    strokeWidth: 1,
    strokeDasharray: "4 2",
  } as const,
};

const CHART_AXIS_TICK = {
  fontSize: 11,
  style: { fill: "hsl(var(--muted-foreground))" },
};

const CHART_LEGEND_STYLE = {
  fontSize: 12,
  paddingTop: 12,
  color: "hsl(var(--muted-foreground))",
} as const;

const CHART_GRID = {
  strokeDasharray: "1 4",
  stroke: "hsl(var(--border))",
  vertical: false,
  opacity: 0.5,
} as const;
```

Convenções relacionadas:

- `<Legend iconType="circle" iconSize={8} />` — sempre.
- `<Line/Area strokeWidth={1.5} />` — sempre 1.5, nunca 2.
- `<Bar radius={[6, 6, 0, 0]} />` — só na barra do topo do stack (a do meio é `[0,0,0,0]`).
- `<Area>` com gradiente vertical `stopOpacity={0.25}` → `0` (vide `TemporalCallChart`/`SlaRatesChart`).
- Eixos `axisLine={false} tickLine={false}` — sempre.

## Como adicionar um conceito novo

1. **Existe token semântico que represente bem?** Use-o.
2. **Não existe?** Antes de adicionar token novo:
   - Confirme que o conceito vai aparecer em ≥2 charts. Token novo para 1 chart vira lixo de paleta (vide `queue`/`ivr`/`transfer`).
   - Mantenha o estilo dessaturado/frio. Saturado só com motivo forte (igual `answered_strong` que existe para contrastar com `attention`).
3. Atualize **esta tabela** no mesmo PR que adicionar o token.

## Como adicionar um chart novo

1. Leia esta tabela.
2. Mapeie suas séries para conceitos da tabela.
3. Use o token correspondente.
4. Aplique as constantes visuais canônicas (tooltip/axis/legend/grid).
5. Se descobrir um conceito que não está aqui, atualize esta tabela ou justifique no PR.

## Nota sobre `outbound` × `warning`/`busy`

Antes de 2026-05-26 esses três tokens eram literalmente o mesmo hex (`#fde68a`). Hoje:

- `outbound` = `#0d9488` (teal escurecido — para linhas/áreas de "Originadas" em chart).
- `warning` / `busy` = `#fde68a` (gold pastel — para chips de status amarelo com fundo próprio, ex.: `StatusList`).

A divergência é proposital. **Não "consertar"** pensando que é bug:

1. Chart precisa de contraste forte sobre canvas branco/preto — pastel some no light.
2. Chips de status amarelo são parte da convenção visual (disponível/busy/pausa/offline) e têm fundo próprio que garante contraste.
3. A semântica também ficou mais clara: "outbound" não é mais sinônimo de "warning". São conceitos diferentes que coincidentemente usavam o mesmo pixel.

Mesma lógica para `PIE_COLORS[6]` que continua pastel — Cells de pie/donut têm fill sólido contornado.

## Histórico

- **2026-05-26** — primeira versão canônica. Decisões:
  - "Abandonadas" passou de `lost` (rosa) para `attention` (laranja pastel) em todos os charts.
  - "Atendidas em barras de volume" passou de `answered` (sage pastel) para `answered_strong` (verde saturado) em todos os charts.
  - "Outbound/Originadas" passou de `success` (verde) para `outbound` (gold) em todos os charts — resolve colisão com Atendidas.
  - Tokens duplicados marcados como `@deprecated`.
- **2026-05-26 (ajuste 1)** — `outbound` trocado de `#fde68a` (pale gold pastel) para `#eab308` (amarelo saturado). Razão: no tema light, contraste da linha pastel com fundo branco ficava ~1.1:1 (linha quase invisível). `warning`/`busy` mantidos no pastel original (uso em chips, não em chart).
- **2026-05-26 (ajuste 2 — atual)** — `outbound` trocado de `#eab308` (amarelo saturado) para `#0d9488` (teal escurecido). Razão: amarelo saturado resolveu contraste mas destoava do tom cold-steel da paleta. Teal é convenção clássica de call-center (inbound azul ↔ outbound teal), mantém a família fria e tem contraste ótimo em ambos os temas.
