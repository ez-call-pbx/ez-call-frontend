import { z } from "zod";

export const projectSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório").max(100),
  active: z.boolean().default(true),
  pauses: z.array(z.string()).default([]),
});

export type ProjectFormValues = z.infer<typeof projectSchema>;
