/**
 * Modelo de "Resultado da tabulação" (outcome único) ↔ flags do banco.
 *
 * As 5 flags da disposition são, na prática, um ENUM (o discador aplica em prioridade,
 * só um efeito por tabulação). Este módulo é a fonte única do mapeamento, usado pelo
 * form, dialog, templates e tabela. Contrato do backend (5 flags) não muda.
 *
 * @module modules/dialer/campaign-detail/disposition-outcome
 */

export type DispositionOutcome =
  | "SUCCESS"
  | "FINAL"
  | "CALLBACK"
  | "BLOCK_PHONE"
  | "BLOCK_LEAD"
  | "RETRY";

export interface DispositionFlags {
  is_success: boolean;
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
}

interface OutcomeMeta {
  label: string;
  description: string;
  /** Classes do pill na tabela (mesmo padrão do pill de status). */
  pillClass: string;
}

export const OUTCOME_META: Record<DispositionOutcome, OutcomeMeta> = {
  SUCCESS: {
    label: "Sucesso",
    description: "Encerra o lead (vendeu/resolveu)",
    pillClass:
      "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  },
  FINAL: {
    label: "Sem interesse",
    description: "Encerra o lead sem sucesso",
    pillClass:
      "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  },
  CALLBACK: {
    label: "Agendar retorno",
    description: "Rediscar em outro momento",
    pillClass:
      "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  },
  BLOCK_PHONE: {
    label: "Bloquear telefone",
    description: "Bloqueia só este número; tenta outros do lead",
    pillClass: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  },
  BLOCK_LEAD: {
    label: "Bloquear lead",
    description: "Não tenta mais nenhum telefone deste lead",
    pillClass: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  },
  RETRY: {
    label: "Tentar novamente",
    description: "Volta para a fila (tenta de novo depois)",
    pillClass:
      "bg-gray-100 text-gray-700 dark:bg-gray-800/40 dark:text-gray-300",
  },
};

/** Ordem de exibição no select (mais comum → menos comum). Independe da prioridade de flagsToOutcome. */
export const OUTCOME_ORDER: DispositionOutcome[] = [
  "SUCCESS",
  "FINAL",
  "CALLBACK",
  "BLOCK_PHONE",
  "BLOCK_LEAD",
  "RETRY",
];

export const OUTCOME_OPTIONS = OUTCOME_ORDER.map((o) => ({
  value: o,
  label: OUTCOME_META[o].label,
  description: OUTCOME_META[o].description,
}));

/** outcome → 5 flags (exatamente uma true, ou nenhuma p/ RETRY). */
export function outcomeToFlags(outcome: DispositionOutcome): DispositionFlags {
  return {
    is_success: outcome === "SUCCESS",
    is_final: outcome === "FINAL",
    requires_callback: outcome === "CALLBACK",
    blocks_lead: outcome === "BLOCK_LEAD",
    blocks_phone: outcome === "BLOCK_PHONE",
  };
}

/**
 * flags → outcome. Prioridade ESPELHA o discador (TabulationService):
 * is_success > blocks_lead > requires_callback > blocks_phone > is_final > nenhum.
 * Garante que a UI mostra o que o discador realmente faria (ex.: legado success+final → SUCCESS).
 */
export function flagsToOutcome(
  flags: Partial<DispositionFlags>,
): DispositionOutcome {
  if (flags.is_success) return "SUCCESS";
  if (flags.blocks_lead) return "BLOCK_LEAD";
  if (flags.requires_callback) return "CALLBACK";
  if (flags.blocks_phone) return "BLOCK_PHONE";
  if (flags.is_final) return "FINAL";
  return "RETRY";
}
