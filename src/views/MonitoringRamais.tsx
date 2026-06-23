/**
 * Monitoramento de Ramais Page
 *
 * Acompanhamento em tempo real do status dos ramais.
 *
 * Funcionalidades:
 * - Painel ao vivo de ramais com estado atual (livre/ocupado/em chamada)
 *
 * @module views/MonitoringRamais
 */

"use client";

import { ExtensionsPanel } from "@/modules/monitoring/extensions/extensions-panel";

export default function MonitoringRamais() {
  return <ExtensionsPanel />;
}
