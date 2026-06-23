# UI Consistency Brief — EzCall Module Refactor

Specification for replacing raw empty/loading strings with standard EzCall components.

## Components to use

### 1. EmptyState — `@/modules/common`
```tsx
import { EmptyState } from "@/modules/common";
import { Inbox, Users, Phone, ... } from "lucide-react";

<EmptyState
  icon={Inbox}
  title="Nenhum registro encontrado"
  description="Ajuste os filtros ou adicione um novo registro."
  variant="default" // | "primary" | "info" | "warning" | "danger"
  action={{ label: "Adicionar", onClick: handleAdd }}  // optional
/>
```

Use compact mode (`compact={true}`) when inside cards or dialogs (less padding).

### 2. SkeletonBar — `@/modules/common/skeleton`
```tsx
import { SkeletonBar } from "@/modules/common/skeleton";

// Table row skeleton
<tr><td><SkeletonBar className="h-4 w-32" /></td>...</tr>
```

### 3. Loading — `@/components/Loading`
```tsx
import Loading from "@/components/Loading";

<Loading message="Carregando..." />
```

### 4. PageLoading — `@/modules/common`
```tsx
import { PageLoading } from "@/modules/common";

<PageLoading message="Carregando..." />
```

## What to replace

### Empty states (raw → `<EmptyState>`)

| Current | Use EmptyState with |
|---|---|
| `"Nenhum departamento encontrado."` | `icon={Network} title="Nenhum departamento" description="Adicione um novo departamento para começar."` |
| `"Nenhum ramal encontrado."` | `icon={Phone} title="Nenhum ramal" description="..."` |
| `"Nenhum projeto encontrado."` | `icon={Briefcase} title="Nenhum projeto" description="..."` |
| `"Nenhum usuário encontrado."` | `icon={Users} title="Nenhum usuário"` |
| `"Nenhum registro encontrado."` | `icon={FileText} title="Nenhum registro"` |
| `"Nenhuma fila encontrada."` | `icon={List} title="Nenhuma fila"` |
| `"Nenhum membro nesta fila."` | `icon={UserCheck} title="Nenhum membro" compact` |
| `"Nenhuma pausa disponível"` | `icon={Pause} title="Nenhuma pausa disponível"` |
| `"Nenhum evento registrado hoje."` | `icon={Activity} title="Sem eventos hoje" compact` |
| `"Nenhuma chamada registrada hoje."` | `icon={Phone} title="Sem chamadas hoje" compact` |
| `"Sem dados disponíveis."` (charts) | `icon={BarChart3} title="Sem dados para exibir" description="Os dados aparecerão quando houver atividade."` |

### Loading states (raw → `<Loading>` or skeleton)

| Current | Use |
|---|---|
| `"Carregando..."` inside views | `<Loading message="Carregando..." />` |
| `"Carregando..."` inside table | skeleton rows with `<SkeletonBar>` (3-5 rows) |
| `"Carregando..."` inside dialog | `<Loading />` centered |

## Rules

1. **NEVER write `"Nenhum X encontrado"` as a `<div>`** — always use `<EmptyState>` with an icon and meaningful description.
2. **NEVER write `"Carregando..."` as raw text** — use `<Loading>` or skeleton rows.
3. **Pick the icon meaningful to the entity** (Phone for ramais, Users for usuários, BarChart3 for charts, etc.).
4. **Add a helpful description** — empty state shouldn't just say "nothing here"; it should hint what to do next.
5. **Defensive rendering on charts** — `data` from API may be `undefined`. Always `(data ?? []).map(...)` and show `EmptyState` if length 0.

## Files to refactor (by module)

### PBX module
- `src/modules/pbx/departments/department-table.tsx` (loading + empty)
- `src/modules/pbx/extensions/extension-table.tsx` (loading + empty)
- `src/modules/pbx/reports/pbx-analytic-table.tsx` (loading + empty)
- `src/modules/pbx/reports/pbx-synthetic-table.tsx` (loading + empty)
- `src/modules/pbx/dashboard/pbx-dashboard.tsx` (chart empty + defensive)
- `src/views/Pbx.tsx` (page-level loading)
- `src/modules/pbx/departments/department-dialog.tsx` (dialog loading)
- `src/modules/pbx/extensions/extension-dialog.tsx` (dialog loading)

### Call Center module
- `src/modules/call-center/projects/project-table.tsx`
- `src/modules/call-center/projects/project-dialog.tsx`
- `src/modules/call-center/dashboard/cc-dashboard.tsx` (chart empty)
- `src/modules/call-center/dashboard/cc-project-overview.tsx` (defensive map already done)
- `src/views/CallCenter.tsx`

### Call Records module
- `src/modules/call-records/call-record-table.tsx`
- `src/modules/call-records/dashboard/call-records-dashboard.tsx`
- `src/views/CallRecords.tsx`

### Queues module
- `src/modules/queues/queue-table.tsx`
- `src/modules/queues/queue-members-dialog.tsx`
- `src/modules/queues/sla/sla-table.tsx`
- `src/modules/queues/sla/sla-filters.tsx`

### Users / PhoneList / Misc
- `src/modules/users/user-table.tsx`
- `src/modules/users/user-dialog.tsx`
- `src/modules/users/organization-switcher-dialog.tsx`
- `src/modules/phone-list/phone-list-dialog.tsx`

### Operator (agent panel)
- `src/modules/operator/operator-dashboard.tsx`
- `src/modules/operator/last-events.tsx`
- `src/modules/operator/last-calls.tsx`
- `src/modules/operator/pause-selector.tsx`
- `src/modules/operator/phone-list-dialog.tsx`
- `src/modules/operator/work-journey-chart.tsx`

## Quality gate

`cd ez-call-frontend && npx tsc --noEmit` must pass with zero output after refactor.
