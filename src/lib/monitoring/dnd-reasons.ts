/**
 * dnd-reasons — espelho TS da fonte de verdade dos MOTIVOS de DND.
 *
 * Canônico (PHP): ez-call-api/App/Util/DndReason.php
 * Doc:            ez-call-api/docs/DND_REASONS.md
 * Espelho (Node): ez-call-dialer/src/constants/dndReasons.js
 *
 * O valor gravado no AstDB (família `DND`, key = ramal) é um MOTIVO, não um
 * booleano. Mesmo vocabulário vale para o `reason` do QueuePause
 * (member.pausedreason).
 *
 * CONVENÇÃO DO FIO: `BASE-QUALIFICADOR`, UPPER-CASE em INGLÊS, com HÍFEN.
 * A BASE governa a pertinência; o QUALIFICADOR revela a origem/propósito.
 * `normalizeDndReason()` casa pela BASE (prefixo até o 1º hífen).
 *
 * @module lib/monitoring/dnd-reasons
 */

export const DndReason = {
  // Bases (governam pertinência)
  LOGOUT: "LOGOUT",
  PAUSE: "PAUSE",
  LOGIN: "LOGIN",
  MANUAL: "MANUAL",
  DEVICE: "DEVICE",
  DIALER: "DIALER",
  SYSTEM: "SYSTEM",
  UNKNOWN: "UNKNOWN",
  // Códigos qualificados (valor de fio)
  LOGOUT_AGENT: "LOGOUT-AGENT",
  LOGOUT_SUPERVISOR: "LOGOUT-SUPERVISOR",
  LOGOUT_SYSTEM: "LOGOUT-SYSTEM",
  PAUSE_PRODUCTIVE: "PAUSE-PRODUCTIVE",
  PAUSE_UNPRODUCTIVE: "PAUSE-UNPRODUCTIVE",
  LOGIN_LOCKED: "LOGIN-LOCKED",
  LOGIN_UNVALIDATED: "LOGIN-UNVALIDATED",
  MANUAL_PANEL: "MANUAL-PANEL",
  DIALER_TABULATION: "DIALER-TABULATION",
} as const;

export type DndReasonCode = (typeof DndReason)[keyof typeof DndReason];

const BASES = new Set<string>([
  DndReason.LOGOUT,
  DndReason.PAUSE,
  DndReason.LOGIN,
  DndReason.MANUAL,
  DndReason.DEVICE,
  DndReason.DIALER,
  DndReason.SYSTEM,
]);

// Labels PT-BR (texto de UI). Aceita código qualificado OU base.
const LABELS: Record<string, string> = {
  [DndReason.LOGOUT]: "Deslogado",
  [DndReason.LOGOUT_AGENT]: "Deslogado (agente)",
  [DndReason.LOGOUT_SUPERVISOR]: "Deslogado (supervisor)",
  [DndReason.LOGOUT_SYSTEM]: "Deslogado (sistema)",
  [DndReason.PAUSE]: "Em pausa",
  [DndReason.PAUSE_PRODUCTIVE]: "Pausa produtiva",
  [DndReason.PAUSE_UNPRODUCTIVE]: "Pausa improdutiva",
  [DndReason.LOGIN]: "Login",
  [DndReason.LOGIN_LOCKED]: "Login bloqueado",
  [DndReason.LOGIN_UNVALIDATED]: "Login não validado",
  [DndReason.MANUAL]: "DND manual",
  [DndReason.MANUAL_PANEL]: "DND manual",
  [DndReason.DEVICE]: "Aparelho em DND",
  [DndReason.DIALER]: "Discador",
  [DndReason.DIALER_TABULATION]: "Em tabulação",
  [DndReason.SYSTEM]: "Indisponível (sistema)",
  [DndReason.UNKNOWN]: "Indisponível",
};

/** Resolve um valor cru para a BASE canônica (desconhecido/vazio → UNKNOWN). */
export function normalizeDndReason(raw: unknown): DndReasonCode {
  if (raw == null || String(raw).trim() === "") return DndReason.UNKNOWN;
  const v = String(raw).trim().toUpperCase();
  const pos = v.indexOf("-");
  const base = pos === -1 ? v : v.slice(0, pos);
  return (BASES.has(base) ? base : DndReason.UNKNOWN) as DndReasonCode;
}

/** Qualificador (parte após o 1º hífen) ou null. Ex.: "PAUSE-UNPRODUCTIVE" → "UNPRODUCTIVE". */
export function dndReasonQualifier(raw: unknown): string | null {
  const v = raw == null ? "" : String(raw).trim().toUpperCase();
  const pos = v.indexOf("-");
  return pos === -1 ? null : v.slice(pos + 1) || null;
}

/**
 * Label PT-BR — tenta o código completo, cai para a base, depois UNKNOWN.
 * `fallbackToRaw` (default false): valor desconhecido devolve o texto cru em
 * vez de "Indisponível" — útil para superfícies que podem receber motivos
 * livres (ex.: pausa nomeada vinda direto do FreePBX).
 */
export function dndReasonLabel(
  raw: unknown,
  opts: { fallbackToRaw?: boolean } = {},
): string {
  const v = raw == null ? "" : String(raw).trim().toUpperCase();
  if (LABELS[v]) return LABELS[v];
  const base = normalizeDndReason(raw);
  if (base === DndReason.UNKNOWN && opts.fallbackToRaw) {
    const s = raw == null ? "" : String(raw).trim();
    if (s) return s;
  }
  return LABELS[base] ?? LABELS[DndReason.UNKNOWN];
}
