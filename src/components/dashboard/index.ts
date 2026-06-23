/**
 * Barrel — Dashboard components.
 *
 * Componentes catalogados de dashboard. Sempre importe via
 * `@/components` (não daqui direto, exceto dentro de `@/components/*`).
 *
 * @module components/dashboard
 */

export { KpiCard, type KpiCardProps } from "./KpiCard";
export {
  SparklineBullets,
  type SparklineBulletsProps,
} from "./SparklineBullets";
export {
  MetricCardWithSparkline,
  type MetricCardWithSparklineProps,
} from "./MetricCardWithSparkline";
export {
  TemporalCallChart,
  type TemporalCallChartProps,
} from "./TemporalCallChart";
export { DonutSummary, type DonutSummaryProps } from "./DonutSummary";
export {
  StatusList,
  type StatusListProps,
  type StatusItem,
  type StatusKey,
} from "./StatusList";
export { TopNGrid, type TopNGridProps } from "./TopNGrid";
export {
  AllItemsDialog,
  type AllItemsDialogProps,
} from "./AllItemsDialog";
export {
  DashboardLayout,
  DashboardSection,
  KpiRow,
  type DashboardLayoutProps,
  type DashboardSectionProps,
  type KpiRowProps,
} from "./DashboardLayout";
