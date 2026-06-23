# Toggle Tabela ↔ Cards — Design

> Spec da feature de alternância de visualização (tabela ↔ cards) em listagens CRUD do `ez-call-frontend`.
> Data: 2026-06-22.

## Problema

Algumas listagens CRUD ficam visualmente pobres no formato de tabela. Queremos oferecer ao usuário a opção de alternar entre **tabela** (atual) e **cards** (nova), via um toggle no header.

## Princípio que delimita o escopo

A escolha tabela vs. card é sobre **a tarefa do usuário**, não estética:

- **Tabela** serve ao *scan vertical* — comparar a mesma coluna entre linhas ("qual fila tem pior SLA?"). É insubstituível em relatórios densos com muitas colunas numéricas.
- **Card** serve à *leitura por unidade* — entender uma entidade de relance ("quem é esse operador?"). Brilha quando cada linha é uma **entidade nomeada** com poucos campos.

Empilhar 10–13 colunas numéricas em cards destrói o scan vertical sem ganho. Por isso a feature cobre **só listagens CRUD de entidades**, nunca relatórios/registros densos.

## Escopo

### MVP (4 telas)

| Tela | View | Arquivo |
|---|---|---|
| PABX → Ramais | `PbxRamais` | `src/views/PbxRamais.tsx` |
| Call Center → Operadores | `CallCenterOperadores` | `src/views/CallCenterOperadores.tsx` |
| Discador → Campanhas | `Discador` | `src/views/Discador.tsx` |
| PABX → Departamentos | `PbxDepartamentos` | `src/views/PbxDepartamentos.tsx` |

Padrão validado nessas 4; replicar para o resto do Grupo A depois (Projetos, Pausas, Lista Telefônica, Usuários; Filas exige tratar o caso "sem filtro").

> **Atualização 2026-06-22 — Fase 2 IMPLEMENTADA:** o toggle foi estendido para as 5 telas restantes do Grupo A (Projetos, Pausas, Filas, Lista Telefônica, Usuários), totalizando 9 listagens. Em Filas (sem botão de filtro) o toggle entra depois do "Novo" (`Separator`+`ViewToggle`). Pendente de Fase 2: dropdown de ordenação no modo card e auto-switch responsivo.

### Fora do MVP

- **Grupo B — relatórios/registros densos:** Registros (Recebidas/Realizadas/Internas), Relatórios Analítico/Sintético/Operacional/Pausas/Desbloqueios (PBX + CC), Filas SLA + SLA Evolution. **Não recebem a feature** (cards prejudicam a comparação tabular, que é a função dessas telas).
- **Grupo C — tabelas aninhadas:** membros de fila, abas do detalhe da campanha, monitoramento ao vivo, modais. Não têm header/`ActionBar` próprio.
- **Filas → Gestão** (`QueuesFilas`): é Grupo A, mas não tem botão de filtro (só "Novo"). Fica para depois do MVP.
- **Seleção em massa nos cards:** nenhuma das 4 telas do MVP usa `SelectCell`/`BulkActionsToolbar` hoje (verificado por grep) → não há o que migrar.
- **Troca automática por responsividade:** o modo respeita a escolha do usuário; sem auto-switch para cards no mobile no MVP (as tabelas já têm scroll horizontal). Fase 2.
- **Dropdown de ordenação no modo card:** Fase 2 (ver "Decisões"). 

## Arquitetura

### Princípio central: o toggle troca o *renderer*, não a fonte de dados

`useGenericData` (filtros, paginação, sort, sync de URL) é **view-agnostic** — entrega o mesmo `data[]`. Tabela e cards são duas formas de pintar o mesmo array. Consequência: **filtros, paginação e sort continuam idênticos nos dois modos, sem código extra**. A tela faz apenas:

```tsx
{view === "table" ? <DataTable ...> : <EntityCardGrid items={data} ...>}
```

### Componentes novos (catalogados em `src/components/`)

1. **`ViewToggle`** — segmented control com dois ícones (tabela / cards). Entra no `ActionBar`, **imediatamente antes** do `<XFilters>` (último filho), respeitando a ordem canônica do `AGENTS.md` (`[Novo] [Separator] [aux] [ViewToggle] [Filtro]`). Props: `value: "table" | "cards"`, `onChange`. Render visual = ButtonGroup do `ActionBar` (botões grudados, estado ativo destacado).

2. **`EntityCard`** — shell com slots:
   - `eyebrow` (opcional, ex.: ramal em fonte mono) + título grande
   - linha de status: `badge` (via `TonePill`/`Badge` catalogado) + `meta` (chips/texto)
   - `actions` → `RowActionsMenu` (kebab) no canto superior direito
   - `onClick` opcional no corpo do card (navegação/edição)

3. **`EntityCardGrid`** — grid responsivo `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`; recebe `items[]` + uma função `renderItem(item) → props do EntityCard` (o "mapa fino"). Cuida de loading (skeleton cards) e empty (delega ao `EmptyState` que a tela já passa).

> **Obrigatório (AGENTS.md §1):** `ViewToggle`, `EntityCard` e `EntityCardGrid` são componentes catalogados → cada um ganha story no Storybook (toda prop nova com `argType` + ao menos 1 story) e `npm run ds:update` para regenerar `mcp-server/data/components.json` + screenshots.

### Uso fino por tela

Cada tela do MVP adiciona:

```tsx
const [view, setView] = usePreference<"table" | "cards">("view:ramais", "table");
// no ActionBar: <ViewToggle value={view} onChange={setView} /> antes do <RamaisFilters />
// no corpo: view === "cards" ? <EntityCardGrid items={data} renderItem={ramalToCard} /> : <DataTable .../>
```

A função `*ToCard` (ex.: `ramalToCard`) vive na própria view (ou em `src/modules/<feature>/`) e mapeia a entidade para os slots do `EntityCard`.

### Persistência

Estado do toggle persiste **por usuário** via `usePreference` (namespace por `uid` do JWT — proibido `localStorage` direto, regra do projeto). Chave por tela: `view:<tela>` (ex.: `view:ramais`, `view:operadores`, `view:campanhas`, `view:departamentos`). Default: `"table"`.

## Mapeamento de campos (slots do card por entidade)

| Entidade | eyebrow | título | badge status | metadados | clique no card |
|---|---|---|---|---|---|
| **Ramal** | `1001` (mono) | Nome | — (sem status na tabela) | Departamento | — (não clicável) |
| **Operador** | `1001` (mono) | Nome | Ativo/Inativo | Projeto · Turno | — (não clicável) |
| **Campanha** | — | Nome | Status + tipo (Preditivo/URA/…) | Projeto · "atualizada há…" | **navega p/ detalhe** (`/dialer/campaigns/[id]`) |
| **Departamento** | — | Nome | Ativo/Inativo | `N ramais` (contador) | — (não clicável) |

**Clique no card = mesma ação do clique na linha hoje.** Na prática (confirmado lendo os 4 table-modules): só a tabela de **Campanhas** tem linha clicável → o card de campanha navega para o detalhe. As linhas de Ramal/Operador/Departamento **não são clicáveis hoje** (ações só pelo kebab) → os cards dessas 3 entidades também **não são clicáveis**. As ações (Editar/Excluir/Resumo) ficam no `RowActionsMenu` (kebab) do card — reusa o componente catalogado, mesmas `actions[]` da tabela. **(Fase 2:** ao estender para Projetos/Pausas/etc., siga a mesma regra — espelhe o clique da linha existente, não invente clique novo.)

## Fluxo de dados

```
useGenericData (filtros/sort/página/URL)  ──>  data[]
                                                 │
                         view (usePreference) ───┤
                                                 ▼
                       view==="table" ? <DataTable rows={data}>
                                       : <EntityCardGrid items={data} renderItem={*ToCard}>
                                                 │
                                                 ▼
                                  <Pagination pagination={pagination}>  (igual nos dois modos)
```

- Filtros (`FilterDrawer`), busca, paginação e sync de URL: **inalterados** — operam sobre `data`, não sobre a apresentação.
- Sort: o modo card **herda** a ordenação corrente (sort/default vindo da tabela). Sem UI de sort no card no MVP.

## Estados

- **Loading:** `EntityCardGrid` renderiza N skeleton cards (espelha as 5 linhas skeleton da tabela). Reusa `SkeletonBar`.
- **Empty:** delega ao mesmo `EmptyState` (icon + title + description) que a tela já usa na tabela.
- **Erro de fetch:** inalterado — tratado pelo hook/SWR como hoje; o toggle não muda o tratamento.

## Testes / verificação

- **Gate obrigatório:** `npx tsc --noEmit` limpo após cada etapa.
- **Storybook:** stories de `ViewToggle`, `EntityCard`, `EntityCardGrid` (estados: com/sem badge, com/sem eyebrow, loading, clicável vs. estático).
- **Validação visual (Playwright):** nas 4 telas, alternar tabela↔cards e conferir em tema **claro e escuro**; conferir que filtro + paginação seguem funcionando no modo card; conferir persistência (recarregar a página mantém o modo).

## Decisões registradas

1. **Shell compartilhado + mapa fino** (escolhido) — em vez de card genérico por config de coluna (uniforme demais) ou bespoke por entidade (4 componentes, risco de drift). Mesma filosofia do `DataTable`: shell consistente, conteúdo sob medida, um único lugar para espaçamento/grid/responsivo.
2. **Tabela é o default**; cards opt-in, persistido por usuário.
3. **MVP de 4 telas**, não o Grupo A inteiro — provar o padrão antes de escalar.
4. **Relatórios densos (Grupo B) excluídos por princípio**, não por esforço.
5. Sort no card e auto-switch responsivo → **Fase 2**.

## Fases futuras (não implementar agora)

- **Fase 2:** dropdown de ordenação no modo card; replicar para o resto do Grupo A (Projetos, Pausas, Lista Telefônica, Usuários, Filas com tratamento do caso "sem filtro").
- **Fase 3 (avaliar):** auto-switch para cards abaixo de um breakpoint, sobrescrevendo a preferência só visualmente.
