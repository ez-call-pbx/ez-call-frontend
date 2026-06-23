import type { AgentEventStatus, AgentStatusAlias } from "@/types/monitoring";

export function deriveStatusAlias(
  isLogged: boolean,
  event?: AgentEventStatus,
  channel?: string,
  extensionStatus?: string,
  isIdle?: boolean,
): AgentStatusAlias {
  if (!isLogged) return "offline";
  if (event) {
    if (event.status === "LOCKED") return "pausa_improdutiva";
    return "pausa_produtiva";
  }
  if (channel) return "ocupado";
  if (extensionStatus === "1") return "emuso";
  if (extensionStatus === "2") return "recebendo";
  if (extensionStatus === "8") return "originando";
  if (isIdle) return "ocioso";
  return "disponivel";
}
