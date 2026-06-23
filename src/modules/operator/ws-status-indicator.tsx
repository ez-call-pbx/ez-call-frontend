/**
 * WsStatusIndicator
 *
 * Pill discreto que aparece SÓ quando a conexão WS do operador caiu
 * ou está reconectando. Quando `connected`, não renderiza nada —
 * estado normal não precisa de feedback visual.
 *
 * @module modules/operator/ws-status-indicator
 */

"use client";

import { Loader2, WifiOff } from "lucide-react";
import type { ConnectionStatus } from "@/hooks/use-reconnecting-ws";
import { cn } from "@/lib/utils";

interface WsStatusIndicatorProps {
  status: ConnectionStatus;
}

export function WsStatusIndicator({ status }: WsStatusIndicatorProps) {
  if (status === "connected") return null;

  const isConnecting = status === "connecting";

  return (
    <div
      className={cn(
        "h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium",
        isConnecting
          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
          : "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400",
      )}
      title={
        isConnecting
          ? "Conectando ao servidor de eventos..."
          : "Sem conexão com o servidor de eventos. Tentando reconectar."
      }
    >
      {isConnecting ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <WifiOff size={14} />
      )}
      <span>{isConnecting ? "Reconectando..." : "Offline"}</span>
    </div>
  );
}
