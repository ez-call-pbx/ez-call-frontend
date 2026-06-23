/**
 * /monitoring — Dashboard de Monitoramento (em tempo real)
 *
 * @module app/(protected)/monitoring/page
 */

import { DashboardPanel } from "@/modules/monitoring/dashboard/dashboard-panel";

export const dynamic = "force-dynamic";

export default function MonitoringDashboardPage() {
  return <DashboardPanel />;
}
