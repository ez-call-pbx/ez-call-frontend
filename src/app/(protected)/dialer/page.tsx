/**
 * /dialer — entrada canônica do módulo Discador.
 *
 * Renderiza o dashboard global (`DiscadorDashboard`) com KPIs em tempo real
 * + lista compacta de campanhas em operação. Quem quer drilldown clica numa
 * campanha → vai pro detalhe (Visão geral, Mailing, etc.).
 *
 * @module app/(protected)/dialer/page
 */

import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import DiscadorDashboard from "@/views/DiscadorDashboard";

export default function DialerIndexPage() {
  return (
    <RequirePermission perm={PERMISSIONS.DIALER}>
      <DiscadorDashboard />
    </RequirePermission>
  );
}
