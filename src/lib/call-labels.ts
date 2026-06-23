/**
 * Tradução de tipos de chamada e disposições — espelha
 * `ez-call-api/App/Model/Constants.php` (fonte da verdade).
 *
 * @module lib/call-labels
 */

import type { CallType, SyntheticCallType, Disposition } from "@/types/reports";

const CALL_TYPE_LABELS: Record<string, string> = {
  INCOMING: "Entrada",
  OUTGOING: "Saída",
  ANSWEREDINQUEUE: "Entrada (Fila)",
  ABANDONEDINQUEUE: "Abandonada (Fila)",
  ABANDONEDINIVR: "Abandonada (URA)",
  INTERNALIN: "Interna (Entrada)",
  INTERNALOUT: "Interna (Saída)",
  TRANSFER: "Transferência",
  ABANDONED: "Abandonada",
  TOTAL: "Total",
};

export function callTypeLabel(type: CallType | SyntheticCallType | string): string {
  return CALL_TYPE_LABELS[type] ?? type;
}

const DISPOSITION_LABELS: Record<string, string> = {
  ANSWERED: "Atendida",
  "NO ANSWER": "Não atendida",
  BUSY: "Ocupada",
  FAILED: "Falha",
  CONGESTION: "Congestionada",
  ABANDONED: "Abandonada",
};

export function dispositionLabel(d: Disposition | string): string {
  return DISPOSITION_LABELS[d] ?? d;
}

/**
 * Disposições sem gravação útil — player/download devem ficar desativados.
 * "erro"/"falha" → FAILED, "congestão" → CONGESTION (não há gravação quando a
 * chamada nem completou). Retorna o tooltip a exibir, ou null se o áudio é OK.
 */
const AUDIO_UNAVAILABLE_DISPOSITIONS = new Set(["FAILED", "CONGESTION", "ERROR"]);
export function audioDisabledReason(
  disposition?: string | null,
): string | null {
  if (
    disposition &&
    AUDIO_UNAVAILABLE_DISPOSITIONS.has(disposition.toUpperCase())
  ) {
    return "Áudio indisponível";
  }
  return null;
}

/* -----------------------------------------------------------------------------
 * Tons semânticos de status/tipo — FONTE ÚNICA
 *
 * Mapeiam status (disposition) e tipo de chamada para um tom semântico. A
 * tradução tom → classes Tailwind vive no componente `StatusBadge`/`CallTypeBadge`
 * (`modules/common/status-badge.tsx`). Aqui ficam só os dados (sem JSX), para
 * este módulo continuar puro e importável em qualquer lugar.
 *
 * Para mudar a cor de um status em TODAS as superfícies (Registros + relatórios
 * analíticos), basta editar o mapa correspondente aqui.
 * --------------------------------------------------------------------------- */
export type BadgeTone =
  | "success" // verde — atendida / sucesso
  | "warning" // âmbar — não atendida
  | "caution" // laranja — ocupada / congestionada
  | "attention" // rosa — abandonada
  | "danger" // vermelho — falha
  | "inbound" // azul — entrada
  | "outbound" // teal — saída
  | "internal" // violeta — interna
  | "neutral"; // cinza — total / transferência / fallback

const DISPOSITION_TONE: Record<string, BadgeTone> = {
  ANSWERED: "success",
  "NO ANSWER": "warning",
  BUSY: "caution",
  CONGESTION: "caution",
  FAILED: "danger",
  ABANDONED: "attention",
};

export function dispositionTone(d: Disposition | string): BadgeTone {
  return DISPOSITION_TONE[d] ?? "neutral";
}

const CALL_TYPE_TONE: Record<string, BadgeTone> = {
  INCOMING: "inbound",
  ANSWEREDINQUEUE: "inbound",
  OUTGOING: "outbound",
  INTERNALIN: "internal",
  INTERNALOUT: "internal",
  TRANSFER: "neutral",
  ABANDONED: "attention",
  ABANDONEDINQUEUE: "attention",
  ABANDONEDINIVR: "attention",
  TOTAL: "neutral",
};

export function callTypeTone(
  type: CallType | SyntheticCallType | string,
): BadgeTone {
  return CALL_TYPE_TONE[type] ?? "neutral";
}
