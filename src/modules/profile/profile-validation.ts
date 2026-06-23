/**
 * Schemas de validação do "Meus dados" (auto-atualização do próprio perfil).
 *
 * Diferente do `userUpdateSchema` (modules/users/user-validation): este é
 * para o usuário editar a si mesmo — sem role, grupo, projetos,
 * departamentos ou switch ativo. Apenas dados pessoais.
 *
 * @module modules/profile/profile-validation
 */

import { z } from "zod";
import { PASSWORD_MIN_LENGTH, PASSWORD_MIN_MESSAGE } from "@/lib/password-policy";

export const profileUpdateSchema = z
  .object({
    name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
    email: z.string().email("E-mail inválido"),
    username: z.string().min(1, "Login é obrigatório"),
    password: z.string().optional().or(z.literal("")),
    passwordConfirm: z.string().optional().or(z.literal("")),
  })
  .refine(
    (data) =>
      !data.password ||
      data.password.length === 0 ||
      data.password.length >= PASSWORD_MIN_LENGTH,
    {
      message: PASSWORD_MIN_MESSAGE,
      path: ["password"],
    },
  )
  .refine((data) => (data.password || "") === (data.passwordConfirm || ""), {
    message: "As senhas não coincidem",
    path: ["passwordConfirm"],
  });

export type ProfileUpdateFormValues = z.infer<typeof profileUpdateSchema>;
