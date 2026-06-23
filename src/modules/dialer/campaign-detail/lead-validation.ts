/**
 * Zod schema do modal "Novo lead".
 *
 * @module modules/dialer/campaign-detail/lead-validation
 */

import { z } from "zod";
import type { LeadFormValues } from "@/types/dialer";

export const leadCreateSchema = z
  .object({
    list_mode: z.enum(["existing", "new"]),
    list_id: z.string().optional(),
    list_name: z.string().optional(),
    name: z.string().optional(),
    document: z.string().optional(),
    email: z.string().optional(),
    external_reference: z.string().optional(),
    phones: z
      .array(z.object({ number: z.string() }))
      .min(1, "Informe ao menos um telefone"),
    field_values: z.record(z.string(), z.string()).optional(),
  })
  .refine((d) => (d.list_mode === "existing" ? !!d.list_id : true), {
    message: "Selecione um mailing",
    path: ["list_id"],
  })
  .refine((d) => (d.list_mode === "new" ? !!d.list_name?.trim() : true), {
    message: "Informe o nome do mailing",
    path: ["list_name"],
  })
  .refine((d) => d.phones.some((p) => p.number.trim() !== ""), {
    message: "Informe ao menos um telefone",
    path: ["phones"],
  });

export const leadDefaults: LeadFormValues = {
  list_mode: "existing",
  list_id: "",
  list_name: "",
  name: "",
  document: "",
  email: "",
  external_reference: "",
  phones: [{ number: "" }],
  field_values: {},
};
