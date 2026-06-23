/**
 * ConnectionIndicator
 *
 * Badge de status da conexão WebSocket. Verde = conectado,
 * amarelo = reconectando, vermelho = desconectado.
 *
 * @module modules/monitoring/_shared/connection-indicator
 */

"use client";

import type { ConnectionStatus } from "@/hooks/use-monitoring";

interface Props {
  status: ConnectionStatus;
  className?: string;
}

export function ConnectionIndicator({ status, className }: Props) {
  const map: Record<ConnectionStatus, { color: string; label: string }> = {
    connected: { color: "bg-green-500", label: "Conectado" },
    connecting: { color: "bg-amber-500", label: "Conectando" },
    disconnected: { color: "bg-red-500", label: "Desconectado" },
  };
  const { color, label } = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${className ?? ""}`}
    >
      <span
        className={`w-2 h-2 rounded-full ${color} ${
          status === "connecting" ? "animate-pulse" : ""
        }`}
      />
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}
