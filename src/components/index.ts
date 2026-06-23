/**
 * @/components — Barrel file (catálogo público de componentes)
 *
 * Re-exporta os componentes catalogados de `@/components/*` e os poucos
 * primitivos shadcn (`@/components/ui/*`) que ainda não têm wrapper customizado
 * mas estão em uso pelo app.
 *
 * Premissa (ver `docs/COMPONENT_GUIDELINES.md`): nas views/módulos importe
 * SEMPRE deste barrel — `import { Button, Card, Popover } from "@/components"`.
 * NÃO importe direto de `@/components/ui/*` em código de feature.
 *
 * As únicas exceções permitidas a essa regra são:
 *  - `src/components/*.tsx` — wrappers catalogados que **encapsulam** o
 *    primitivo (ex.: `Tooltip.tsx` consome `ui/tooltip`).
 *  - `src/views/StyleGuide.tsx` — catálogo visual, importa os primitivos para
 *    documentação.
 *
 * Este arquivo é o ponto único de evolução: ao catalogar um novo primitivo,
 * adicione a re-exportação aqui.
 *
 * @module components
 */

// ── Componentes catalogados (@/components/*) ────────────────────────────────

export {
  Button,
  buttonVariants,
  CancelButton,
  SaveButton,
  type ButtonProps,
} from "./Button";

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  cardVariants,
  type CardProps,
} from "./Card";

export {
  Dialog,
  DialogHeader,
  DialogContentArea,
  DialogFooterArea,
  Confirm,
  ConfirmWithAwareness,
  InputDialog,
} from "./Dialog";

export { Tabs, type TabsVariant } from "./Tabs";

export {
  Dropdown,
  RowActionsMenu,
  type DropdownItem,
  type DropdownItemVariant,
  type DropdownActionItem,
  type DropdownSeparatorItem,
  type DropdownLabelItem,
  type DropdownRadioItem,
  type DropdownRadioOption,
  type DropdownProps,
  type RowActionsMenuAction,
  type RowActionsMenuProps,
} from "./Dropdown";

export { Tooltip } from "./Tooltip";

export { InfoHint, type InfoHintProps } from "./InfoHint";

export { Can } from "./Can";

export { RequirePermission } from "./RequirePermission";

export { Badge } from "./Badge";

export { ViewToggle, type ViewMode } from "./ViewToggle";

export {
  EntityCard,
  EntityCardGrid,
  type EntityCardProps,
  type EntityCardGridProps,
} from "./EntityCard";

export { Avatar, type AvatarProps } from "./Avatar";

export { default as Loading } from "./Loading";

export { default as Pagination } from "./Pagination";

export { DataTable } from "./DataTable";

export { ActionBar } from "./ActionBar";

export {
  BulkActionsToolbar,
  type BulkAction,
  type BulkActionsToolbarProps,
} from "./BulkActionsToolbar";

export { FilterDrawer, type FilterDrawerProps } from "./FilterDrawer";

export { DateRangePicker } from "./DateRangePicker";

export { default as SearchableSelect } from "./SearchableSelect";

export { AutoComplete } from "./AutoComplete";

export { default as InputSearch } from "./InputSearch";

export {
  MultiSelectList,
  filterAndSortOptions,
  type MultiSelectListOption,
  type MultiSelectListProps,
} from "./MultiSelectList";

export {
  SubNav,
  PbxSubNav,
  CallCenterSubNav,
  QueuesSubNav,
  CallRecordsSubNav,
} from "./SubNav";

export { default as Layout } from "./Layout";

export { default as Sidebar } from "./Sidebar";

export { default as EzCallLogo } from "./EzCallLogo";

export { Alert } from "./Alert";


// ── Dashboard components ────────────────────────────────────────────────────
//
// Componentes catalogados para dashboards (Home, PBX, Call Center).
// Pipeline de dados: `@/lib/dashboard-shape` (helpers puros) →
// `@/types/dashboard` (shape canônico) → estes componentes.

export {
  KpiCard,
  SparklineBullets,
  MetricCardWithSparkline,
  TemporalCallChart,
  TopNGrid,
  AllItemsDialog,
  DashboardLayout,
  DashboardSection,
  KpiRow,
  DonutSummary,
  StatusList,
  type KpiCardProps,
  type SparklineBulletsProps,
  type MetricCardWithSparklineProps,
  type TemporalCallChartProps,
  type TopNGridProps,
  type AllItemsDialogProps,
  type DashboardLayoutProps,
  type DashboardSectionProps,
  type KpiRowProps,
  type DonutSummaryProps,
  type StatusListProps,
  type StatusItem,
  type StatusKey,
} from "./dashboard";

// ── Primitivos shadcn em uso (sem wrapper catalogado ainda) ─────────────────
//
// Re-exportados aqui para que código de feature **nunca** precise importar de
// `@/components/ui/*`. Ao catalogar um wrapper (ex.: criar `Popover.tsx`),
// substitua a linha correspondente.

export {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "./ui/popover";

export { Separator } from "./ui/separator";

export { Skeleton } from "./ui/skeleton";
