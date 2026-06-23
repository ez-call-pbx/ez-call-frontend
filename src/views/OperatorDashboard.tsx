/**
 * Painel do Agente Page
 *
 * Painel principal do operador/agente após login.
 *
 * Funcionalidades:
 * - Encaminha para o componente `OperatorDashboard` do módulo `operator`
 *
 * @module views/OperatorDashboard
 */

"use client";

import { OperatorDashboard as OperatorDashboardComponent } from "@/modules/operator/operator-dashboard";

export default function OperatorDashboard() {
  return <OperatorDashboardComponent />;
}
