/**
 * Monitoramento de Agentes Page
 *
 * Acompanhamento em tempo real dos agentes/operadores logados.
 *
 * Funcionalidades:
 * - Painel ao vivo de agentes com status atual
 *
 * @module views/MonitoringAgentes
 */

"use client";

import { AgentsPanel } from "@/modules/monitoring/agents/agents-panel";

export default function MonitoringAgentes() {
  return <AgentsPanel />;
}
