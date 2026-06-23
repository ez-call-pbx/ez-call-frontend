/**
 * WaitingCallRow
 *
 * Linha de chamada em espera numa fila. Mostra posição, caller_id,
 * tempo de espera (timer ao vivo). Destacar em vermelho se > 60s.
 *
 * @module modules/monitoring/queues/waiting-call-row
 */

"use client";

import { Phone, AlertTriangle } from "lucide-react";
import { LiveTimer } from "../_shared/live-timer";
import type { WaitingCall } from "@/types/monitoring";

interface Props {
  call: WaitingCall;
}

export function WaitingCallRow({ call }: Props) {
  const isLong = call.wait >= 60;
  const startedAt = Date.now() - call.wait * 1000;
  return (
    <div
      className={`flex items-center gap-2 px-2 py-1.5 rounded ${
        isLong ? "bg-red-50 dark:bg-red-900/30" : "bg-muted/30"
      }`}
    >
      {isLong ? (
        <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
      ) : (
        <Phone className="w-3.5 h-3.5 text-muted-foreground" />
      )}
      <span className="text-xs font-mono text-muted-foreground">
        #{call.position}
      </span>
      <span className="text-sm text-foreground font-mono flex-1 truncate">
        {call.caller_id}
      </span>
      <LiveTimer
        startedAt={startedAt}
        className={`text-xs font-mono ${
          isLong
            ? "text-red-700 dark:text-red-300 font-semibold"
            : "text-muted-foreground"
        }`}
      />
    </div>
  );
}
