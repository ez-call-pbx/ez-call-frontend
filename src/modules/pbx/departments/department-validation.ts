import { z } from "zod";

export const departmentSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório").max(100),
  active: z.boolean().default(false),
});

export type DepartmentFormValues = z.infer<typeof departmentSchema>;
