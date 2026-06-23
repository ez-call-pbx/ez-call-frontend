/**
 * Rótulos + classes (pill) de status do LEAD do discador.
 *
 * Fonte única reusada pela lead-table e pela timeline de auditoria — evita
 * divergência de redação (ex.: INVALID = "Esgotado", não "Inválido").
 *
 * @module modules/dialer/leads/lead-status
 */

import type { LeadStatus } from "@/types/dialer";

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  IMPORTED: "Importado",
  READY: "Pronto",
  DIALING: "Discando",
  IN_ATTENDANCE: "Em atendimento",
  SCHEDULED: "Agendado",
  COMPLETED: "Concluído",
  BLOCKED: "Bloqueado",
  INVALID: "Esgotado",
};

export const LEAD_STATUS_CLASSES: Record<LeadStatus, string> = {
  IMPORTED: "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
  READY: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  DIALING: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  IN_ATTENDANCE: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  SCHEDULED: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  COMPLETED: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  BLOCKED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  INVALID: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};
