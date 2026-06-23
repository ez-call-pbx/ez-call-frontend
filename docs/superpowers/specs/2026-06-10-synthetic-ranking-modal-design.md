# Modal de Ranking do Sintético (PBX + CC) — Design

- **Data:** 2026-06-10
- **Status:** Aprovado (aguardando review do spec)
- **Escopo:** Frontend (`ez-call-frontend`). Backend sem alteração de código.
- **Áreas afetadas:** Relatório Sintético PBX e Relatório Sintético Call Center.

---

## 1. Motivação

Os relatórios Sintéticos (PBX e CC) apresentam, em forma de **tabela**, os KPIs já
agregados por ramal/agente sobre o período selecionado. Tabela responde mal à pergunta
de gestão *"quem se destaca e quem precisa de atenção nesta métrica?"* — exige ordenar
coluna a coluna e ler números.

Esta feature adiciona uma **visão comparativa em gráficos**: a partir da própria tela do
Sintético, o gestor abre um modal com **um gráfico de comparação por métrica**, pondo
todos os agentes/ramais lado a lado e ordenados naquela métrica.

### Por que NÃO é redundante com o que já existe

- **Resumo do Operador / Resumo do Ramal** (`AgentSummaryController` /
  `ExtensionSummaryController`): respondem *"como ESTE agente andou ao longo do tempo?"*
  — série temporal por dia/semana de **um** ramal. É o eixo **temporal de um indivíduo**.
- **Tabela do Sintético**: lista plana de todos os ramais no período. É o **dado bruto**.
- **Este Ranking** (novo): comparação **entre ramais** num período fixo — o eixo
  **cross-ramal**. Não existe hoje em nenhuma tela.

Os três usam os mesmos dados, mas respondem a perguntas diferentes.

## 2. Objetivo e não-objetivos

**Objetivo:** dado o período já selecionado no Sintético, exibir num modal um gráfico de
barras horizontais por **tipo de referência** (métrica), comparando os agentes/ramais.

**Não-objetivos (YAGNI):**

- Endpoint de ranking server-side (só se a cardinalidade de ramais explodir — ver §7).
- Export do ranking (XLSX/imagem).
- Série temporal (já é o Resumo).
- Drill do gráfico → Resumo do ramal clicado (bom *v2*, fora deste escopo).
- Persistência de preferências do modal (ordem, top-N expandido).

## 3. UX

### 3.1 Entrada

Um botão com ícone de gráfico na `ActionBar`, **ao lado do gatilho do FilterDrawer**, em:

- [PbxRelatorioSintetico.tsx](../../../src/views/PbxRelatorioSintetico.tsx)
- [CallCenterRelatorioSintetico.tsx](../../../src/views/CallCenterRelatorioSintetico.tsx)

Clicar abre o `SyntheticRankingModal`, passando o `reportType` e o **período atual** da
tela (`start_date` / `end_date`).

### 3.2 Modal

- Dialog largo (`max-w-6xl`), título *"Ranking — Sintético {PBX|Call Center}"* + a faixa
  de período (`dd/mm/aaaa – dd/mm/aaaa`).
- Conteúdo: **um gráfico de barras horizontais por tipo de referência**, empilhados
  verticalmente (todos visíveis ao abrir — sem abas, sem seletor de métrica).
  - PBX → **3 gráficos**: Chamadas, Tempo falado, TMA.
  - CC → **5 gráficos**: os 3 acima + Produtividade + TMO.
- Cada gráfico:
  - Barras horizontais, uma por agente/ramal, rótulo = `ramal · nome`, valor formatado
    ao final da barra.
  - **Top 5 por padrão**; affordance **"ver mais"** expande para **todos** os ramais
    (área rolável dentro do gráfico). Recolhe de volta para 5.
  - Ordenação **neutra**: maior valor no topo, para TODAS as métricas (inclusive
    TMA/TMO — sem conotação de "melhor"; ver §4).
  - Cabeçalho do gráfico mostra a métrica + contagem ("N ramais").

Mockup (gráfico "Tempo falado"):

```
┌─ Tempo falado — comparação por ramal ──────────────┐
│ 1004 Maria   ███████████████████████████  22h10  │
│ 1001 João    ██████████████████████       19h02  │
│ 1002 Ana     █████████████████            15h40  │
│ 1007 Pedro   ████████████                 11h18  │
│ 1009 Lia     ████████                      8h05  │
│                                    [ ver mais ▾ ] │
└────────────────────────────────────────────────────┘
```

### 3.3 Estados

- **Loading:** skeleton por gráfico.
- **Vazio:** "Sem dados no período."
- **Erro:** mensagem de erro padrão + retry do SWR.

## 4. Catálogo de métricas (config que dirige o modal)

Cada métrica é declarada como `{ key, label, field, format, direction }`. Todos os
campos **já vêm no payload** do endpoint sintético — o modal não calcula agregação, só
ordena e fatia.

### PBX (`report_synthetic` via `/pbx/reports/synthetic/`)

| key          | label         | campo (JSON) | format   | ordem        |
| ------------ | ------------- | ------------ | -------- | ------------ |
| `calls`      | Chamadas      | `call_total` | inteiro  | maior no topo |
| `talk`       | Tempo falado  | `billsec`    | duração  | maior no topo |
| `tma`        | TMA           | `tma`        | duração  | maior no topo |

### Call Center (`report_synthetic_cc` via `/callcenter/reports/synthetic/`)

PBX (os 3 acima) **+**:

| key            | label         | campo (JSON)                    | format   | ordem         |
| -------------- | ------------- | ------------------------------- | -------- | ------------- |
| `productivity` | Produtividade | `logged_occupation_productive`  | percent  | maior no topo |
| `tmo`          | TMO           | `tmo`                           | duração  | maior no topo |

**Formatação e rótulos reutilizam os mesmos formatadores já usados pela tabela do
Sintético** ([pbx-synthetic-table.tsx](../../../src/modules/pbx/reports/pbx-synthetic-table.tsx),
[cc-synthetic-table.tsx](../../../src/modules/call-center/reports/cc-synthetic-table.tsx))
— garante consistência de valores (ex.: `sec2time` para durações, `%` para ocupação).

> **Ranking é comparação NEUTRA, sem conotação de bom/ruim.** Todas as métricas
> ordenam com o maior valor no topo. **TMA/TMO NÃO são "menor é melhor"** — não há
> pódio de "melhor"; o gráfico só compara os ramais. O campo `direction` existe (a
> função `buildRanking` suporta `lower`), mas hoje nenhuma métrica usa — é ponto de
> extensão, não comportamento atual.

## 5. Arquitetura / fluxo de dados

```
[Sintético PBX/CC]  ──clica ícone gráfico──▶  <SyntheticRankingModal reportType period>
        │                                            │
   start/end da tela ───────────────────────────────┤  useSyntheticRanking (SWR, 1 fetch)
                                                      ▼
                 GET /{pbx|callcenter}/reports/synthetic/
                     ?mode=total&limit=<ALL>&start_date&end_date
                                                      │
                                   rows[] (1 por ramal, já agregado)
                                                      ▼
        por métrica de RANKING_METRICS[reportType]:
            rows
              .filter(elegível)           // ex.: averages excluem call_total==0
              .sort(field, direction)
              .slice(0, expandido ? ∞ : 5)
              → <RankingChart>
```

### Regras de inerência de filtros

- **Força `mode=total`** (ignora o modo da tabela): ranking é "1 valor por ramal". Se a
  tabela estiver em `full`/`type` (várias linhas por ramal), o modal ainda assim pede a
  linha TOTAL.
- **Herda apenas o período** (`start_date`/`end_date`). **Ignora** filtro de
  `extension`/`name` (ranking de 1 ramal é degenerado). Exibir aviso sutil:
  *"O ranking considera todos os ramais do período."*
- O filtro de **tipo** (`type`) **não se aplica** em `mode=total` — o TOTAL já consolida
  os tipos. (Decisão: não herdar `type`.)

### Por que client-side

O `ORDER BY` dos endpoints sintéticos é fixo em `extension ASC` como chave primária
(agrupador visual); o sort do usuário é **inerte** em `mode=total` (1 linha por ramal).
Logo não há ranking server-side hoje. Trazer todos os ramais (pré-agregados, cardinalidade
pequena) e ordenar no front é o shape natural — e deixa trocar top-N/expansão instantâneo,
sem round-trip.

## 6. Componentes (frontend)

| Componente / arquivo                                   | Papel                                                                                          |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `SyntheticRankingButton`                               | Ícone de gráfico na ActionBar das 2 views de Sintético; abre o modal.                          |
| `SyntheticRankingModal` (compartilhado)                | Dialog `max-w-6xl`. Props: `reportType: 'pbx' \| 'cc'`, `range: {start_date,end_date}`, `open`, `onOpenChange`. Renderiza um `RankingChart` por métrica de `RANKING_METRICS[reportType]`. |
| `RankingChart`                                          | Gráfico de barras horizontais (recharts) p/ uma métrica. Props: `metric`, `rows`. Top-5 + "ver mais". Ordena por `direction`. |
| `useSyntheticRanking(reportType, range)`               | Hook SWR (espelha `useSlaTimeseries`). Chama o endpoint do tipo com `mode=total&limit=<ALL>`. Key: `synthetic-ranking:${reportType}:${start}:${end}`. |
| `RANKING_METRICS`                                       | Config declarativa por `reportType` (§4) — fonte de verdade das métricas, formatos e direção.   |

Reuso:

- Cores via paleta canônica de [CHART_COLORS.md](../../CHART_COLORS.md).
- Padrão de fetch/hook espelha `useSlaTimeseries`
  ([use-queues.ts](../../../src/hooks/use-queues.ts)) e a chamada de API espelha
  `queuesApi.slaTimeseries` ([queues.ts](../../../src/lib/api/queues.ts)), inclusive
  `withPresentation` para o modo apresentação.
- Métodos de API existentes (`pbxApi.getSynthetic` / `callCenterApi.getSynthetic`) podem
  ser reaproveitados passando a query string `mode=total&limit=<ALL>&start_date&end_date`,
  ou encapsulados num método dedicado `getSyntheticRanking(...)` para clareza.

## 7. Backend

**Sem alteração de código.** Reusa `ReportCallCenterController::synthetic` e
`ReportPbxController::synthetic`.

- **Validar na implementação** que `?limit=<alto>` não é capado pelo `paginationParam`
  (aparenta não ter teto). Se houver teto, ajuste de 1 linha (não endpoint novo).
- **Extensão futura (fora de escopo):** se a cardinalidade de ramais crescer a ponto de
  "trazer todos numa página" pesar, criar endpoint `/.../synthetic/ranking` que ordena
  server-side e devolve top-N por métrica.

## 8. Casos de borda

- **Médias ruidosas:** rankings de TMA/TMO **excluem** ramais com `call_total == 0`
  (evita divisão por zero e distorção de quem teve 1 chamada).
- **Empates:** ordem estável; desempate por `extension`.
- **Filtro de ramal ativo na tela:** ignorado pelo modal (ver §5) + aviso.
- **z-index de tooltip/popover dentro do Dialog:** Radix injeta `z-index:50` inline no
  popper; já há fix global em `globals.css`
  (`[data-radix-popper-content-wrapper]{z-index:70 !important}`). Tooltips do recharts não
  usam esse wrapper, mas qualquer popover auxiliar (ex.: menu "ver mais") deve respeitar.
- **Período longo:** o range do Sintético já é limitado a ~1 mês pelo `DateRangePicker`;
  o modal herda o mesmo range, então o volume é o mesmo da tabela.

## 9. Decisões em aberto / a confirmar no review

- **Toggle Melhores ⇄ Piores** no header do modal (vira o pódio em "lista de atenção").
  *Recomendado incluir* (metade do valor de gestão, custo baixo) — manter ou cortar?
- **Top-N default = 5** (confirmado); "ver mais" expande para todos. Manter 5?

## 10. Plano de validação

- **Unit/lógica:** ordenação por direção (maior/menor), exclusão de `call_total==0` nos
  averages, top-N + expansão.
- **Integração (Playwright):** abrir o modal a partir de cada Sintético, conferir nº de
  gráficos (3 PBX / 5 CC), que os valores batem com a tabela para um mesmo ramal/período,
  e o "ver mais".
- **Manual:** período real em homolog; comparar 2–3 ramais contra a tabela do Sintético
  (paridade de número), checar formatação (durações/%), estados vazio/erro.
```

