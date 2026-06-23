/**
 * Zod schema do campo dinâmico (field).
 *
 * - Identidade do campo é o `id` (gerado no backend); não há mais `field_key`.
 * - `options` só faz sentido quando `field_type === 'SELECT'` — Zod aceita
 *   array opcional; UI mostra/esconde via watch.
 * - Snake_case espelha 100% os campos do backend.
 *
 * @module modules/dialer/campaign-detail/field-validation
 */

import { z } from "zod";

const fieldTypes = [
  "TEXT",
  "NUMBER",
  "DATE",
  "DATETIME",
  "BOOLEAN",
  "EMAIL",
  "DOCUMENT",
  "SELECT",
  "TEXTAREA",
] as const;

const fieldSources = ["IMPORTED", "CUSTOM"] as const;

const baseShape = {
  field_label: z.string().min(1, "Label é obrigatório").max(200),
  field_type: z.enum(fieldTypes),
  source: z.enum(fieldSources).default("CUSTOM"),
  options: z.array(z.string().min(1, "Opção vazia")).default([]),
  is_visible_to_agent: z.boolean().default(true),
  is_editable_by_agent: z.boolean().default(true),
  is_required_on_tabulation: z.boolean().default(false),
};

/** Create — identidade é o id (gerado no backend); sem field_key. */
export const fieldCreateSchema = z
  .object({
    ...baseShape,
  })
  .refine(
    (v) =>
      v.field_type !== "SELECT" ||
      (Array.isArray(v.options) && v.options.length > 0),
    {
      path: ["options"],
      message: "Adicione ao menos uma opção quando o tipo é SELECT",
    },
  );

/** Update — mesmo shape do create (identidade é o id). */
export const fieldUpdateSchema = z.object(baseShape).refine(
  (v) =>
    v.field_type !== "SELECT" ||
    (Array.isArray(v.options) && v.options.length > 0),
  {
    path: ["options"],
    message: "Adicione ao menos uma opção quando o tipo é SELECT",
  },
);

export type FieldCreateFormValues = z.infer<typeof fieldCreateSchema>;
export type FieldUpdateFormValues = z.infer<typeof fieldUpdateSchema>;

export const fieldDefaults: Partial<FieldCreateFormValues> = {
  field_label: "",
  field_type: "TEXT",
  source: "CUSTOM",
  options: [],
  is_visible_to_agent: true,
  is_editable_by_agent: true,
  is_required_on_tabulation: false,
};
