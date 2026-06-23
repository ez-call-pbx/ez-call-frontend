# Instruções para IA e Desenvolvedores — Frontend EZCRM

Este documento é a referência central para manter **consistência de componentes, layout e padrões** no frontend. Qualquer tarefa de criação ou alteração de UI deve seguir estas regras.

---

## 1. Componentes: regra de ouro

- **`src/components/ui/`** — Componentes base (shadcn/ui). **NÃO ALTERAR.** Tratar como somente leitura.
- **Componentes pai** — Ficam em `src/components/` (e `Form/`, `Form/Fields/`). Eles recebem as props, aplicam o padrão do sistema e repassam para os componentes em `ui/`. **Sempre usar estes** nas views e módulos.

Objetivo: padronizar e centralizar em um só lugar. Se precisar mudar aparência ou comportamento, altere o componente pai, nunca o arquivo em `ui/`.

**Ao criar ou alterar um componente pai, atualizar Storybook + catálogo MCP é OBRIGATÓRIO.** A regra vale para os arquivos na **raiz de `src/components/*.tsx`** (componentes catalogados) e para os campos de formulário em **`src/components/Form/Fields/*`** — **não** se aplica a `ui/` (somente leitura) nem a helpers internos em subpastas. A cada mudança de API ou comportamento desses componentes:

1. **Story:** crie ou atualize a story em `src/stories/**`. Toda prop nova ganha um `argType` e **ao menos uma story** que a demonstre. Props que só funcionam dentro de `<Form>` (ex.: `DatePicker editable`) usam `render` envolvendo num `<Form>` mínimo, não os args standalone. Não use `name` custom na story se quiser que o screenshot gerado bata com o catálogo (o arquivo é nomeado pelo nome do export).
2. **MCP:** rode `npm run ds:update` (regenera Storybook estático + `mcp-server/data/components.json` + screenshots). Use `npm run ds:update:fast` para regenerar só o `components.json` quando não for possível capturar imagens. **`components.json` e os PNGs são gerados — nunca editar à mão.** (Pré-requisito da captura: `npx playwright install chromium`.)
3. **Docs:** se for um padrão/prop novo e relevante, documente aqui e no `FormGuide.tsx`/`StyleGuide.tsx`.

Sem isso, o MCP (`list_components` / `get_component` / `get_screenshot`) e o Storybook ficam desatualizados e a próxima IA reinventa o que já existe.

---

## 2. O que usar em cada caso

| Uso                                       | Componente                    | Importar de                                                          |
| ----------------------------------------- | ----------------------------- | -------------------------------------------------------------------- |
| Botão                                     | Button                        | `@/components/Button`                                                |
| Modal / diálogo                           | Dialog                        | `@/components/Dialog`                                                |
| Alerta (mensagem + OK)                    | Alert                         | `@/components/Alert`                                                 |
| Modal com campo de texto (confirmar ação) | InputDialog                   | `@/components/Dialog`                                                |
| Card                                      | Card                          | `@/components/Card`                                                  |
| Formulário (wrapper + react-hook-form)    | Form                          | `@/components/Form`                                                  |
| Campos de formulário                      | Input, Select, TextArea, etc. | `@/components/Form/Fields` ou `@/components/Form/Fields/Input`, etc. |
| Paginação                                 | Pagination                    | `@/components/Pagination`                                            |
| Tooltip                                   | Tooltip                       | `@/components/Tooltip`                                               |
| Ajuda contextual (ícone "?" + tooltip)    | InfoHint                      | `@/components/InfoHint` (auto em campos de Form com `infoText`)      |
| Layout com sidebar (persistente)          | Layout, Sidebar               | `@/components/Layout`, `@/components/Sidebar` (montado no segment layout — ver §2.1) |
| Título + ações da página no header        | PageHeader                    | `@/components/PageHeader` (ver §2.1)                                 |
| Filtros em listagens (SlideOver)          | FilterDrawer                  | `@/components/FilterDrawer`                                          |
| Toolbar de ações em massa                 | BulkActionsToolbar            | `@/components/BulkActionsToolbar`                                    |
| Conjunto de ações no header               | ActionBar                     | `@/components/ActionBar`                                             |

**Formulários:** usar sempre `Form` + campos de `Form/Fields` (Input, TextArea, Select, Checkbox, Switch, DatePicker, TimePicker, RadioGroup, Combobox, ComboboxMultiple, NumberInput, MaskedInput, etc.). Não usar `<input>` ou componentes de `ui/` soltos; eles não integram com o Form e quebram o padrão.

**Data: `DatePicker`, não `MaskedInput`.** Para qualquer campo de data, use `DatePicker`. Quando a data for **opcional/limpável** (ex.: vigência início/fim), passe a prop `editable`: renderiza input mascarado `dd/mm/aaaa` (clicar no **campo** ou no **ícone** abre o calendário; campo vazio limpa o valor), mas **guarda `YYYY-MM-DD`** no Form. **Nunca** use `MaskedInput type="date-dd-mm-yyyy"` para datas — ele gravaria o texto mascarado no campo (precisamos de ISO) e traz `FormControl` próprio (duplicaria). O `DatePicker.editable` reusa a *primitiva* `useMaskito` + a const `DATE_DD_MM_YYYY_MASK` (fonte única, exportada do `MaskedInput`) e o `Input` catalogado.

**Alertas e modais:** usar `Alert` (info/success/warning/error), `Dialog` (conteúdo livre + footer), `InputDialog` e `Confirm` (ambos importar de `@/components/Dialog`). Não criar novos padrões de modal ou alerta.

**Filtros em listagens:** TODA listagem CRUD usa `FilterDrawer` (SlideOver) no `Layout.actions`, nunca toolbar inline. Cada módulo cria seu `[entity]-filters.tsx` que encapsula o `FilterDrawer` com seus campos específicos. Filtros são enviados ao backend via `applyFilters` do hook (`useGenericData`), nunca aplicados localmente. Ver `Patterns/Filtros em Listagens` no Storybook.

**URL como fonte de verdade (padrão):** por padrão (`syncUrl: true`), `useGenericData` sincroniza filtros, sort e página com a URL via query params. Isso garante: (1) refresh mantém estado, (2) URLs compartilháveis para suporte/debug, (3) back/forward do browser funciona. Para desabilitar em casos específicos (listagens dentro de dialog/modal), passe `syncUrl: false` ao hook. Imutáveis (`immutableFilters`) e chaves em `excludeFromUrl` nunca vão para a URL.

**3 categorias de filtros em `useGenericData` (não confundir):**

| Opção | Semântica | Caso de uso canônico |
|---|---|---|
| `immutableFilters: Record<string,string>` | Valor **fixo** sempre imposto. Usuário não muda, NÃO vai para a URL, sobrevive ao `clearFilters`. | `organization_id` em listas multi-tenant. |
| `hiddenFilterKeys: string[]` | **Visual**: oculta a chave do contador/chips de filtros ativos. NÃO afeta semântica nem clear. | `start_date`/`end_date` em relatórios — usuário não vê "data" como chip, porque está no DateRangePicker (ambiente da página). |
| `preservedOnClearKeys: string[]` | **"Limpar Filtros" preserva o valor ATUAL** dessa chave (usuário pode mudar, mas o botão não destrói). | `start_date`/`end_date` em relatórios — "Limpar" deve mexer só nos filtros do drawer, não no range temporal. |

**Para `start_date`/`end_date` em relatórios, declare AS DUAS:** `hiddenFilterKeys` (esconde do contador) + `preservedOnClearKeys` (não destrói no clear). Padrão aplicado em `useIncomingCallRecords`/`useOutgoingCallRecords`/`useInternalCallRecords`/`useSlaReport` e nos hooks `useCcAnalyticReport`/`useCcSyntheticReport`/`useCcPausesReport`/`useCcUnlocksReport`/`usePbxAnalyticReport`/`usePbxSyntheticReport`. Convenção: declarar uma constante local `REPORT_DATE_FILTERS = ["start_date", "end_date"]` no hook e reusar nas duas opções.

**Seleção em massa:** para tabelas com checkbox de seleção, use os helpers do `DataTable`: `DataTable.SelectAllHeaderCell` (com suporte a estado `indeterminate`) e `DataTable.SelectCell`. Para as ações em massa (excluir, tag, etc.), use `BulkActionsToolbar` acima da tabela — ele aparece/some automaticamente baseado em `count`. Ver `Patterns/Tabela com Ações → Com Seleção em Massa`.

**Ações no header (Layout.actions):** use sempre `ActionBar` para agrupar os botões — nunca um `<div className="flex items-center space-x-3">` inline. O `ActionBar` renderiza visualmente como um **ButtonGroup** (botões grudados, cantos arredondados apenas nas pontas). Para separar grupos visualmente (ex: botão primário vs ações secundárias), use `ActionBar.Separator`. Ver story `Components/ActionBar`.

**Ordem canônica dos filhos do `ActionBar`** (da esquerda para a direita):

1. **Esquerda** — botão de **ação primária** (criar/adicionar registro): `Novo`, `Adicionar`, etc. Em listas CRUD. Em telas de relatório (sem criação), esta posição fica vazia e o próximo grupo desliza para a esquerda.
2. **Meio** — controles auxiliares: `DateRangePicker`, botão `Baixar` (exportar), pickers de período, etc. Tudo que não é nem criação primária nem filtro.
3. **Direita** — botão de **filtro** (`<XFilters>` que abre o `FilterDrawer`). Sempre o último filho.

Use `<ActionBar.Separator />` entre o grupo da esquerda (criação) e o resto, quando aplicável (padrão em CRUDs).

Exemplos:

- **CRUD list**: `[Novo] [Separator] [XFilters]`
- **Report com download**: `[DateRangePicker] [Baixar] [XFilters]`
- **Call Records**: `[DateRangePicker] [XFilters]`
- **Dashboard com ação singular**: `[Reload Core]` (sem filtros, só uma ação solta)

**Paginação:** o componente `Pagination` recebe um único prop `pagination: PaginationState` (objeto com `total`, `limit`, `page`, `totalPages`, `hasNext`, `hasPrev`), NÃO props avulsas. Sempre passe o objeto `pagination` retornado pelo hook (`useCustomers`, `useTeam`, etc.):

```tsx
<Pagination pagination={pagination} onPageChange={goToPage} />
```

Se precisar mostrar o `Pagination` mesmo com uma página só (ex: em demos no StyleGuide), use `alwaysVisible`. Em qualquer CRUD real, **não use** esse prop — a paginação deve sumir quando não faz sentido.

**Cache de listas/itens (frontend):** use os helpers em `@/hooks/use-generic-cache` dentro dos hooks de action de cada entidade — nunca importe `mutate` do SWR direto:

| Helper | Uso |
|---|---|
| `invalidateAllForPrefix(prefix, related?)` | Após create/bulk — invalida todas as listas |
| `invalidateItemForPrefix(prefix, id, related?)` | Após delete individual — remove item + invalida listas |
| `updateItemForPrefix(prefix, id, data)` | Após update — optimistic update sem revalidar |
| `removeItemFromCache(prefix, id)` | Em bulk — remove item sem invalidar listas |
| `refetchKey(key)` | Força revalidação de uma key específica |
| `getItemCacheKey(prefix, id)` | Gera a chave padrão de cache por item |

Esses helpers são usados automaticamente pelo `useGenericData` quando o hook expõe `refetch`, `invalidateAll`, `invalidateItem`, `updateItem` para os consumidores. Para actions custom (ex: `createAction` no `use-customers.ts`), importe e use direto — padrão consistente em todo o projeto.

**Mutations no hook da entidade (padrão obrigatório):** toda operação que muda estado no backend (create, update, delete, ativação, bulk*, etc.) **deve** viver dentro do hook (`use-customers.ts`, `use-team.ts`). A view nunca chama a API REST direto nos handlers. Isso garante:

1. **Cache invalidado automaticamente** — cada action chama `invalidateAllForPrefix` internamente, a view não precisa de `setTimeout(() => refetch(), 0)` nem `mutate()` manual.
2. **Error handling consistente** — action lança `Error` se `response.error`; view faz `try/catch` simples e exibe `toast`.
3. **View fica fina** — só UI e orquestração. Nenhum import de `*Api` direto.

**Estrutura do hook de entidade:**

```tsx
export function useEntityActions() {
  const refetch = useCallback(() => invalidateAllForPrefix(CACHE_KEY_PREFIX), []);

  const createAction = async (payload) => {
    const res = await entityApi.create(payload);
    if (res.error) throw new Error(res.error);
    await refetch();
    return res.data;
  };

  const updateAction = async (id, payload) => { /* mesmo padrão */ };
  const deleteAction = async (id) => { /* mesmo padrão */ };
  // ... outras actions específicas do domínio (updateStatus, activate, etc.)

  return { createAction, updateAction, deleteAction };
}

export function useEntity(config) {
  const listHook = useEntityList(config);    // useGenericData
  const actionsHook = useEntityActions();
  return { ...listHook, ...actionsHook };
}
```

**Na view:**

```tsx
// ✅ Certo
const { data, updateStatusAction } = useEntity();
const handleActivate = async (id) => {
  try {
    await updateStatusAction(id, true);
    toast("Ativado", "success");
  } catch (err) {
    toast(err.message, "error");
  }
};

// ❌ Errado — API direto na view, refetch manual
import { entityApi } from "@/lib/api/entity";
const { refetch } = useEntity();
const handleActivate = async (id) => {
  const res = await entityApi.updateStatus(id, true);
  if (res.error) { toast(res.error, "error"); return; }
  setTimeout(() => refetch(), 0);  // hack de timing
};
```

**Exemplos canônicos:** [use-customers.ts](src/hooks/use-customers.ts) e [use-team.ts](src/hooks/use-team.ts).

---

## 2.1. Padrão de Header da página: `<PageHeader>` (NÃO usar `<Layout>` direto)

A área autenticada (`(protected)/layout.tsx`) já monta o `<Layout>` (Sidebar +
header fixo `top-0`) **uma vez só** e o mantém persistente entre navegações.
Cada view publica seu título e ações via `<PageHeader>`, que usa **React
Portal** para injetar nos slots do header do Layout pai.

**Regra:** views renderizam **apenas** seu conteúdo principal + `<PageHeader>`.
Nunca envolver com `<Layout>` interno — isso remontaria Sidebar a cada
navegação (perde seleção de texto, scroll do menu, foco, e realoca listeners
globais).

### Como usar — exemplo mínimo

```tsx
import { PageHeader } from "@/components/PageHeader";

export default function MinhaView() {
  const { isLoading, data, error } = useDados();

  if (error) {
    return (
      <>
        <PageHeader title="Meu título" />
        <ErrorMessage error={error} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="Meu título" isLoading />
        <SkeletonFullPage length={5} variant="list" />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Meu título"
        actions={
          <ActionBar>
            <Button onClick={...}>Novo</Button>
            <ActionBar.Separator />
            <MyFilters {...filterProps} />
          </ActionBar>
        }
      />
      <div className="flex flex-col h-full space-y-6">
        {/* conteúdo principal */}
      </div>
    </>
  );
}
```

### Props do `<PageHeader>`

| Prop             | Tipo                | Quando usar                                                  |
| ---------------- | ------------------- | ------------------------------------------------------------ |
| `title`          | `string`            | Sempre. Aparece no slot do título mesmo durante loading.     |
| `actions?`       | `ReactNode`         | JSX das ações no header. Use `<ActionBar>` para agrupar.     |
| `onBack?`        | `() => void`        | Renderiza botão "voltar" antes do título.                    |
| `isLoading?`     | `boolean`           | Quando `true`, as `actions` não são publicadas (slot vazio). |
| `full?`          | `boolean`           | Reservada — propagada ao Layout quando necessário.           |
| `stickyFriendly?`| `boolean`           | Reservada — propagada ao Layout quando necessário.           |

Títulos longos truncam com ellipsis (`...`). O limite vem do slot do título no `<Layout>` (`max-w-[200px] md:max-w-xs`). Veja a story `LongTitle` no Storybook para o comportamento visual.

### Skeleton da view

O `<PageHeader>` **não** substitui o conteúdo da view por skeleton. Cada view
decide internamente: `if (isLoading) return <Skeleton/>`. O skeleton aparece
no `<main>` enquanto o `<PageHeader>` ainda mostra o título.

### Por que não usar `<Layout title=... actions=...>` direto?

Quando o `<Layout>` é renderizado dentro da view, **o React desmonta tudo
(incluindo Sidebar) ao trocar de rota** — porque a view inteira é o `children`
do Next App Router. Resultado: Sidebar pisca, seleção do usuário some,
listeners globais (`keydown`, `resize`, `mousedown`) são realocados, scroll
do menu reseta. Esse era o bug histórico do projeto base.

Com Portal + `<PageHeader>`:

- Layout fica em `(protected)/layout.tsx` (root da área autenticada) → persistente
- Cada view só publica título/actions via `createPortal` no slot do Layout pai
- Sem state intermediário, sem `useEffect`, sem dependência instável → **zero risco de loop**

### Quando uma view quer header customizado ou sem header

- **Sem `<PageHeader>` na view:** slot fica vazio, header global aparece só com ícones/dropdown do sistema. Útil para views que renderizam seu próprio cabeçalho interno (ex.: viewer full-bleed).
- **Cobrir o layout inteiro (fullscreen):** envolver conteúdo com `<div className="fixed inset-0 z-50 bg-background">…</div>`. Sidebar continua montado atrás (sem unmount), e some atrás da cobertura. Quando a view desmonta, Sidebar reaparece sem flicker.

**Implementação interna:**

- [`PageHeader.tsx`](src/components/PageHeader.tsx) — usa `createPortal`
- [`LayoutSlots.tsx`](src/components/LayoutSlots.tsx) — Provider que expõe refs dos slots
- [`Layout.tsx`](src/components/Layout.tsx) — renderiza `<div ref={titleSlotRef}/>` e `<div ref={actionsSlotRef}/>` no header quando `title`/`actions` props não são passadas (modo Portal)

O `<Layout>` ainda aceita `title`/`actions` como props diretas (backward-compatible) — é usado apenas pelo Storybook e por componentes legados. Em views novas, **sempre use `<PageHeader>`**.

---

## 3. Referência visual: Storybook, Style Guide e Form Guide

### Storybook (catálogo interativo de componentes)

```bash
npm run storybook        # abre em http://localhost:6006
```

O Storybook documenta **todos** os componentes do projeto com exemplos interativos, controles de props, documentação automática de tipos (autodocs) e verificação de acessibilidade (addon a11y). Stories ficam em `src/stories/` (separadas dos componentes):

```
src/stories/
├── ui/              # 29 componentes base shadcn (somente leitura)
├── components/      # 14 componentes wrapper do app
├── form/            # 16 campos de formulário
└── tokens/          # tokens visuais (cores, tipografia, spacing)
```

**Ao criar ou alterar um componente**, criar/atualizar a story correspondente em `src/stories/`. Convenção: `[Categoria]/[NomeComponente]` como título (ex: `Components/Button`, `Form Fields/Input`).

### MCP Server (design system para agentes IA)

O projeto inclui um servidor MCP que expõe o catálogo de componentes, design tokens e screenshots para o Claude Code. Funciona automaticamente quando configurado em `.claude/settings.json`.

**Atualizar dados do MCP após alterar componentes:**

```bash
npm run build:mcp-data          # extrai tokens + metadata (~2 seg)
npm run build:mcp-screenshots   # captura screenshots (~3 min)
```

O MCP expõe 4 tools: `list_components`, `get_component`, `get_design_tokens`, `get_screenshot`.

### Style Guide e Form Guide (rotas do app)

- **Style Guide** — Rota `/style-guide`. Referência de cores, tipografia, botões, cards, inputs, estados.
- **Form Guide** — Rota `/form-guide`. Referência de formulários e de cada tipo de campo.

Se o componente ou padrão **não existir** nesses guias ou no Storybook, ele deve ser **criado no nível dos componentes pai** (novo arquivo em `components/` ou `Form/Fields/`), **nunca** alterando arquivos em `ui/`.

---

## 3.1. Toasts: sempre `@/lib/toast`

Notificações toast usam **exclusivamente** o wrapper do projeto. Ele encapsula o `sonner` para impor o design system (cor por tipo, ícone, título bold + mensagem).

```tsx
// ✅ Certo
import { toast } from "@/lib/toast";

toast("Ramal salvo com sucesso!", "success");
toast("Erro ao salvar ramal", "error");
toast("Licença expira em 3 dias", "warning");
toast("Nova versão disponível", "info");

// ❌ Errado — fura o design system de toasts
import { toast } from "sonner";
toast.success("..."); // não existe no wrapper canônico
```

Regras:

- **Nunca** importar `toast` de `"sonner"` em views, hooks ou componentes. O único lugar autorizado a tocar em `sonner` direto é `src/app/layout.tsx` (monta o `<Toaster />`) e o próprio `src/lib/toast.ts`.
- Tipos válidos: `"success" | "error" | "warning" | "info"`. Default é `"success"`.
- Toasts são chamados nas **views/dialogs** dentro do `try/catch` da action; o hook da entidade não dispara toast.
- Padrão para dialogs CRUD:

```tsx
const handleSubmit = async (data) => {
  setIsLoading(true);
  try {
    if (isEditing) {
      await updateAction(id, data);
      toast("Entidade atualizada.", "success");
    } else {
      await createAction(data);
      toast("Entidade criada.", "success");
    }
    onOpenChange(false);
  } catch (e) {
    toast(e instanceof Error ? e.message : "Erro ao salvar.", "error");
  } finally {
    setIsLoading(false);
  }
};
```

---

## 4. Estrutura de um novo módulo

Ao criar um novo módulo (ex.: nova entidade CRUD):

- **Pasta:** `src/modules/<nome>/`
- **Arquivos típicos:** `*-dialog.tsx`, `*-form.tsx`, `*-table.tsx`, `*-validation.ts` (Zod), `index.ts`
- **Componentes:** usar apenas componentes pai (Button, Dialog, Form, Form/Fields, Card, Alert, InputDialog, Pagination, etc.)
- **Formulários:** Form + Form/Fields; validação em `*-validation.ts`
- **Modais:** Dialog para criar/editar; Alert ou InputDialog para confirmações
- **Layout e cores:** iguais ao restante do app e ao Style Guide; não introduzir novos estilos ou cores fora do padrão
- **Nomenclatura:** seguir o que já existe (ex.: `customer-dialog.tsx`, `customer-form.tsx`, `customer-validation.ts`)
- **Lista na view:** sempre use `items` como nome da variável derivada de `data`. Padrão obrigatório em TODA view de listagem:

  ```tsx
  const { data, pagination, applyFilters, ... } = useCustomers({ ... });
  const items = useMemo(() => data || [], [data]);
  ```

  Nunca invente nomes específicos (`filteredCustomers`, `currentMembers`, `displayedProducts`). `items` é genérico, curto, alinha com `totalItems` do Pagination e `itemLabel*` do BulkActionsToolbar.

### Sub-módulos (features internas complexas)

Quando uma feature interna de um módulo cresce — tela de detalhes, wizard multi-passo, dashboard específico — **crie uma sub-pasta** dentro do módulo. Regra objetiva (Rule of Three):

**Crie uma sub-pasta quando pelo menos UM critério for verdade:**

1. **3+ arquivos** compartilham um prefixo relacionado à mesma feature (ex: `customer-detail-header`, `customer-detail-tabs`, `customer-timeline`)
2. A feature é uma **tela específica** do módulo (`detail`, `wizard`, `dashboard`)
3. Os nomes estão ficando **longos demais** pelo prefixo repetido

**Convenções:**

- **Nome da sub-pasta:** singular, em inglês, descritivo (`detail/`, não `details/` ou `customer-detail/`). Alinha com a rota Next.js `[id]` (singular) e convenções de mercado (Django, Rails, Angular).
- **Arquivos dentro:** mantêm o prefixo da entidade (`customer-detail-header.tsx`, não `header.tsx`) — facilita grep e evita colisões entre módulos.
- **`index.ts` na sub-pasta:** expõe só o que a view precisa. Componentes internos (ex: `customer-timeline-event`, usado apenas por `customer-timeline`) **não** são re-exportados.
- **`index.ts` do módulo principal:** re-exporta a sub-pasta (`export * from "./detail"`) para que views continuem importando de `@/modules/customers`.

**Exemplo real (`modules/customers/`):**

```
modules/customers/
├── customer-dialog.tsx          ← arquivos principais (CRUD)
├── customer-form.tsx
├── customer-table.tsx
├── customer-filters.tsx
├── customer-validation.ts
├── customer-payload.ts
│
├── detail/                      ← sub-módulo da tela /customers/[id]
│   ├── customer-detail-header.tsx
│   ├── customer-detail-tabs.tsx
│   ├── customer-timeline.tsx
│   ├── customer-timeline-event.tsx  (componente interno, não exportado)
│   ├── customer-tasks.tsx
│   ├── customer-files.tsx
│   ├── customer-info.tsx
│   ├── customer-interaction-dialog.tsx
│   ├── customer-detail-types.ts     (tipos locais, se necessário)
│   └── index.ts
│
└── index.ts                     ← re-exporta detail/
```

**Views consomem sempre do topo:**

```tsx
// ✅ Certo
import { CustomerDetailHeader, CustomerTimeline } from "@/modules/customers";

// ❌ Errado — fere a API pública
import { CustomerTimeline } from "@/modules/customers/detail/customer-timeline";
```

Ver pattern `Patterns/Estrutura de Módulo` no Storybook para o exemplo completo.

---

## 5. Resumo para IA

- **Nunca** editar ou estilizar arquivos em `src/components/ui/`.
- **Sempre** usar componentes de `@/components/` (Button, Dialog, Alert, Card, Form, etc.) e `@/components/Form/Fields` para campos.
- **Formulários:** sempre Form + Form/Fields; nunca inputs de `ui/` soltos.
- **Alertas/modais:** Alert, Dialog (inclui Confirm e InputDialog); não inventar novos padrões.
- **Referência:** Storybook (`npm run storybook`), Style Guide e Form Guide. Consultar antes de criar componentes.
- **MCP:** se estiver usando Claude Code, as tools `list_components`, `get_component`, `get_design_tokens` e `get_screenshot` dão acesso ao catálogo completo de componentes.
- **Ao criar/alterar componentes:** criar/atualizar a story em `src/stories/` e rodar `npm run build:mcp-data`. Rodar `npm run check:stories` para verificar cobertura.
- **Configuração do design system:** `design-system.config.json` define quais paths de componentes devem ter stories. Novos paths de componentes devem ser adicionados neste arquivo.
- **Pagination:** sempre `<Pagination pagination={pagination} onPageChange={goToPage} />`, objeto único.
- **ActionBar:** renderiza como ButtonGroup visual (botões grudados). Nunca wrapper `<div>` inline.
- **Cache:** use helpers de `@/hooks/use-generic-cache` nos actions; nunca `mutate` do SWR direto.
- **Mutations:** toda operação de escrita vive dentro do hook da entidade (`use-X.ts`), não na view. Action chama API + invalida cache. View faz `try/catch` com `toast`. Nunca `setTimeout(() => refetch(), 0)` nem import de `*Api` direto na view.
- **Sub-módulos (features internas complexas):** crie sub-pasta (`detail/`, `wizard/`, etc.) quando 3+ arquivos compartilham prefixo relacionado. Nomes dentro mantêm o prefixo da entidade. `index.ts` do módulo re-exporta tudo (`export * from "./detail"`).
- **Lista de itens na view:** sempre `const items = useMemo(() => data || [], [data])` após o hook. Nome genérico (`items`), fallback seguro para `[]`, mesmo padrão em todas as views (Customers, Team, futuros). Evita `filteredX`, `currentX`, `displayedX` — são inconsistentes e carregam estado implícito.
- **Novos módulos:** mesma estrutura (`modules/<nome>`), mesmos componentes, mesmas cores e layout; nada por conta própria.

Para mais detalhes de imports e hierarquia, ver **`src/components/README.md`** e a regra em **`.cursor/rules/frontend-components.mdc`** (na raiz do repositório).

---

## EzCall — Addendum

### Authentication

- Auth via **JWT Bearer token em localStorage** (`ezcall_token` para admin, `ezcall_agent_token` para agent). `ApiService.request()` injeta `Authorization: Bearer ${token}` automaticamente. `credentials: "include"` é mantido só para o WebSocket continuar lendo o cookie `EZCALL`.
- **Dois auth providers separados:** `AdminAuthProvider` (`/auth/`, hook `useAdminAuth()`) e `AgentAuthProvider` (`/painel-agentes/`, hook `useAgentAuth()`).
- **Sem polling.** `auth/check` roda **uma única vez ao montar** (flag `isHydrated` para evitar SSR mismatch). Nada de `setInterval` no auth.
- **Provider legado** (`AuthProvider` em `hooks/use-auth.ts`) ainda existe **só** porque componentes herdados do base CRM dependem dele (`useAuth()` lê `app_token`). NÃO usar em código novo.
- **Redirect em 401 só em rotas internas.** O handler em `lib/api/base.ts`, `lib/swr.ts` e `use-auth.ts` checa `pathname` contra `/^\/(login|setup|operador\/login)/` — só redireciona se a rota for protegida. Em rota pública: apenas limpa o token. (Evita reload-loop com token stale.)
- **`auth/check` lê snapshot Redis no backend, não banco.** Mutações em `/auth/profile/` precisam regravar a sessão no backend para o snapshot refletir. Já implementado no `AuthController::profile`.

### Route groups

- `(auth)` — public pages (login, operador login)
- `(protected)` — admin area (wrapped with AdminAuthProvider + AdminRequireAuth)
- `(agent)` — operator area (wrapped with AgentAuthProvider + AgentRequireAuth)

### Special behaviors

- **Audio player:** `src/modules/call-records/audio-player.tsx` — draggable, uses react-draggable. **Regras** (espelham o v1 em `ez-call-front/src/pages/call-records/*`): (1) o botão Play é renderizado SEMPRE que `record.uniqueid && record.linkedid` existirem — NUNCA condicione por `record.recordingfile` (esse campo não vem do BE `/call/reports/*`); o endpoint `/files/convert-record/:fileId` valida a gravação no click. (2) O player abre **próximo do click do mouse** — `AudioPlayButton` captura `e.clientX/Y` e passa via prop `anchorPos` ao `AudioPlayer`, que usa lazy initializer para posicionar com clamp de viewport. (3) **Apenas 1 player ativo por vez** — exclusão mútua via `CustomEvent` global `"audio-player:open"`. `AudioPlayButton` gera `ownerId` via `useId()`, dispara o evento antes de abrir, e cada `AudioPlayer` escuta e chama `onClose()` quando `detail.ownerId` é diferente do seu. O `useEffect` cleanup do `<audio>` pausa o som na desmontagem. Detalhes técnicos em [[reference-audio-player]] na memória.
- **WebSocket monitoring:** `src/hooks/use-monitoring.ts` — `useMonitoringPanel()` and `useQueuesMonitoring()`
- **Page Lock / Event Lock:** `src/modules/operator/page-lock-modal.tsx` and `event-lock-modal.tsx`
- **Pause selector:** `src/modules/operator/pause-selector.tsx`

### Extensions as IDs (Ramais)

- Ramal resource uses `extension` string as ID, not UUID
- All CRUD URLs: `/pbx/extensions/{extension}` (string)
- Hook: `useExtension(ext: string | null)`

### LOGIN Pause

- Pause with `name === 'LOGIN'` is system-managed: all fields `disabled`, delete button `disabled`

### Charts

- Use **recharts** (already in deps). Never use ApexCharts.
- PBX uses gradient IDs prefixed `colorTotal`, CC uses `colorCcTotal` to avoid DOM conflicts.

### Formatters (`src/lib/formatters.ts`)

- `sec2time(seconds)` → "MM:SS" or "HH:MM:SS"
- `callType(type)` → pt-BR label for INCOMING/OUTGOING/ANSWEREDINQUEUE etc
- `disposition(value)` → pt-BR label for ANSWERED/NO ANSWER/BUSY etc
- `camelSentence(str)` → capitalize each word
- `formatDatePtBR(date)` → DD/MM/YYYY
- `formatDateTimePtBR(date)` → DD/MM/YYYY HH:mm
- `formatDateTimeFullPtBR(date)` → DD/MM/YYYY HH:mm:ss

### Delete with Checkbox (compliance)

- All entity deletes require a compliance checkbox in the confirmation dialog
- Use `AlertDialog` with `Checkbox` + disabled confirm button until checked

### SLA Table (Queues module)

- The SLA table uses a custom HTML `<table>` with 2-level `<thead>` (colSpan groups)
- Do NOT use the DataTable compound component for SLA — it doesn't support colSpan

### Monitoring WebSocket channels

- `{WS_SERVER_URL}/monitoring-panel` — agents panel + extensions panel
- `{WS_SERVER_URL}/queues` — queues panel
- Both hooks implement reconnection via `reconnectKey` state pattern

### System User vs Agent User

- `AdminUser` (from `/auth/check/`) — admin/user for the admin area
- `AgentUser` (from `/painel-agentes/check/`) — operator for the agent panel
- Never mix these two auth systems

### Users module

- ADMIN role users cannot be edited or deleted in the UI
- "Reset Senha" button calls POST `/auth/reset-password/` with `{ user_id }`

### Backend Slim — rotas com `{id}`: SEM barra final

O backend Slim **diferencia** rotas com/sem barra final — não há redirect automático. Padrão observado:

| Tipo de rota | Convenção |
|---|---|
| Coleção (`/recurso/`) | **COM** barra: `GET /users/`, `POST /users/` |
| Recurso por id (`/recurso/{id}`) | **SEM** barra: `GET /users/{id}`, `PUT /users/{id}`, `DELETE /users/{id}` |
| Excepção pontual | `/painel-agentes/pause-list/{project_id}/` — registrada COM barra |

Chamada com slash errado → **404 silencioso**. Sintoma: "edição não puxa dados", "exclusão não funciona", "salvar não persiste". Sempre confira `App/Config/routes.php` antes de criar um novo client.

```ts
// ✅ Certo (bate com `/users/{id}` no routes.php)
this.get<User>(`/users/${id}`);

// ❌ Errado — 404 silencioso
this.get<User>(`/users/${id}/`);
```

A mesma URL deve ser usada como SWR key no `useSWR` correspondente do hook.

### Nginx — **NÃO** cacheia `/ezcall/api/`

O nginx do projeto (`ez-call-nginx/nginx.conf`) tem regra explícita `proxy_no_cache 1; proxy_cache_bypass 1;` no bloco `/ezcall/api/`. **Não reativar** `proxy_cache my_cache` em rota autenticada sem implementar `proxy_cache_key` que inclua `$http_authorization` — caso contrário, respostas autenticadas vazam entre usuários e PUTs aparentam não persistir.

Ordem de suspeitas ao investigar "dados stale após PUT/POST": **nginx > sessão Redis > User:active > SWR**. Bater na API via curl direto e comparar com banco para isolar a camada.

### Invalidação SWR — chaves de lista E item são separadas

`useGenericData` cacheia listagens com prefixo `${prefix}-...` (formato: `phone-list-<sort>-<page>`). `useSWR("/recurso/${id}")` cacheia o item individual com a **URL completa**. Esses formatos **não se cruzam**.

```ts
// ❌ Errado: só invalida a listagem, modal de edição mostra dado velho ao reabrir
await invalidateAllForPrefix("phone-list");

// ✅ Certo: invalida lista E item
await invalidateAllForPrefix("phone-list");
await mutateSwr(`/phone-list/${id}`);
```

Padrão estabelecido em `use-phone-list.ts` e `use-users.ts` — replicar em qualquer hook que tenha `useSWR("/recurso/${id}")`.

### Cache layers do EzCall (debug)

Stack do mais externo ao mais interno:

1. **nginx proxy_cache** — desativado para `/ezcall/api/`. Se reativado por engano, vaza resposta entre usuários.
2. **Sessão Redis** (`sessions:<jwt>`) — `auth/check` lê daqui (não do banco). Mutações em `User` só refletem se o controller PUT regravar a sessão.
3. **Cache `User:active:<id>`** no Redis — usado por `User::getUserActive()`. Não invalida no `saved()` (User é exceção do padrão). Atinge listagens, não `auth/check`.
4. **SWR client** — invalidar via helpers `@/hooks/use-generic-cache` (nunca importar `mutate` do SWR direto, exceto para items individuais via URL).

### Modo Apresentação

Feature que faz o frontend consumir dados sintéticos em vez do backend Slim, para demos comerciais. Ativável pelo admin via menu do usuário no Sidebar (item "Modo apresentação"). Banner âmbar fixo no topo enquanto ativo. Dados persistem em IndexedDB por sandbox (admin pode criar/editar/excluir e tudo persiste — botão "Resetar" no banner limpa).

**Spec:** [`docs/superpowers/specs/2026-05-15-modo-apresentacao-design.md`](docs/superpowers/specs/2026-05-15-modo-apresentacao-design.md)
**Plano:** [`docs/superpowers/plans/2026-05-15-modo-apresentacao.md`](docs/superpowers/plans/2026-05-15-modo-apresentacao.md)

**Arquitetura em 3 camadas:**

1. **Gate síncrono** ([`@/lib/presentation/gate`](src/lib/presentation/gate.ts)) — `isPresentationActive()` (lê `localStorage.ezcall_presentation_mode`) é chamado dentro de `*Api.ts`. `usePresentationMode()` é o hook React para o toggle, com `storage`-event sync entre tabs.
2. **Mock Client** ([`@/lib/presentation/client`](src/lib/presentation/client.ts)) — intercepta `get/post/put/delete`. Roteia primeiro para handlers especiais (`/dashboards/*`, `/panel/agents/active`, `/queues/:ext/members/`, `*/reports/*`), depois cai no CRUD genérico via registry de datasets.
3. **API Routes paramétricas** ([`/api/mock/[dataset]`](src/app/api/mock/[dataset]/route.ts)) — servem o seed inicial; factories rodam server-side, não vão para o bundle do cliente.

**Helper único em `*Api.ts`:**

```ts
import { ApiService, withPresentation } from "./base";

class MyApi extends ApiService {
  async list(params: string) {
    const fullPath = `/my-resource/?${params}`;
    return withPresentation<ApiListResponse<MyEntity>>(
      () => this.get<ApiListResponse<MyEntity>>(fullPath),
      fullPath,
      "get",
    );
  }
  // create/update/delete: mockMethod = "post" | "put" | "delete", body como 4º param.
}
```

**Adicionar um dataset novo (CRUD genérico):**

1. Criar factory em `src/lib/presentation/factories/<entidade>.ts` — função pura que retorna `T[]`.
2. Registrar em `src/lib/presentation/factories/index.ts` (`factories[key]` + `FACTORY_VERSIONS[key]`).
3. (Opcional) Criar schema Zod em `src/lib/presentation/schemas/<entidade>.ts` e plugar em `schemas/index.ts:validateForDataset`.
4. Registrar dataset em `src/lib/presentation/datasets/index.ts` com `apiPaths`, `searchable`, `filterable`, `defaultSort`, `idField`.
5. Wrappar os métodos do `*Api.ts` correspondente com `withPresentation`.

**Adicionar um handler especial** (path que não se encaixa no CRUD genérico — ex.: dashboard, snapshot, nested resource): criar em `src/lib/presentation/handlers/<nome>.ts`, plugar no `handlers/index.ts:handleSpecialGet/Post/Delete`.

**Tech debt assumido:**

- `useDashboardMock` / `isDashboardMockActive` mantidos como aliases deprecated de `usePresentationMode` / `isPresentationActive`. Remoção é uma PR dedicada.
- Recordings (call records `recordingfile`) apontam para URLs fictícias que 404 silenciosamente no player.
- `monitoring.unpause/logout/hangup/unlock` e `system.reloadCore` bloqueados com toast em demo (ações destrutivas).
- WS do painel do **agente** (`/operador/painel`) ainda não tem mock — só monitoring-panel + queues foram mockados nesta entrega.
- A factory `monitoring-active-agents` (consumida via REST `/panel/agents/active`) usa nomes próprios em vez de `CANONICAL_PEOPLE`. Inconsistência menor: ramal 1001 aparece como "Ana Silva" em Agents/Filas (via WS mock) mas como outro nome em Ramais (via REST mock). Refatorar a factory para consumir canonical.

### Painéis de Monitoramento

Rotas `/monitoring/*` usam shell dedicado (`MonitoringShell` em [src/components/MonitoringShell.tsx](src/components/MonitoringShell.tsx)) — top-bar full-width sem sidebar lateral. A condicional em [src/app/(protected)/layout.tsx](src/app/(protected)/layout.tsx) detecta `pathname.startsWith("/monitoring")` e não envolve com `<Layout>` admin. Sidebar admin continua persistente nas demais rotas.

**4 painéis** ([src/modules/monitoring/](src/modules/monitoring/)) — refatorados em 2026-05-17 para paridade com `ez-call-front`:

- **Dashboard** (`/monitoring`) — 2 sections (Projetos / Departamentos), cada uma com 4 KPI cards (Originando · Em ligação · Recebendo · Indisponível) + `MultiSelectStandalone` para filtrar por grupo + **`RealtimeLineChart`** (Recharts) acumulando 10 amostras a 1s. Toggles "Projetos" / "Departamentos" no SlideOver de opções controlam visibilidade. Não há mais redirect para Agentes; esta é a página raiz.
- **Agents** (`/monitoring/agentes`) — `DataTable` densa com 8 colunas (Nome · Projeto · Turno · Ramal · DND · Status · Tempo · Número) + 5 KPI cards no header (Operadores · Ociosos · Em Pausa · Discando · Em Ligação). Click na linha abre `AgentProfileSheet` (preservado da versão anterior, com ações de supervisor). Filtros via `FilterDrawer` (Aplicar/Limpar) — busca, turno, projetos, status (max 4), ociosos com minutos, mostrar deslogados.
- **Queues** (`/monitoring/filas`) — Empty state central com prompt "Selecione a(s) fila(s)" quando vazio; quando preenchido, 2 KPI cards (Falando · Em espera) + grid 2-col de `QueueCard` com membros e waiting calls. Filtros via `SlideOver` (efeito imediato) — filtrar filas (max 5), status, exibir indisponíveis/agentes/ramais, ociosos.
- **Extensions** (`/monitoring/ramais`) — 4 KPI cards (Ramais total · Originando · Recebendo · Em Ligação) + grid denso 5-col de `ExtensionCardCompact` (Ramal · Nome · Status · Tempo · Número). Agrupamento opcional por Departamento ou Projeto (mutuamente exclusivos). Filtros via `SlideOver` — exibir offline, projetos, departamentos, agrupamento.

**Filtros via SlideOver/FilterDrawer.** Não há mais filtros inline no `PanelHeader` — o header agora tem só 3 slots (esquerda: título + conexão + lastUpdate · centro: `KpiStrip` · direita: `OptionsButton` ou drawer trigger). Botão hambúrguer abre o drawer com badge de count de filtros ativos.

**Componentes catalogados reutilizados:** `FilterDrawer`, `SlideOver`, `Switch` standalone, `KpiCard`, `DataTable`, `MultiSelectStandalone`, `Button`, `Badge`, `Tooltip`. Chart via **Recharts 2.12** (já instalado, mesma lib do dashboard PBX/CC).

**Realtime chart:** `useRealtimeBuffer<T>(sampleFn, size=10, interval=1000)` em [src/modules/monitoring/_shared/realtime-buffer.ts](src/modules/monitoring/_shared/realtime-buffer.ts) replica a estratégia do ez-call-front (snapshots client-side a cada 1s, slice -10) para alimentar charts sem séries históricas do servidor. Usa `useRef` para que o consumer não precise memoizar `sampleFn`.

**Página `/monitoring/overview` foi removida** em 2026-05-17 — Dashboard virou a home do monitoramento. Não há mais `MonitoringOverview`, `OverviewPanel`, `monitoring-dashboard.tsx`, `agent-card.tsx`, `agent-row.tsx`, ou `extension-card.tsx` (substituídos por `dashboard-panel.tsx`, `agent-table.tsx`, `extension-card-compact.tsx`).

**Hooks WS** ([src/hooks/use-monitoring.ts](src/hooks/use-monitoring.ts)):

- `useMonitoringPanel` → `${WS_SERVER_URL}/monitoring-panel`
- `useQueuesMonitoring` → `${WS_SERVER_URL}/queues`
- Auth via cookie `EZCALL` (handshake automático do browser)
- Em modo apresentação, ambos usam mock in-process ([src/lib/presentation/monitoring-ws/](src/lib/presentation/monitoring-ws/)) que emite `initialize` (15 agentes logados, 4 em pausa incl. LATE/LOCKED, 3 em chamada) e updates periódicos.

**LiveTimer compartilhado** ([src/modules/monitoring/_shared/live-timer-context.tsx](src/modules/monitoring/_shared/live-timer-context.tsx)): um único `setInterval(1000)` no Provider (montado no `MonitoringShell`) atualiza N timers via Context. Performance OK com 40+ timers.

**Tokens de cor de status** ([src/modules/monitoring/_shared/status-utils.ts](src/modules/monitoring/_shared/status-utils.ts)): mapeia `AgentStatusAlias` → `bg-X-50 text-X-700 border-X-200` com variantes dark. `eventStatusOverride()` cobre LATE/LOCKED.

**MultiSelectStandalone** ([src/modules/monitoring/_shared/multi-select-standalone.tsx](src/modules/monitoring/_shared/multi-select-standalone.tsx)): wrapper standalone do MultiSelect primitivo (shadcn), pois o `MultiSelect` catalogado em `@/components/Form/Fields/MultiSelect` exige `useFormContext` parent.

**Credenciais para teste do WS real:** `admin` / `123123`. Cookie `EZCALL` da sessão Redis é enviado automaticamente no handshake.
