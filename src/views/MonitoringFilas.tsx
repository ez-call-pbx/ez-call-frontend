/**
 * Monitoramento de Filas Page
 *
 * Acompanhamento em tempo real das filas de atendimento.
 *
 * Funcionalidades:
 * - Painel ao vivo de filas com chamadas em espera e atendidas
 *
 * @module views/MonitoringFilas
 */

"use client";

import { QueuesPanel } from "@/modules/monitoring/queues/queues-panel";

export default function MonitoringFilas() {
  return <QueuesPanel />;
}
