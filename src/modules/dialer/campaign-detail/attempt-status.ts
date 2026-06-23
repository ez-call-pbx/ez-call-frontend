/**
 * Rótulos + classes (pill) de status da TENTATIVA do discador + desfecho legível.
 *
 * Contextualiza os enums técnicos (FINISHED/NO_ANSWER/...) para a auditoria humana
 * da timeline do lead. Redação alinhada com `src/lib/call-labels.ts`.
 *
 * @module modules/dialer/campaign-detail/attempt-status
 */

interface AttemptStatusMeta {
  label: string;
  pillClass: string;
}

const GREEN = "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
const BLUE = "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400";
const AMBER = "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400";
const RED = "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
/** Neutro (cinza) — também usado como pill do desfecho por failure_reason. */
export const NEUTRAL_PILL = "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";

const ATTEMPT_STATUS_META: Record<string, AttemptStatusMeta> = {
  FINISHED: { label: "Atendida", pillClass: GREEN },
  ANSWERED: { label: "Em atendimento", pillClass: BLUE },
  BRIDGED: { label: "Conectada", pillClass: BLUE },
  NO_ANSWER: { label: "Não atendida", pillClass: AMBER },
  BUSY: { label: "Ocupada", pillClass: AMBER },
  CONGESTION: { label: "Congestionada", pillClass: AMBER },
  CANCELED: { label: "Cancelada", pillClass: AMBER },
  ABANDONED: { label: "Abandonada", pillClass: AMBER },
  FAILED: { label: "Falha", pillClass: RED },
  ORIGINATED: { label: "Discando", pillClass: NEUTRAL_PILL },
  REGISTERED: { label: "Discando", pillClass: NEUTRAL_PILL },
  RINGING: { label: "Chamando", pillClass: NEUTRAL_PILL },
  WRAP_UP: { label: "Pós-atendimento", pillClass: NEUTRAL_PILL },
  CLOSED: { label: "Encerrada", pillClass: NEUTRAL_PILL },
  CREATED: { label: "Criada", pillClass: NEUTRAL_PILL },
};

/** Meta legível do status; fallback honesto = mostra o enum cru (não esconde). */
export function attemptStatusMeta(status: string): AttemptStatusMeta {
  return ATTEMPT_STATUS_META[status] ?? { label: status, pillClass: NEUTRAL_PILL };
}

const FAILURE_REASON_LABEL: Record<string, string> = {
  AGENT_NO_ANSWER: "agente não atendeu",
  ABANDONED_IN_QUEUE: "abandonou na fila",
};

/**
 * Rótulo do failure_reason **só quando acrescenta informação** (≠ do pill de status).
 * Retorna null para desconhecido/vazio → a timeline omite o desfecho (anti-redundância).
 */
export function failureReasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  if (FAILURE_REASON_LABEL[reason]) return FAILURE_REASON_LABEL[reason];
  // failure_reason pode vir qualificado, ex.: "ABANDONED_IN_QUEUE:<fila>".
  if (reason.startsWith("ABANDONED_IN_QUEUE")) return "abandonou na fila";
  if (reason.startsWith("REAPED_STUCK")) return "encerrada pelo sistema";
  return null;
}

/**
 * Rótulo humano de um desfecho de RECICLAGEM (chave opaca do contrato): ou um status
 * automático (NO_ANSWER/BUSY/CONGESTION → "Não atendida"/"Ocupada"/...) ou "disp:<id>"
 * (tabulação). Para tabulação passe `dispositionLabel` (o nome) quando disponível; sem
 * ele cai em "Tabulação" (o histórico guarda só a chave, não o nome).
 */
export function recycleOutcomeLabel(outcome: string, dispositionLabel?: string): string {
  if (outcome.startsWith("disp:")) return dispositionLabel || "Tabulação";
  return attemptStatusMeta(outcome).label;
}
