"use client";

import type { BadgeTone } from "@/lib/call-labels";
import { TonePill } from "@/modules/common/status-badge";

/**
 * LiveStatusBadge — rótulo + cor para os estados AO VIVO dos resumos agregados.
 * Cobre device-state de ramal (depto), status de agente (projeto) e estado de
 * membro de fila. Reusa o sistema de tons (`TonePill`/`BadgeTone`) das pílulas
 * de status — cores próprias por estado (verde/azul/âmbar/vermelho/cinza), não
 * as 4 variantes do Badge base. Desconhecidos caem em "neutral".
 *
 * @module modules/common/live-status-badge
 */

const MAP: Record<string, { label: string; tone: BadgeTone }> = {
  // device-state (ramais / membros de fila)
  INUSE: { label: "Em uso", tone: "inbound" },
  NOT_INUSE: { label: "Livre", tone: "success" },
  UNAVAILABLE: { label: "Indisponível", tone: "neutral" },
  UNKNOWN: { label: "Desconhecido", tone: "neutral" },
  // status de agente (projeto) / membro de fila
  DISPONIVEL: { label: "Disponível", tone: "success" },
  EM_PAUSA: { label: "Em pausa", tone: "warning" },
  EM_LIGACAO: { label: "Em ligação", tone: "inbound" },
  INDISPONIVEL: { label: "Indisponível", tone: "neutral" },
  BLOQUEADO: { label: "Bloqueado", tone: "danger" },
};

export function LiveStatusBadge({ status }: { status: string | null | undefined }) {
  const key = (status ?? "UNKNOWN").toUpperCase();
  const cfg = MAP[key] ?? { label: status ?? "—", tone: "neutral" as BadgeTone };
  return <TonePill tone={cfg.tone}>{cfg.label}</TonePill>;
}
