import { z } from "zod";
import { PASSWORD_MIN_LENGTH, PASSWORD_MIN_MESSAGE } from "@/lib/password-policy";

const userBase = {
  name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
  email: z.string().email("E-mail inválido"),
  username: z.string().min(1, "Usuário é obrigatório"),
  role_id: z.string().min(1, "Grupo é obrigatório"),
  active: z.boolean().default(true),
  projects: z.array(z.string()).optional().default([]),
  departments: z.array(z.string()).optional().default([]),
};

export const userCreateSchema = z
  .object({
    ...userBase,
    password: z.string().min(PASSWORD_MIN_LENGTH, PASSWORD_MIN_MESSAGE),
    passwordConfirm: z.string(),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: "As senhas não coincidem",
    path: ["passwordConfirm"],
  });

export const userUpdateSchema = z
  .object({
    ...userBase,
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

export type UserCreateFormValues = z.infer<typeof userCreateSchema>;
export type UserUpdateFormValues = z.infer<typeof userUpdateSchema>;
export type UserFormValues = UserCreateFormValues | UserUpdateFormValues;
