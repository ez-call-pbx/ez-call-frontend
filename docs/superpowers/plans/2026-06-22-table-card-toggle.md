# Toggle Tabela ↔ Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar um toggle de visualização tabela ↔ cards no header de 4 listagens CRUD (Ramais, Operadores, Campanhas, Departamentos), preservando filtros/paginação/sort.

**Architecture:** O toggle só troca o *renderer* — `useGenericData` (filtros/sort/página/URL) entrega o mesmo `data[]`, e a view decide entre `<XTable>` e `<XCardGrid>`. Dois componentes catalogados novos (`ViewToggle`, `EntityCard`/`EntityCardGrid`) + um hook fino de preferência (`useListViewMode`). Cada tela ganha um `*-card-grid.tsx` que mapeia a entidade para os slots do card, reusando as mesmas `actions[]` da tabela.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Tailwind, shadcn/ui, SWR, Storybook 10, lucide-react.

## Global Constraints

- **Barrel obrigatório:** código de feature importa de `@/components` (nunca de `@/components/ui/*`). Os componentes catalogados ficam em `src/components/*.tsx` e são reexportados em `src/components/index.ts`.
- **Componente catalogado novo/alterado exige Storybook + catálogo MCP (AGENTS.md §1):** toda prop nova ganha `argType` + ao menos 1 story; depois rodar `npm run ds:update` (regenera `mcp-server/data/components.json` + screenshots). `ViewToggle`, `EntityCard` e `EntityCardGrid` são catalogados.
- **Persistência de estado de UI:** sempre via `usePreference` (namespace por `uid` do JWT). **Nunca** `localStorage` direto.
- **Ordem canônica do `ActionBar`:** `[Novo] [Separator] [aux] [Filtro]`, filtro sempre o último filho. O `ViewToggle` entra como controle auxiliar, **imediatamente antes** do `<XFilters>`.
- **Gate obrigatório:** `npx tsc --noEmit` limpo após cada task (rodar de `ez-call-frontend/`).
- **Validação visual:** Playwright em tema **claro e escuro**, acessando via `http://localhost:88` (não `:3000`).
- **JSDoc header** em toda view/módulo/hook novo (padrão do projeto).
- **PT-BR** em todo label de UI.
- **Comportamento de clique no card = o mesmo do clique na linha hoje:** Campanhas navega para o detalhe; Ramais/Operadores/Departamentos **não são clicáveis** (ações só pelo kebab) — confirmado lendo os 4 table-modules.

---

### Task 1: Componente `ViewToggle`

**Files:**
- Create: `src/components/ViewToggle.tsx`
- Modify: `src/components/index.ts`
- Create: `src/stories/components/ViewToggle.stories.tsx`

**Interfaces:**
- Produces: `type ViewMode = "table" | "cards"`; `function ViewToggle(props: { value: ViewMode; onChange: (next: ViewMode) => void; className?: string }): JSX.Element`. Reexportado do barrel `@/components`.

- [ ] **Step 1: Criar o componente**

Create `src/components/ViewToggle.tsx`:

```tsx
/**
 * ViewToggle
 *
 * Segmented control de duas posições (tabela / cards) para o `ActionBar`.
 * Renderiza dois botões catalogados que se integram ao ButtonGroup do
 * `ActionBar` (devolve um Fragment → os botões viram filhos diretos e herdam
 * os cantos do grupo). O botão ativo usa `variant="secondary"` (preenchido);
 * o inativo, `variant="ghost"`.
 *
 * Não persiste estado — é controlado (`value` + `onChange`). Para persistir a
 * escolha por usuário, use `useListViewMode` (src/hooks/use-list-view-mode.ts).
 *
 * @module components/ViewToggle
 */

"use client";

import { Table2, LayoutGrid } from "lucide-react";
import { Button } from "@/components/Button";

export type ViewMode = "table" | "cards";

interface ViewToggleProps {
  value: ViewMode;
  onChange: (next: ViewMode) => void;
  className?: string;
}

export function ViewToggle({ value, onChange, className }: ViewToggleProps) {
  return (
    <>
      <Button
        type="button"
        variant={value === "table" ? "secondary" : "ghost"}
        size="icon"
        aria-pressed={value === "table"}
        aria-label="Ver em tabela"
        title="Ver em tabela"
        className={className}
        onClick={() => onChange("table")}
      >
        <Table2 size={18} />
      </Button>
      <Button
        type="button"
        variant={value === "cards" ? "secondary" : "ghost"}
        size="icon"
        aria-pressed={value === "cards"}
        aria-label="Ver em cards"
        title="Ver em cards"
        className={className}
        onClick={() => onChange("cards")}
      >
        <LayoutGrid size={18} />
      </Button>
    </>
  );
}

export default ViewToggle;
```

- [ ] **Step 2: Reexportar no barrel**

Modify `src/components/index.ts` — adicionar logo após a linha `export { Badge } from "./Badge";`:

```ts
export { ViewToggle, type ViewMode } from "./ViewToggle";
```

- [ ] **Step 3: Criar a story**

Create `src/stories/components/ViewToggle.stories.tsx`:

```tsx
import type { Meta, StoryObj } from "@storybook/nextjs";
import { useState } from "react";
import { ViewToggle, type ViewMode } from "@/components/ViewToggle";
import { ActionBar } from "@/components/ActionBar";
import { Button } from "@/components/Button";
import { Plus, Filter } from "lucide-react";

const meta: Meta<typeof ViewToggle> = {
  title: "Components/ViewToggle",
  component: ViewToggle,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: `
## ViewToggle

Segmented control de duas posições (**tabela** / **cards**) para alternar a
visualização de uma listagem. Entra no \`ActionBar\` imediatamente antes do
botão de filtro. Controlado: \`value\` + \`onChange\`. Para persistir por
usuário, combine com \`useListViewMode\`.
        `,
      },
    },
  },
  argTypes: {
    value: { control: "radio", options: ["table", "cards"] },
    onChange: { action: "onChange" },
  },
};

export default meta;
type Story = StoryObj<typeof ViewToggle>;

export const Default: Story = {
  render: function Render() {
    const [value, setValue] = useState<ViewMode>("table");
    return <ViewToggle value={value} onChange={setValue} />;
  },
};

export const NoActionBar: Story = {
  render: function Render() {
    const [value, setValue] = useState<ViewMode>("cards");
    return (
      <ActionBar>
        <Button variant="primary" size="md">
          <Plus size={18} /> Novo
        </Button>
        <ActionBar.Separator />
        <ViewToggle value={value} onChange={setValue} />
        <Button variant="secondary" size="icon">
          <Filter size={18} />
        </Button>
      </ActionBar>
    );
  },
};
```

- [ ] **Step 4: Verificar tipos + stories**

Run (de `ez-call-frontend/`):
```bash
npx tsc --noEmit && npm run check:stories
```
Expected: tsc sem erros; `check:stories` valida a nova story sem falha.

- [ ] **Step 5: Commit**

Workspace é não-git — **pular commit**. Apenas garantir o gate da Step 4 verde.

---

### Task 2: Componentes `EntityCard` + `EntityCardGrid`

**Files:**
- Create: `src/components/EntityCard.tsx`
- Modify: `src/components/index.ts`
- Create: `src/stories/components/EntityCard.stories.tsx`

**Interfaces:**
- Consumes: `RowActionsMenuAction` (de `@/components/Dropdown`), `RowActionsMenu`.
- Produces:
  - `interface EntityCardProps { eyebrow?: React.ReactNode; title: React.ReactNode; badge?: React.ReactNode; meta?: React.ReactNode; actions?: RowActionsMenuAction[]; onClick?: () => void; }`
  - `function EntityCard(props: EntityCardProps): JSX.Element`
  - `interface EntityCardGridProps<T> { items: T[]; renderItem: (item: T) => EntityCardProps; getKey: (item: T) => React.Key; isLoading?: boolean; empty?: React.ReactNode; skeletonCount?: number; }`
  - `function EntityCardGrid<T>(props: EntityCardGridProps<T>): JSX.Element`
  - Reexportados do barrel `@/components`.

- [ ] **Step 1: Criar os componentes**

Create `src/components/EntityCard.tsx`:

```tsx
/**
 * EntityCard / EntityCardGrid
 *
 * Shell compartilhado para a visualização em "cards" de listagens CRUD de
 * entidades (alternativa à tabela via `ViewToggle`). `EntityCard` é o item
 * (eyebrow + título + badge + metadados + menu de ações); `EntityCardGrid` é o
 * grid responsivo (1→2→3 colunas) com estados de loading (skeleton cards) e
 * empty (delega ao node passado em `empty`).
 *
 * Cada tela passa uma função fina `renderItem(item) → EntityCardProps` — o
 * shell não conhece o domínio (badges/metadados são `ReactNode` prontos).
 *
 * @module components/EntityCard
 */

"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  RowActionsMenu,
  type RowActionsMenuAction,
} from "@/components/Dropdown";
import { SkeletonBar } from "@/modules/common/skeleton";

export interface EntityCardProps {
  /** Identificador secundário (ex.: ramal em fonte mono). */
  eyebrow?: React.ReactNode;
  /** Nome da entidade (linha principal). */
  title: React.ReactNode;
  /** Pílula de status já renderizada (ReactNode). */
  badge?: React.ReactNode;
  /** Metadados auxiliares (chips/texto). */
  meta?: React.ReactNode;
  /** Ações do menu kebab (mesmas da tabela). */
  actions?: RowActionsMenuAction[];
  /** Clique no corpo do card. Omitir → card não clicável. */
  onClick?: () => void;
}

export function EntityCard({
  eyebrow,
  title,
  badge,
  meta,
  actions,
  onClick,
}: EntityCardProps) {
  const clickable = typeof onClick === "function";

  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={cn(
        "rounded-xl border border-border bg-card p-4 transition-all duration-200",
        clickable &&
          "cursor-pointer hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {eyebrow != null && (
            <div className="font-mono text-xs text-muted-foreground">
              {eyebrow}
            </div>
          )}
          <div className="truncate text-sm font-semibold text-foreground">
            {title}
          </div>
        </div>
        {actions && actions.length > 0 && (
          <div
            className="-mr-1 -mt-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <RowActionsMenu actions={actions} />
          </div>
        )}
      </div>
      {(badge != null || meta != null) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          {badge}
          {meta != null && (
            <span className="text-xs text-muted-foreground">{meta}</span>
          )}
        </div>
      )}
    </div>
  );
}

function EntityCardSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <SkeletonBar className="h-3 w-12" />
          <SkeletonBar className="h-4 w-32" />
        </div>
        <SkeletonBar className="h-8 w-8 rounded-md" rounded="rounded-md" />
      </div>
      <div className="mt-3">
        <SkeletonBar className="h-5 w-20 rounded-full" rounded="rounded-full" />
      </div>
    </div>
  );
}

export interface EntityCardGridProps<T> {
  items: T[];
  renderItem: (item: T) => EntityCardProps;
  getKey: (item: T) => React.Key;
  isLoading?: boolean;
  /** Node renderizado quando não há itens (e não está carregando). */
  empty?: React.ReactNode;
  /** Quantidade de skeleton cards durante o loading. Default: 6. */
  skeletonCount?: number;
}

export function EntityCardGrid<T>({
  items,
  renderItem,
  getKey,
  isLoading = false,
  empty,
  skeletonCount = 6,
}: EntityCardGridProps<T>) {
  const gridClass = "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3";

  if (isLoading) {
    return (
      <div className={gridClass}>
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <EntityCardSkeleton key={`skel-${i}`} />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return <>{empty ?? null}</>;
  }

  return (
    <div className={gridClass}>
      {items.map((item) => (
        <EntityCard key={getKey(item)} {...renderItem(item)} />
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Reexportar no barrel**

Modify `src/components/index.ts` — adicionar logo após a linha `export { ViewToggle, type ViewMode } from "./ViewToggle";` (criada na Task 1):

```ts
export {
  EntityCard,
  EntityCardGrid,
  type EntityCardProps,
  type EntityCardGridProps,
} from "./EntityCard";
```

- [ ] **Step 3: Criar a story**

Create `src/stories/components/EntityCard.stories.tsx`:

```tsx
import type { Meta, StoryObj } from "@storybook/nextjs";
import { Edit, Trash2, BarChart3, Phone } from "lucide-react";
import { EntityCardGrid } from "@/components/EntityCard";
import { EmptyState } from "@/modules/common";

const meta: Meta<typeof EntityCardGrid> = {
  title: "Components/EntityCard",
  component: EntityCardGrid,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: `
## EntityCard / EntityCardGrid

Visualização em **cards** para listagens CRUD de entidades — alternativa à
tabela via \`ViewToggle\`. \`EntityCardGrid\` é o grid responsivo (1→2→3
colunas) com loading (skeleton cards) e empty; \`EntityCard\` é o item.
Cada tela passa \`renderItem(item) → EntityCardProps\`.
        `,
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof EntityCardGrid>;

const SAMPLE = [
  { extension: "1001", name: "João Silva", dept: "Comercial" },
  { extension: "1002", name: "Maria Souza", dept: "Suporte" },
  { extension: "1003", name: "Ana Lima", dept: "Financeiro" },
];

const ActivePill = () => (
  <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-400">
    Ativo
  </span>
);

export const Default: Story = {
  render: () => (
    <EntityCardGrid
      items={SAMPLE}
      getKey={(e) => e.extension}
      renderItem={(e) => ({
        eyebrow: e.extension,
        title: e.name,
        badge: <ActivePill />,
        meta: e.dept,
        actions: [
          { icon: BarChart3, label: "Resumo", onClick: () => {} },
          { icon: Edit, label: "Editar", onClick: () => {} },
          { icon: Trash2, label: "Excluir", variant: "danger", onClick: () => {} },
        ],
      })}
    />
  ),
};

export const Loading: Story = {
  render: () => (
    <EntityCardGrid
      items={[]}
      isLoading
      getKey={() => "x"}
      renderItem={() => ({ title: "" })}
    />
  ),
};

export const Empty: Story = {
  render: () => (
    <EntityCardGrid
      items={[]}
      getKey={() => "x"}
      renderItem={() => ({ title: "" })}
      empty={
        <EmptyState
          icon={Phone}
          title="Nenhum item"
          description="Nada para mostrar aqui ainda."
        />
      }
    />
  ),
};
```

- [ ] **Step 4: Verificar tipos + stories**

Run:
```bash
npx tsc --noEmit && npm run check:stories
```
Expected: sem erros.

- [ ] **Step 5: Commit** — pular (workspace não-git); garantir gate verde.

---

### Task 3: Hook `useListViewMode`

**Files:**
- Create: `src/hooks/use-list-view-mode.ts`

**Interfaces:**
- Consumes: `usePreference` (de `@/lib/preferences/use-preference`), `ViewMode` (de `@/components`).
- Produces: `function useListViewMode(screen: string): [ViewMode, (next: ViewMode) => void]`.

- [ ] **Step 1: Criar o hook**

Create `src/hooks/use-list-view-mode.ts`:

```ts
/**
 * useListViewMode — persiste a escolha tabela ↔ cards de uma listagem por
 * usuário (via `usePreference`, namespace por `uid` do JWT).
 *
 * O path `listView.<screen>` não existe no schema tipado de preferências, então
 * a sobrecarga `usePreference<T>(path, fallback)` (path arbitrário + tipo
 * explícito) é a usada — `PathValue` resolve `never` para paths fora do schema,
 * descartando a 1ª sobrecarga. Default: "table".
 *
 * @example
 *   const [view, setView] = useListViewMode("pbx.ramais");
 *
 * @module hooks/use-list-view-mode
 */

"use client";

import { usePreference } from "@/lib/preferences/use-preference";
import type { ViewMode } from "@/components";

export function useListViewMode(
  screen: string,
): [ViewMode, (next: ViewMode) => void] {
  return usePreference<ViewMode>(`listView.${screen}`, "table");
}
```

- [ ] **Step 2: Verificar tipos**

Run:
```bash
npx tsc --noEmit
```
Expected: sem erros. (Confirma que a sobrecarga escolhida devolve `[ViewMode, …]`, não `[unknown, …]`.)

- [ ] **Step 3: Commit** — pular (workspace não-git).

---

### Task 4: Campanhas — extrair presentation, card-grid e fiar o toggle

**Files:**
- Create: `src/modules/dialer/campaigns/campaign-presentation.tsx`
- Create: `src/modules/dialer/campaigns/campaign-presentation.check.ts`
- Modify: `src/modules/dialer/campaigns/campaign-table.tsx`
- Create: `src/modules/dialer/campaigns/campaign-card-grid.tsx`
- Modify: `src/views/Discador.tsx`

**Interfaces:**
- Produces (de `campaign-presentation.tsx`):
  - `const STATUS_TO_LABEL: Record<CampaignStatus, string>`
  - `const STATUS_TO_CLASSES: Record<CampaignStatus, string>`
  - `const DIALER_TYPE_TO_LABEL: Record<DialerType, string>`
  - `function CampaignStatusPill(props: { status: CampaignStatus }): JSX.Element`
  - `function formatCampaignDate(iso: string | null | undefined): string`
  - `interface CampaignActionHandlers { onOpen: (c: Campaign) => void; onEdit: (c: Campaign) => void; onChangeStatus: (c: Campaign, s: CampaignStatus) => void; onArchive: (c: Campaign) => void; onDelete: (c: Campaign) => void; }`
  - `function buildCampaignActions(campaign: Campaign, h: CampaignActionHandlers): RowActionsMenuAction[]`
- Produces (de `campaign-card-grid.tsx`): `function CampaignCardGrid(props: { campaigns: Campaign[]; isLoading?: boolean; onEdit: (c: Campaign) => void; onChangeStatus: (c: Campaign, s: CampaignStatus) => void; onArchive: (c: Campaign) => void; onDelete: (c: Campaign) => void; }): JSX.Element`

- [ ] **Step 1: Escrever o teste da lógica pura (falha primeiro)**

Create `src/modules/dialer/campaigns/campaign-presentation.check.ts`:

```ts
/**
 * Checagem da lógica pura de presentation das campanhas (sem test runner —
 * roda com `npx tsx`). Valida o conjunto de ações por status.
 *
 * @module modules/dialer/campaigns/campaign-presentation.check
 */

import { buildCampaignActions } from "./campaign-presentation";
import type { Campaign, CampaignStatus } from "../../../types/dialer";

const NOOP_HANDLERS = {
  onOpen: () => {},
  onEdit: () => {},
  onChangeStatus: () => {},
  onArchive: () => {},
  onDelete: () => {},
};

function campaign(over: Partial<Campaign>): Campaign {
  return {
    id: 1,
    name: "Teste",
    status: "DRAFT" as CampaignStatus,
    can_delete: false,
    ...over,
  } as Campaign;
}

function labels(c: Campaign): string[] {
  return buildCampaignActions(c, NOOP_HANDLERS).map((a) => String(a.label));
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error("FALHOU: " + msg);
}

// ACTIVE → Pausar; sem Excluir quando !can_delete
const active = labels(campaign({ status: "ACTIVE" }));
assert(active.includes("Pausar"), "ACTIVE deve ter Pausar");
assert(!active.includes("Excluir"), "ACTIVE sem can_delete não tem Excluir");
assert(active.includes("Arquivar"), "ACTIVE deve ter Arquivar");

// DRAFT → Ativar; PAUSED → Retomar
assert(labels(campaign({ status: "DRAFT" })).includes("Ativar"), "DRAFT tem Ativar");
assert(labels(campaign({ status: "PAUSED" })).includes("Retomar"), "PAUSED tem Retomar");

// ARCHIVED → Restaurar; sem Arquivar
const archived = labels(campaign({ status: "ARCHIVED" }));
assert(archived.includes("Restaurar"), "ARCHIVED tem Restaurar");
assert(!archived.includes("Arquivar"), "ARCHIVED não tem Arquivar");

// can_delete → Excluir presente
assert(
  labels(campaign({ status: "DRAFT", can_delete: true })).includes("Excluir"),
  "can_delete=true mostra Excluir",
);

// sempre Abrir + Editar
const base = labels(campaign({ status: "DRAFT" }));
assert(base.includes("Abrir") && base.includes("Editar"), "sempre Abrir + Editar");

console.log("OK — campaign-presentation");
```

- [ ] **Step 2: Rodar o teste e ver falhar**

Run:
```bash
npx tsx src/modules/dialer/campaigns/campaign-presentation.check.ts
```
Expected: FALHA — `Cannot find module './campaign-presentation'` (ainda não existe).

- [ ] **Step 3: Criar o módulo de presentation**

Create `src/modules/dialer/campaigns/campaign-presentation.tsx` (move literal das constantes + helpers que hoje vivem em `campaign-table.tsx`):

```tsx
/**
 * campaign-presentation
 *
 * Fonte única da apresentação de campanhas (rótulos/cores de status, rótulo de
 * tipo de discador, formatação de data e construção das ações de linha).
 * Consumido por `campaign-table.tsx` (tabela) e `campaign-card-grid.tsx`
 * (cards) — evita drift entre as duas visualizações.
 *
 * @module modules/dialer/campaigns/campaign-presentation
 */

"use client";

import {
  Edit,
  Trash2,
  Archive,
  Play,
  Pause as PauseIcon,
  Undo2,
  ExternalLink,
} from "lucide-react";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import type { Campaign, CampaignStatus, DialerType } from "@/types/dialer";

export const STATUS_TO_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  FINISHED: "Finalizada",
  ARCHIVED: "Arquivada",
};

export const STATUS_TO_CLASSES: Record<CampaignStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
  ACTIVE: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  PAUSED:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  FINISHED: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  ARCHIVED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

export const DIALER_TYPE_TO_LABEL: Record<DialerType, string> = {
  PREDICTIVE: "Preditivo",
  AUTOMATIC: "Automático",
  URA: "URA",
};

export function CampaignStatusPill({ status }: { status: CampaignStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TO_CLASSES[status]}`}
    >
      {STATUS_TO_LABEL[status]}
    </span>
  );
}

export function formatCampaignDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });
  } catch {
    return "—";
  }
}

export interface CampaignActionHandlers {
  onOpen: (c: Campaign) => void;
  onEdit: (c: Campaign) => void;
  onChangeStatus: (c: Campaign, s: CampaignStatus) => void;
  onArchive: (c: Campaign) => void;
  onDelete: (c: Campaign) => void;
}

export function buildCampaignActions(
  campaign: Campaign,
  h: CampaignActionHandlers,
): RowActionsMenuAction[] {
  const actions: RowActionsMenuAction[] = [
    { icon: ExternalLink, label: "Abrir", onClick: () => h.onOpen(campaign) },
    { icon: Edit, label: "Editar", onClick: () => h.onEdit(campaign) },
  ];

  if (campaign.status === "ACTIVE") {
    actions.push({
      icon: PauseIcon,
      label: "Pausar",
      onClick: () => h.onChangeStatus(campaign, "PAUSED"),
    });
  } else if (campaign.status === "DRAFT" || campaign.status === "PAUSED") {
    actions.push({
      icon: Play,
      label: campaign.status === "DRAFT" ? "Ativar" : "Retomar",
      onClick: () => h.onChangeStatus(campaign, "ACTIVE"),
    });
  } else if (campaign.status === "ARCHIVED") {
    actions.push({
      icon: Undo2,
      label: "Restaurar",
      onClick: () => h.onChangeStatus(campaign, "DRAFT"),
    });
  }

  if (campaign.status !== "ARCHIVED") {
    actions.push({
      icon: Archive,
      label: "Arquivar",
      onClick: () => h.onArchive(campaign),
    });
  }

  if (campaign.can_delete) {
    actions.push({
      icon: Trash2,
      label: "Excluir",
      variant: "danger",
      onClick: () => h.onDelete(campaign),
    });
  }

  return actions;
}
```

- [ ] **Step 4: Rodar o teste e ver passar**

Run:
```bash
npx tsx src/modules/dialer/campaigns/campaign-presentation.check.ts
```
Expected: `OK — campaign-presentation`.

- [ ] **Step 5: Refatorar `campaign-table.tsx` para usar o módulo**

Modify `src/modules/dialer/campaigns/campaign-table.tsx`:

1. Trocar o import de ícones — de:
   ```tsx
   import { Edit, Trash2, Archive, Play, Pause as PauseIcon, Undo2, ExternalLink, PhoneOutgoing } from "lucide-react";
   ```
   para (só o ícone do EmptyState sobra):
   ```tsx
   import { PhoneOutgoing } from "lucide-react";
   ```
2. Trocar o import do Dropdown — de `import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";` para `import { RowActionsMenu } from "@/components/Dropdown";` (o tipo `RowActionsMenuAction` deixa de ser referenciado aqui — `buildCampaignActions` o consome no módulo de presentation).
3. Trocar o import de tipos — de `import type { Campaign, CampaignStatus, DialerType } from "@/types/dialer";` para `import type { Campaign, CampaignStatus } from "@/types/dialer";` (`DialerType` migrou para o presentation).
4. Remover as constantes `STATUS_TO_LABEL`, `STATUS_TO_CLASSES`, `DIALER_TYPE_TO_LABEL` (linhas 39–77) e a função local `formatDate` + a função `buildActions` (todas migraram).
5. Adicionar o import do módulo novo:

```tsx
import {
  CampaignStatusPill,
  DIALER_TYPE_TO_LABEL,
  formatCampaignDate,
  buildCampaignActions,
} from "./campaign-presentation";
```

4. Remover a função local `formatDate` e a `buildActions` inline; substituir a chamada `buildActions(campaign)` por:

```tsx
<RowActionsMenu
  actions={buildCampaignActions(campaign, {
    onOpen: (c) => router.push(`/dialer/campaigns/${c.id}`),
    onEdit,
    onChangeStatus,
    onArchive,
    onDelete,
  })}
/>
```

5. Trocar a célula de Status inline pelo componente:

```tsx
<DataTable.Cell>
  <CampaignStatusPill status={campaign.status} />
</DataTable.Cell>
```

6. Trocar a célula de Tipo para usar o mapa importado:

```tsx
<DataTable.Cell>
  <span className="text-sm text-muted-foreground">
    {campaign.settings?.dialer_type
      ? DIALER_TYPE_TO_LABEL[campaign.settings.dialer_type] ??
        campaign.settings.dialer_type
      : "—"}
  </span>
</DataTable.Cell>
```

7. Trocar a célula de Atualizada para `formatCampaignDate`:

```tsx
<DataTable.Cell>
  <span className="text-sm text-muted-foreground">
    {formatCampaignDate(campaign.updated_at)}
  </span>
</DataTable.Cell>
```

- [ ] **Step 6: Criar o card-grid das campanhas**

Create `src/modules/dialer/campaigns/campaign-card-grid.tsx`:

```tsx
/**
 * CampaignCardGrid — visualização em cards das campanhas do Discador.
 *
 * Espelha `CampaignTable`: mesmas ações (via `buildCampaignActions`) e mesmo
 * comportamento de clique (navega para o detalhe). Sem ordenação (o modo card
 * herda o sort corrente da tabela).
 *
 * @module modules/dialer/campaigns/campaign-card-grid
 */

"use client";

import { useRouter } from "next/navigation";
import { PhoneOutgoing } from "lucide-react";
import { EntityCardGrid } from "@/components";
import { EmptyState } from "@/modules/common";
import {
  CampaignStatusPill,
  DIALER_TYPE_TO_LABEL,
  formatCampaignDate,
  buildCampaignActions,
} from "./campaign-presentation";
import type { Campaign, CampaignStatus } from "@/types/dialer";

interface CampaignCardGridProps {
  campaigns: Campaign[];
  isLoading?: boolean;
  onEdit: (c: Campaign) => void;
  onChangeStatus: (c: Campaign, s: CampaignStatus) => void;
  onArchive: (c: Campaign) => void;
  onDelete: (c: Campaign) => void;
}

export function CampaignCardGrid({
  campaigns,
  isLoading = false,
  onEdit,
  onChangeStatus,
  onArchive,
  onDelete,
}: CampaignCardGridProps) {
  const router = useRouter();
  const open = (c: Campaign) => router.push(`/dialer/campaigns/${c.id}`);

  return (
    <EntityCardGrid
      items={campaigns}
      isLoading={isLoading}
      getKey={(c) => c.id}
      empty={
        <EmptyState
          icon={PhoneOutgoing}
          title="Nenhuma campanha"
          description="Crie uma nova campanha para começar a discar."
        />
      }
      renderItem={(c) => ({
        title: c.name,
        badge: <CampaignStatusPill status={c.status} />,
        meta: `${c.project_name ?? `#${c.project_id}`} · ${
          c.settings?.dialer_type
            ? DIALER_TYPE_TO_LABEL[c.settings.dialer_type] ??
              c.settings.dialer_type
            : "—"
        } · ${formatCampaignDate(c.updated_at)}`,
        actions: buildCampaignActions(c, {
          onOpen: open,
          onEdit,
          onChangeStatus,
          onArchive,
          onDelete,
        }),
        onClick: () => open(c),
      })}
    />
  );
}
```

- [ ] **Step 7: Fiar o toggle em `Discador.tsx`**

Modify `src/views/Discador.tsx`:

1. Adicionar imports:

```tsx
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { CampaignCardGrid } from "@/modules/dialer/campaigns/campaign-card-grid";
```

(`ActionBar` já é importado — não duplicar; adicionar só `ViewToggle`, `useListViewMode`, `CampaignCardGrid`.)

2. Dentro do componente, após `const items = useMemo(...)`:

```tsx
const [view, setView] = useListViewMode("dialer.campanhas");
```

3. No `ActionBar`, inserir o `ViewToggle` entre o `<ActionBar.Separator />` e o `<CampaignFilters ... />`:

```tsx
<ActionBar.Separator />
<ViewToggle value={view} onChange={setView} />
<CampaignFilters
  filters={filters}
  activeCount={activeFiltersCount}
  onApply={applyFilters}
  onClear={clearFilters}
/>
```

4. Substituir o bloco `<CampaignTable ... />` pelo render condicional:

```tsx
{view === "cards" ? (
  <CampaignCardGrid
    campaigns={items}
    isLoading={isLoading}
    onEdit={handleEdit}
    onChangeStatus={handleChangeStatus}
    onArchive={setArchivingItem}
    onDelete={setDeletingItem}
  />
) : (
  <CampaignTable
    campaigns={items}
    isLoading={isLoading}
    currentSort={sorts}
    onSort={applySort}
    onEdit={handleEdit}
    onChangeStatus={handleChangeStatus}
    onArchive={setArchivingItem}
    onDelete={setDeletingItem}
  />
)}
```

- [ ] **Step 8: Verificar tipos + lógica**

Run:
```bash
npx tsc --noEmit && npx tsx src/modules/dialer/campaigns/campaign-presentation.check.ts
```
Expected: tsc sem erros; check `OK`.

- [ ] **Step 9: Validar visualmente (Playwright)**

Navegar para `http://localhost:88/dialer/campaigns`, clicar no ícone de cards no header, conferir: cards renderizam, badge de status colorido correto, clique no card navega para o detalhe, kebab abre o menu (sem navegar), recarregar mantém o modo cards. Repetir em **tema claro e escuro**. Voltar para tabela e conferir que filtro/paginação seguem.

- [ ] **Step 10: Commit** — pular (workspace não-git); garantir gates verdes.

---

### Task 5: Ramais — card-grid e fiar o toggle

**Files:**
- Create: `src/modules/pbx/extensions/extension-card-grid.tsx`
- Modify: `src/views/PbxRamais.tsx`

**Interfaces:**
- Consumes: `EntityCardGrid` (`@/components`), `RowActionsMenuAction` (`@/components/Dropdown`), `Extension` (`@/types/pbx`).
- Produces: `function ExtensionCardGrid(props: { extensions: Extension[]; isLoading?: boolean; onViewSummary?: (ext: Extension) => void; onEdit?: (ext: Extension) => void; onDelete?: (ext: Extension) => void; }): JSX.Element`

- [ ] **Step 1: Criar o card-grid dos ramais**

Create `src/modules/pbx/extensions/extension-card-grid.tsx`:

```tsx
/**
 * ExtensionCardGrid — visualização em cards dos ramais do PABX.
 *
 * Espelha `ExtensionTable` (mesmas ações). Card não clicável (a linha da tabela
 * também não é) — ações só pelo kebab.
 *
 * @module modules/pbx/extensions/extension-card-grid
 */

"use client";

import { Edit, Trash2, Phone, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState } from "@/modules/common";
import type { Extension } from "@/types/pbx";

interface ExtensionCardGridProps {
  extensions: Extension[];
  isLoading?: boolean;
  onViewSummary?: (ext: Extension) => void;
  onEdit?: (ext: Extension) => void;
  onDelete?: (ext: Extension) => void;
}

export function ExtensionCardGrid({
  extensions,
  isLoading = false,
  onViewSummary,
  onEdit,
  onDelete,
}: ExtensionCardGridProps) {
  return (
    <EntityCardGrid
      items={extensions}
      isLoading={isLoading}
      getKey={(e) => e.extension}
      empty={
        <EmptyState
          icon={Phone}
          title="Nenhum ramal cadastrado"
          description="Adicione ramais para gerenciar a telefonia interna."
        />
      }
      renderItem={(ext) => ({
        eyebrow: ext.extension,
        title: ext.name,
        meta: ext.department_name ?? "—",
        actions: [
          ...(onViewSummary
            ? [
                {
                  icon: BarChart3,
                  label: "Resumo",
                  onClick: () => onViewSummary(ext),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(ext),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(ext),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
```

- [ ] **Step 2: Fiar o toggle em `PbxRamais.tsx`**

Modify `src/views/PbxRamais.tsx`:

1. Adicionar imports:

```tsx
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { ExtensionCardGrid } from "@/modules/pbx/extensions/extension-card-grid";
```

2. Após `const router = useRouter();`:

```tsx
const [view, setView] = useListViewMode("pbx.ramais");
```

3. No `ActionBar`, inserir o `ViewToggle` entre `<ActionBar.Separator />` e `<ExtensionFilters ... />`:

```tsx
<ActionBar.Separator />
<ViewToggle value={view} onChange={setView} />
<ExtensionFilters
  filters={filters}
  activeCount={activeFiltersCount}
  onApply={applyFilters}
  onClear={clearFilters}
/>
```

4. Substituir o `<ExtensionTable ... />` pelo render condicional:

```tsx
{view === "cards" ? (
  <ExtensionCardGrid
    extensions={items}
    isLoading={isLoading}
    onViewSummary={handleViewSummary}
    onEdit={handleEdit}
    onDelete={setDeletingItem}
  />
) : (
  <ExtensionTable
    extensions={items}
    isLoading={isLoading}
    currentSort={sorts}
    onSort={applySort}
    onViewSummary={handleViewSummary}
    onEdit={handleEdit}
    onDelete={setDeletingItem}
  />
)}
```

- [ ] **Step 3: Verificar tipos**

Run:
```bash
npx tsc --noEmit
```
Expected: sem erros.

- [ ] **Step 4: Validar visualmente (Playwright)**

`http://localhost:88/pbx/extensions` → alternar para cards → conferir eyebrow mono (ramal), título (nome), meta (departamento), kebab com Resumo/Editar/Excluir, card NÃO clicável, persistência ao recarregar. Tema claro e escuro.

- [ ] **Step 5: Commit** — pular (workspace não-git).

---

### Task 6: Operadores — pill compartilhado, card-grid e fiar o toggle

**Files:**
- Create: `src/modules/common/active-status-pill.tsx`
- Modify: `src/modules/common/index.ts` (exportar `ActiveStatusPill`)
- Modify: `src/modules/call-center/agents/agent-table.tsx` (exportar `SHIFT_LABEL`)
- Create: `src/modules/call-center/agents/agent-card-grid.tsx`
- Modify: `src/views/CallCenterOperadores.tsx`

**Interfaces:**
- Produces: `function ActiveStatusPill(props: { active: boolean }): JSX.Element` (de `@/modules/common`) — pill Ativo (verde) / Inativo (muted), reusado por Operadores e Departamentos.
- Consumes: `SHIFT_LABEL` (de `agent-table.tsx`), `EntityCardGrid`, `ActiveStatusPill`, `Agent` (`@/types/call-center`).
- Produces: `function AgentCardGrid(props: { agents: Agent[]; isLoading?: boolean; onEdit?: (a: Agent) => void; onDelete?: (a: Agent) => void; }): JSX.Element`

- [ ] **Step 1: Criar o pill compartilhado `ActiveStatusPill`**

Create `src/modules/common/active-status-pill.tsx`:

```tsx
/**
 * ActiveStatusPill — pílula Ativo (verde) / Inativo (muted) para listagens de
 * entidades com flag booleana `active` (operadores, departamentos). Fonte única
 * do estilo, reusada por tabela e cards.
 *
 * @module modules/common/active-status-pill
 */

export function ActiveStatusPill({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-400">
      Ativo
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      Inativo
    </span>
  );
}
```

Modify `src/modules/common/index.ts` — adicionar:

```ts
export { ActiveStatusPill } from "./active-status-pill";
```

- [ ] **Step 2: Exportar `SHIFT_LABEL` em `agent-table.tsx`**

Modify `src/modules/call-center/agents/agent-table.tsx` — trocar a declaração:

```tsx
const SHIFT_LABEL: Record<string, string> = {
```
por:
```tsx
export const SHIFT_LABEL: Record<string, string> = {
```

- [ ] **Step 3: Criar o card-grid dos operadores**

Create `src/modules/call-center/agents/agent-card-grid.tsx`:

```tsx
/**
 * AgentCardGrid — visualização em cards dos operadores do Call Center.
 *
 * Espelha `AgentTable`: ação "Resumo" via router próprio (igual à tabela),
 * Editar/Excluir condicionais. Card não clicável (a linha também não é).
 *
 * @module modules/call-center/agents/agent-card-grid
 */

"use client";

import { useRouter } from "next/navigation";
import { Edit, Trash2, Headphones, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import { SHIFT_LABEL } from "./agent-table";
import type { Agent } from "@/types/call-center";

interface AgentCardGridProps {
  agents: Agent[];
  isLoading?: boolean;
  onEdit?: (a: Agent) => void;
  onDelete?: (a: Agent) => void;
}

export function AgentCardGrid({
  agents,
  isLoading = false,
  onEdit,
  onDelete,
}: AgentCardGridProps) {
  const router = useRouter();

  return (
    <EntityCardGrid
      items={agents}
      isLoading={isLoading}
      getKey={(a) => a.id}
      empty={
        <EmptyState
          icon={Headphones}
          title="Nenhum operador"
          description="Adicione operadores aos seus projetos para começar."
        />
      }
      renderItem={(agent) => ({
        eyebrow: agent.extension,
        title: agent.name,
        badge: <ActiveStatusPill active={!!agent.active} />,
        meta: `${SHIFT_LABEL[agent.shift] ?? agent.shift} · ${
          agent.project_name ?? agent.project_id
        }`,
        actions: [
          {
            icon: BarChart3,
            label: "Resumo",
            onClick: () => router.push(`/call-center/agents/${agent.id}/summary`),
          } satisfies RowActionsMenuAction,
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(agent),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(agent),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
```

- [ ] **Step 4: Fiar o toggle em `CallCenterOperadores.tsx`**

Modify `src/views/CallCenterOperadores.tsx`:

1. Adicionar imports:

```tsx
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { AgentCardGrid } from "@/modules/call-center/agents/agent-card-grid";
```

2. Após `const items = useMemo(...)`:

```tsx
const [view, setView] = useListViewMode("callcenter.operadores");
```

3. No `ActionBar`, inserir entre `<ActionBar.Separator />` e `<AgentFilters ... />`:

```tsx
<ActionBar.Separator />
<ViewToggle value={view} onChange={setView} />
<AgentFilters
  filters={filters}
  activeCount={activeFiltersCount}
  onApply={applyFilters}
  onClear={clearFilters}
/>
```

4. Substituir `<AgentTable ... />` pelo render condicional:

```tsx
{view === "cards" ? (
  <AgentCardGrid
    agents={items}
    isLoading={isLoading}
    onEdit={handleEdit}
    onDelete={setDeletingItem}
  />
) : (
  <AgentTable
    agents={items}
    isLoading={isLoading}
    currentSort={sorts}
    onSort={applySort}
    onEdit={handleEdit}
    onDelete={setDeletingItem}
  />
)}
```

- [ ] **Step 5: Verificar tipos**

Run:
```bash
npx tsc --noEmit
```
Expected: sem erros.

- [ ] **Step 6: Validar visualmente (Playwright)**

`http://localhost:88/call-center/agents` → cards → conferir eyebrow (ramal), título (nome), badge Ativo/Inativo, meta (turno · projeto), kebab Resumo/Editar/Excluir, persistência. Tema claro e escuro.

- [ ] **Step 7: Commit** — pular (workspace não-git).

---

### Task 7: Departamentos — card-grid e fiar o toggle

**Files:**
- Create: `src/modules/pbx/departments/department-card-grid.tsx`
- Modify: `src/views/PbxDepartamentos.tsx`

**Interfaces:**
- Consumes: `EntityCardGrid`, `Department` (`@/types/pbx`).
- Produces: `function DepartmentCardGrid(props: { departments: Department[]; isLoading?: boolean; onViewSummary?: (d: Department) => void; onEdit?: (d: Department) => void; onDelete?: (d: Department) => void; }): JSX.Element`

- [ ] **Step 1: Criar o card-grid dos departamentos**

Create `src/modules/pbx/departments/department-card-grid.tsx`:

```tsx
/**
 * DepartmentCardGrid — visualização em cards dos departamentos do PABX.
 *
 * Espelha `DepartmentTable`. Card não clicável (a linha também não é).
 *
 * @module modules/pbx/departments/department-card-grid
 */

"use client";

import { Edit, Trash2, Network, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import type { Department } from "@/types/pbx";

interface DepartmentCardGridProps {
  departments: Department[];
  isLoading?: boolean;
  onViewSummary?: (d: Department) => void;
  onEdit?: (d: Department) => void;
  onDelete?: (d: Department) => void;
}

export function DepartmentCardGrid({
  departments,
  isLoading = false,
  onViewSummary,
  onEdit,
  onDelete,
}: DepartmentCardGridProps) {
  return (
    <EntityCardGrid
      items={departments}
      isLoading={isLoading}
      getKey={(d) => d.id}
      empty={
        <EmptyState
          icon={Network}
          title="Nenhum departamento"
          description="Adicione um novo departamento para começar a organizar seus ramais."
        />
      }
      renderItem={(dept) => ({
        title: dept.name,
        badge: <ActiveStatusPill active={!!dept.active} />,
        meta: `${dept.extensions_count ?? 0} ramais`,
        actions: [
          ...(onViewSummary
            ? [
                {
                  icon: BarChart3,
                  label: "Resumo",
                  onClick: () => onViewSummary(dept),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(dept),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(dept),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
```

- [ ] **Step 2: Fiar o toggle em `PbxDepartamentos.tsx`**

Modify `src/views/PbxDepartamentos.tsx`:

1. Adicionar imports:

```tsx
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { DepartmentCardGrid } from "@/modules/pbx/departments/department-card-grid";
```

2. Após `const router = useRouter();`:

```tsx
const [view, setView] = useListViewMode("pbx.departamentos");
```

3. No `ActionBar`, inserir entre `<ActionBar.Separator />` e `<DepartmentFilters ... />`:

```tsx
<ActionBar.Separator />
<ViewToggle value={view} onChange={setView} />
<DepartmentFilters
  filters={filters}
  activeCount={activeFiltersCount}
  onApply={applyFilters}
  onClear={clearFilters}
/>
```

4. Substituir `<DepartmentTable ... />` pelo render condicional:

```tsx
{view === "cards" ? (
  <DepartmentCardGrid
    departments={items}
    isLoading={isLoading}
    onViewSummary={handleViewSummary}
    onEdit={handleEdit}
    onDelete={setDeletingItem}
  />
) : (
  <DepartmentTable
    departments={items}
    isLoading={isLoading}
    currentSort={sorts}
    onSort={applySort}
    onViewSummary={handleViewSummary}
    onEdit={handleEdit}
    onDelete={setDeletingItem}
  />
)}
```

- [ ] **Step 3: Verificar tipos**

Run:
```bash
npx tsc --noEmit
```
Expected: sem erros.

- [ ] **Step 4: Validar visualmente (Playwright)**

`http://localhost:88/pbx/departments` → cards → conferir título (nome), badge Ativo/Inativo, meta ("N ramais"), kebab Resumo/Editar/Excluir, persistência. Tema claro e escuro.

- [ ] **Step 5: Commit** — pular (workspace não-git).

---

### Task 8: Regenerar catálogo DS + validação final

**Files:**
- Modify (gerados): `mcp-server/data/components.json` + screenshots PNG (via script — nunca editar à mão).

- [ ] **Step 1: Regenerar Storybook estático + catálogo MCP**

Pré-requisito (uma vez): `npx playwright install chromium`. Depois, de `ez-call-frontend/`:
```bash
npm run ds:update
```
Expected: regenera `mcp-server/data/components.json` (agora com `ViewToggle`, `EntityCard`, `EntityCardGrid`) + screenshots, sem erro. Se a captura de imagem falhar no ambiente, usar `npm run ds:update:fast` (só os dados).

- [ ] **Step 2: Gate de tipos final**

Run:
```bash
npx tsc --noEmit
```
Expected: sem erros em todo o projeto.

- [ ] **Step 3: Smoke visual final (Playwright)**

Para cada uma das 4 telas (`/pbx/extensions`, `/call-center/agents`, `/dialer/campaigns`, `/pbx/departments`), em **tema claro e escuro**:
1. Alternar tabela → cards e cards → tabela.
2. Confirmar que aplicar um filtro afeta os cards igual à tabela.
3. Confirmar que a paginação funciona no modo cards.
4. Recarregar a página e confirmar que o modo escolhido persiste (preferência por usuário).
5. Confirmar que o `ViewToggle` aparece imediatamente antes do botão de filtro no header.

- [ ] **Step 4: Commit** — pular (workspace não-git). Entregar com todos os gates verdes.

---

## Notas de implementação

- **Ordem de execução:** Tasks 1–3 (fundação: componentes + hook) antes das Tasks 4–7 (por tela). Task 8 por último (depende dos componentes catalogados existirem). Tasks 5, 6 e 7 são independentes entre si após a fundação.
- **`SkeletonBar` prop `rounded`:** confirmada em uso nos table-modules existentes (ex.: `department-table.tsx:91`) — aceita `rounded="rounded-md"`/`"rounded-full"`.
- **Sort no modo card:** intencionalmente ausente (sem header de coluna). O card herda o sort corrente da tabela. Documentado como Fase 2 no spec.
- **Workspace não-git:** todos os "Commit" são no-op; o gate real é `tsc` + `check:stories`/`ds:update` + Playwright.
