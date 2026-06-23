/**
 * DeviceStateBadge
 *
 * Pill que mostra o estado do softphone do operador. Vem do WS via
 * `useAgentSocket().deviceState` (subjects `initialize` e
 * `device-state-change`).
 *
 * Quando o estado vira `UNAVAILABLE`, dispara toast.error UMA vez avisando
 * que o softphone caiu — espelha o legado `Dashboard/Operator/index.js:36-40`.
 *
 * @module modules/operator/device-state-badge
 */

"use client";

import { useEffect, useRef } from "react";
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  CheckCircle2,
  Circle,
} from "lucide-react";
import type { AgentDeviceState } from "@/hooks/use-agent-socket";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface DeviceStateBadgeProps {
  state: AgentDeviceState;
}

interface StateConfig {
  label: string;
  icon: typeof Circle;
  className: string;
}

// Backend só emite 5 estados (NOT_INUSE, INUSE, BUSY, RINGING, UNAVAILABLE)
// — `ONHOLD` e `INVALID` existem no tipo defensivamente. Para esses casos,
// caímos no `default` (cinza neutro).
const CONFIG: Record<AgentDeviceState, StateConfig> = {
  NOT_INUSE: {
    label: "Disponível",
    icon: CheckCircle2,
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400",
  },
  INUSE: {
    label: "Em atendimento",
    icon: PhoneCall,
    className:
      "bg-orange-100 text-orange-700 dark:bg-orange-950/30 dark:text-orange-400",
  },
  RINGING: {
    label: "Recebendo",
    icon: PhoneIncoming,
    className:
      "bg-violet-100 text-violet-700 dark:bg-violet-950/30 dark:text-violet-400",
  },
  BUSY: {
    label: "Ocupado",
    icon: PhoneCall,
    className:
      "bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400",
  },
  ONHOLD: {
    label: "Em espera",
    icon: PhoneCall,
    className:
      "bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400",
  },
  UNAVAILABLE: {
    label: "Desconectado",
    icon: PhoneOff,
    className:
      "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400",
  },
  INVALID: {
    label: "Inválido",
    icon: PhoneOff,
    className:
      "bg-muted text-muted-foreground",
  },
};

export function DeviceStateBadge({ state }: DeviceStateBadgeProps) {
  const cfg = CONFIG[state];

  // Toast só na TRANSIÇÃO para UNAVAILABLE. Sem ref de "estado anterior",
  // o toast dispararia em todo re-render. Espelha o legado que mostrava
  // o toast quando o socket emitia 'UNAVAILABLE' (não em mount).
  const prevStateRef = useRef<AgentDeviceState>(state);
  useEffect(() => {
    if (
      state === "UNAVAILABLE" &&
      prevStateRef.current !== "UNAVAILABLE"
    ) {
      toast(
        "Dispositivo não está disponível! Verifique seu softphone.",
        "error",
      );
    }
    prevStateRef.current = state;
  }, [state]);

  const Icon = cfg.icon;

  return (
    <div
      className={cn(
        "h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium",
        cfg.className,
      )}
      title={`Status do softphone: ${cfg.label}`}
    >
      <Icon size={14} />
      <span>{cfg.label}</span>
    </div>
  );
}
