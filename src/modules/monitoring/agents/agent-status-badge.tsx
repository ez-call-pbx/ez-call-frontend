/**
 * AgentStatusBadge
 *
 * Badge pílula colorido conforme status do agente.
 *
 * @module modules/monitoring/agents/agent-status-badge
 */

"use client";

import type { AgentStatusAlias } from "@/types/monitoring";
import { statusInfo, eventStatusOverride } from "../_shared/status-utils";

interface Props {
  status: AgentStatusAlias;
  eventStatus?: "ABERTO" | "LATE" | "LOCKED";
  /**
   * Sobrescreve o texto do badge mantendo as cores derivadas do `status`.
   * Usado no painel de Filas para mostrar o nome real da pausa
   * (ex: "Almoço", "Banheiro") em vez do slug genérico — espelha
   * `<ExtensionPause>` do ez-call-front legado.
   */
  label?: string;
}

export function AgentStatusBadge({ status, eventStatus, label }: Props) {
  const override = eventStatusOverride(eventStatus);
  const info = override ?? statusInfo(status);
  const text = label && label.trim() ? label : info.label;
  return (
    <span
      // `title` mostra o texto completo no tooltip nativo quando truncado.
      title={text}
      className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium border ${info.bg} ${info.text} ${info.border} w-full max-w-full truncate whitespace-nowrap`}
    >
      {text}
    </span>
  );
}
