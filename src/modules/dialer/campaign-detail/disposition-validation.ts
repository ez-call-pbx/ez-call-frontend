/**
 * Zod schema da tabulação (disposition).
 *
 * O comportamento é um RESULTADO único (outcome) — não 5 flags soltas. O outcome é
 * mapeado para as flags na borda (disposition-dialog) via disposition-outcome.ts.
 *
 * @module modules/dialer/campaign-detail/disposition-validation
 */

import { z } from "zod";

export const dispositionSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório").max(120),
  description: z.string().max(500).nullable().optional(),
  outcome: z
    .enum(["SUCCESS", "FINAL", "CALLBACK", "BLOCK_PHONE", "BLOCK_LEAD", "RETRY"])
    .default("RETRY"),
  /**
   * Ortogonal ao outcome: leads tabulados assim podem ser reciclados
   * (rediscados) numa nova rodada. Não entra em `outcomeToFlags` — é passado
   * direto ao backend.
   */
  is_recyclable: z.boolean().default(false),
  /**
   * Ortogonal ao outcome: dispensa os campos obrigatórios da campanha no modal
   * do operador. Passado direto ao backend (fica em `rest`, não entra em
   * `outcomeToFlags`).
   */
  skip_required_fields: z.boolean().default(false),
});

export type DispositionFormValues = z.infer<typeof dispositionSchema>;

export const dispositionDefaults: Partial<DispositionFormValues> = {
  name: "",
  description: "",
  outcome: "RETRY",
  is_recyclable: false,
  skip_required_fields: false,
};
