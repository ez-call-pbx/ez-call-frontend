import { z } from "zod";

export const pauseSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório"),
  description: z.string().min(1, "Descrição é obrigatória"),
  type: z.enum(["PRODUTIVO", "IMPRODUTIVO"]),
  limit: z.coerce
    .number({ error: "Informe um número" })
    .int("Use um número inteiro")
    .min(1, "Valor mínimo: 1")
    .max(720, "Valor máximo: 720"),
  tolerance: z.coerce
    .number({ error: "Informe um número" })
    .int("Use um número inteiro")
    .min(1, "Valor mínimo: 1")
    .max(11, "Valor máximo: 11"),
  active: z.boolean().default(true),
  projects: z.array(z.string()).default([]),
});

export type PauseFormValues = z.infer<typeof pauseSchema>;
