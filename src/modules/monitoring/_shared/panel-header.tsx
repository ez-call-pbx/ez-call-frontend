/**
 * PanelHeader
 *
 * Projeta o cabeçalho do painel de monitoramento para a barra UNIFICADA
 * do MonitoringShell, via createPortal:
 *  - slot esquerdo:  ConnectionIndicator + título + lastUpdate
 *  - slot direito:   `trailing` (KPI toggle, fullscreen, opções)
 *
 * A `kpi` (KpiStrip) continua renderizada in-flow no topo do corpo do
 * painel — controlada pelo toggle que agora mora na barra do shell.
 *
 * Não renderiza barra própria. Assinatura pública inalterada — os 4
 * painéis não mudam.
 *
 * @module modules/monitoring/_shared/panel-header
 */

"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ConnectionIndicator } from "./connection-indicator";
import { useMonitoringHeaderSlots } from "./monitoring-header-slot";
import type { ConnectionStatus } from "@/hooks/use-monitoring";

interface PanelHeaderProps {
  connectionStatus: ConnectionStatus;
  lastUpdate?: Date;
  /** KPI strip ou outro conteúdo central (opcional), renderizado in-flow. */
  kpi?: ReactNode;
  /** Botão de opções/ações à direita, projetado no slot direito da barra. */
  trailing?: ReactNode;
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function PanelHeader({
  connectionStatus,
  lastUpdate,
  kpi,
  trailing,
}: PanelHeaderProps) {
  const { leftEl, rightEl } = useMonitoringHeaderSlots();

  return (
    <>
      {leftEl &&
        createPortal(
          <div className="flex items-center gap-3 min-w-0 p-2 border rounded-md">
            <ConnectionIndicator status={connectionStatus} />

            {lastUpdate && (
              <span className="text-xs text-muted-foreground hidden md:inline whitespace-nowrap opacity-70">
                atualizado às {formatTime(lastUpdate)}
              </span>
            )}
          </div>,
          leftEl,
        )}

      {rightEl &&
        trailing &&
        createPortal(
          <div className="flex items-center gap-2">{trailing}</div>,
          rightEl,
        )}

      {kpi && <div className="pt-4">{kpi}</div>}
    </>
  );
}
