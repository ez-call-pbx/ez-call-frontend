import { z } from "zod";

export const phoneContactSchema = z.object({
  name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
  extension: z.string().min(1, "Telefone é obrigatório"),
  phone: z.string().optional(),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")),
  description: z.string().optional(),
});

export type PhoneContactFormValues = z.infer<typeof phoneContactSchema>;
