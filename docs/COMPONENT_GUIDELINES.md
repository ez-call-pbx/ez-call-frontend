# Component Usage Guidelines

> **Regra de ouro:** Em views/módulos importe **sempre** do barrel `@/components`. Nunca importe direto de `@/components/ui/*` em código de feature — esse caminho fica reservado para os wrappers catalogados (`src/components/*.tsx`) que encapsulam o primitivo e para o `StyleGuide.tsx` (catálogo visual).

```tsx
// ✅ Faça assim — barrel único
import { Button, Card, Tabs, Popover, Skeleton } from "@/components";

// ❌ NÃO faça — vaza primitivo shadcn no código de feature
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/popover";
```

O barrel está em [`src/components/index.ts`](../src/components/index.ts). Ele re-exporta:
- Todos os componentes catalogados (Button, Card, Dialog, Tabs, Dropdown, DataTable, Loading, etc.)
- Os poucos primitivos shadcn ainda sem wrapper customizado mas em uso (Popover, Separator, Skeleton — ao catalogar, basta atualizar a re-exportação no barrel).

## Por que essa regra existe

O projeto base mantém uma camada curada em `@/components/*` que envolve os primitivos shadcn (`@/components/ui/*`) com:

- Design tokens consistentes (variants alinhadas ao tema)
- Dark mode coerente (todas as cores adaptam)
- Tooltips, loading states e affordances padronizadas
- API ergonômica (props como `variant="primary"` em vez de `variant="default"`)

Usar `@/components/ui/*` diretamente em views/módulos **vaza decisões de design** e cria inconsistências. As páginas Customers, Team, Pipeline (base) **nunca** usam `ui/*` diretamente — só os componentes em `@/components/*` que internamente compõem os primitivos.

Como referência viva, leia [src/views/StyleGuide.tsx](../src/views/StyleGuide.tsx) e [src/views/FormGuide.tsx](../src/views/FormGuide.tsx) — eles catalogam todos os componentes disponíveis.

---

## Catálogo curado em `@/components/*`

Importe sempre do barrel `@/components`. A tabela abaixo lista o que cada nome representa:

| Use isto | NÃO use isto | Notas |
|---|---|---|
| `import { Button } from "@/components/Button"` | `import { Button } from "@/components/ui/button"` | Variants curadas: `primary` / `secondary` / `ghost` / `destructive` / `outline` / `link` / `toggle` / `toggle-active`. Para "default" do shadcn use `primary`. |
| `import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card"` | `import { Card, ... } from "@/components/ui/card"` | Inclui variants `default` / `primary` / `success` / `warning` / `danger` / `info` / `purple`. |
| `import { Dialog, Confirm, ConfirmWithAwareness } from "@/components"` | `import { Dialog, ... } from "@/components/ui/dialog"` ou `from "@/components/ui/alert-dialog"` | Para confirmações simples use `<Confirm variant="danger">`. Para exclusão com checkbox de "estou ciente que sou responsável..." (padrão CRUD do EzCall) use `<ConfirmWithAwareness>` — gerencia a checkbox internamente. |
| `import { Badge } from "@/components/Badge"` | `import { Badge } from "@/components/ui/badge"` | Variants semânticas: `success`, `warning`, `danger`, etc. |
| `import { Avatar } from "@/components/Avatar"` | `import { Avatar } from "@/components/ui/avatar"` | API com `size`, fallback de iniciais. |
| `import { Tooltip } from "@/components/Tooltip"` | `import { Tooltip } from "@/components/ui/tooltip"` | Wrapper compacto. |
| `import { InfoHint } from "@/components/InfoHint"` | composição manual de `Tooltip` + ícone | Ícone "?" com tooltip para ajuda contextual. Campos de `@/components/Form` já renderizam `InfoHint` automaticamente quando recebem a prop `infoText` — use o componente direto apenas em KPIs, cabeçalhos de card ou contextos fora de form. |
| `import Pagination from "@/components/Pagination"` | (não há ui/pagination) | Default export. |
| `import { DataTable } from "@/components/DataTable"` | `import { Table, ... } from "@/components/ui/table"` | Composição compound: `DataTable.Header / Body / Row / Cell`. Props: `<Root density="comfortable"\|"compact">` (compact = px-3, para tabelas com >12 colunas/relatórios densos); `<Root variant="bordered"\|"bare">` (bare = sem moldura externa nem `bg-secondary` no header — para mini-tabelas dentro de Card/SlideOver/Dialog onde a moldura já vem do container pai); `<HeaderCell align="left"\|"center"\|"right">` e `<Cell align="left"\|"center"\|"right">`. Headers agrupados via `colSpan`/`rowSpan` nativos (ex.: `modules/queues/sla/sla-table.tsx`). Exemplos `variant="bare"`: `views/CallCenter.tsx`, `views/Pbx.tsx`, `views/Queues.tsx`, `views/CallRecords.tsx`, `modules/operator/last-events.tsx`. |
| `import { ActionBar } from "@/components/ActionBar"` | composição manual de Button + filter | Header com filtros + ações. |
| `import { BulkActionsToolbar } from "@/components/BulkActionsToolbar"` | composição manual | Toolbar para ações em massa. |
| `import { FilterDrawer } from "@/components/FilterDrawer"` | composição manual com Sheet | Drawer lateral de filtros. |
| `import { SearchableSelect } from "@/components/SearchableSelect"` | `import { Select } from "@/components/ui/select"` | Combobox com busca. Use para listas longas. |
| `import { AutoComplete } from "@/components/AutoComplete"` | composição manual | Input com sugestões. |
| `import { InputSearch } from "@/components/InputSearch"` | `<input>` cru com lupa | Input de busca padronizado. |
| `import { SubNav, PbxSubNav, ... } from "@/components/SubNav"` | composição manual | Sub-navegação por módulo. |
| `import { Tabs } from "@/components/Tabs"` | `import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"` | API compound: `Tabs.List / Trigger / Content`. Variants: `underline` (default, para páginas de detalhe) e `pill` (para filtros). |
| `import { Dropdown, RowActionsMenu, type DropdownItem } from "@/components/Dropdown"` | `import { DropdownMenu, ... } from "@/components/ui/dropdown-menu"` | `Dropdown` é genérico (API `items[]` com tipos `item`/`separator`/`label`). `RowActionsMenu` é a variação para menu de ações por linha de tabela (auto-injeta trigger ghost com `MoreVertical` e separadores entre variants). |
| `import Loading from "@/components/Loading"` | "Carregando..." cru | Spinner + mensagem. |
| `import { Alert } from "@/components/Alert"` | `<div class="bg-red-50 ...">` | Banner de alerta. |
| Formulários: `import { Form, Input, Select, Checkbox, Switch, DatePicker, Combobox, MultiSelect, MaskedInput, RadioGroup, NumberInput, Textarea, TimePicker, Days, TimeZone } from "@/components/Form"` | `import { Input } from "@/components/ui/input"` etc. | **Preferencialmente dentro de `<Form schema={zodSchema}>`.** Ver FormGuide.tsx. Os campos detectam automaticamente quando estão fora de `<Form>` (modo standalone) e aceitam `value` + `onChange`/`onValueChange` — use isso para filtros e campos isolados em vez de importar `@/components/ui/{input,select,checkbox,...}` diretamente. **`Select`: cada opção aceita `description?` opcional (`SelectOption = { value, label, description? }`) — quando presente, o item do dropdown vira 2 linhas (label forte + descrição muted) e o gatilho continua mostrando só o label em 1 linha. Retrocompatível: sem `description` = 1 linha, comportamento atual. Story `WithDescriptions` em `src/stories/form/Select.stories.tsx`; usado no campo "Resultado da tabulação" do discador.** |
| `import { EmptyState } from "@/modules/common/empty-state"` | string cru `"Nenhum X"` | Sempre com `icon` + `title` + `description`. |
| `import { ErrorMessage } from "@/modules/common/error-message"` | string cru de erro | Mensagem padronizada. |
| `import { SkeletonBar, SkeletonFullPage } from "@/modules/common/skeleton"` | `import { Skeleton } from "@/components/ui/skeleton"` | Primitivos catalogados. |
| `import { PageLoading } from "@/modules/common"` | `<Loading fullScreen>` ad-hoc | Loading de página inteira. |

## Quando `@/components/ui/*` É aceitável (temporariamente)

Apenas quando **não houver** equivalente catalogado **E** o caso de uso é específico/raro:

| `ui/*` aceitável | Por quê |
|---|---|
| `ui/tabs` | Não há `<Tabs>` curado ainda. Se for usar muito, catalogar em `@/components/Tabs.tsx`. |
| `ui/popover` | Use só quando precisar de popover puro sem ser dialog/dropdown. |
| `ui/scroll-area` | Wrapper de scroll customizado — sem equivalente. |
| `ui/accordion` | Sem equivalente catalogado. |
| `ui/command` | Para command palettes. Sem equivalente. |
| `ui/dropdown-menu` | Aceitável em tabelas (menu de ações por linha). Considere catalogar `RowActionsMenu`. |
| `ui/sheet` | Use `FilterDrawer` se for drawer de filtros. Para outros casos, ui/sheet ok. |
| `ui/separator` | Wrapper simples; aceitável. |
| `ui/radio-group` | Use `RadioGroup` de `@/components/Form` se for em formulário. Fora de form, ui/* aceitável. |
| `ui/switch` | Use `Switch` de `@/components/Form` se for em form. Fora de form, ui/* aceitável. |

## Documentação obrigatória em arquivos

Toda **view** e todo **módulo de feature** deve começar com JSDoc:

### Views (`src/views/X.tsx`)
```tsx
/**
 * <Nome> Page
 *
 * <descrição em 1-3 linhas do que a página faz>
 *
 * Funcionalidades:
 * - <feature 1>
 * - <feature 2>
 *
 * @module views/<Nome>
 */
```

### Módulos (`src/modules/<feature>/<arquivo>.tsx`)
```tsx
/**
 * <Nome do componente>
 *
 * <descrição em 1-2 linhas>
 *
 * @module modules/<feature>/<arquivo>
 */
```

### Hooks (`src/hooks/use-<nome>.ts`)
```ts
/**
 * Hook: use<Nome>
 *
 * <o que ele provê e quando usar>
 *
 * @module hooks/use-<nome>
 */
```

### API services (`src/lib/api/<nome>.ts`)
```ts
/**
 * <Nome> API service
 *
 * Endpoints: <lista de rotas backend>
 * Adapters: <referência ao BACKEND_ALIGNMENT_TODO.md §X se houver>
 *
 * @module lib/api/<nome>
 */
```

## Migração: ui/button → @/components/Button

Mapeamento de variants:

| ui/button | @/components/Button |
|---|---|
| `variant="default"` ou sem variant | `variant="primary"` |
| `variant="destructive"` | `variant="destructive"` |
| `variant="outline"` | `variant="outline"` |
| `variant="secondary"` | `variant="secondary"` |
| `variant="ghost"` | `variant="ghost"` |
| `variant="link"` | `variant="link"` |
| `size="default"` ou sem | `size="md"` |
| `size="sm"` | `size="sm"` |
| `size="lg"` | `size="lg"` |
| `size="icon"` | `size="icon"` |

## Checklist antes de criar/editar componente

1. Existe um catalogado em `@/components/*`? **Use.**
2. Está usando algo de `@/components/ui/*` em view/módulo de feature? **Justifique** — só ok se não houver curado.
3. View ou módulo novo? **Adicione JSDoc no topo.**
4. Componente novo com lógica de UI? **Considere catalogar** em `@/components/*` e atualizar StyleGuide.tsx.

## Tech debt: ui/* usages remaining

Veja [BACKEND_ALIGNMENT_TODO.md](./BACKEND_ALIGNMENT_TODO.md) para débito de API. Para débito de UI, o estado atual após a refatoração:

### ✅ Migrados (zero usos em código de feature)

- `ui/button` → `Button` (24 arquivos)
- `ui/tooltip` → `Tooltip`
- `ui/table` → `DataTable`
- `ui/tabs` → `Tabs` (com variantes `underline` e `pill`)
- `ui/dropdown-menu` → `Dropdown` + `RowActionsMenu` (10 tabelas + theme switcher migrados)
- `ui/alert-dialog` + `ui/checkbox` (em CRUD com awareness) → `ConfirmWithAwareness` (7 views CRUD migradas)
- `ui/popover` → re-exportado pelo barrel (uso via `import { Popover } from "@/components"`)
- `ui/separator` → re-exportado pelo barrel
- `ui/skeleton` → re-exportado pelo barrel

### ⚠️ Pendente

_Nenhum item pendente._ Todos os campos de formulário que aparecem fora de
`<Form>` (filtros, drawers, dialogs) usam os campos catalogados em
`@/components/Form` no modo standalone (props `value` + `onValueChange`/`onChange`).

### 🟢 Encapsulado (uso interno, não vazado para feature)

- `ui/skeleton` em `src/modules/common/skeleton.tsx` — wrapper interno que expõe `SkeletonBar` / `SkeletonFullPage`. Esse arquivo **deve** importar o primitivo (é o wrapper).
- `ui/checkbox` em `src/components/Dialog.tsx` — encapsulado dentro do `ConfirmWithAwareness`. Consumidores externos não veem.
- `ui/tooltip`, `ui/dialog`, `ui/alert-dialog`, `ui/dropdown-menu`, `ui/tabs` etc. em `src/components/*.tsx` — encapsulados dentro dos respectivos wrappers catalogados.

### 🔜 Sem equivalente catalogado (primitivos a catalogar conforme demanda)

`ui/accordion`, `ui/sheet`, `ui/scroll-area`, `ui/command`, `ui/radio-group`, `ui/switch`. Ainda não usados em código de feature do EzCall. Se forem necessários no futuro, **catalogar primeiro** em `@/components/*.tsx` e adicionar a re-exportação no barrel.
