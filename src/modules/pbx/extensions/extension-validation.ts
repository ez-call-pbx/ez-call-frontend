import { z } from "zod";

const alphanumericUnderline = /^[_A-Za-z0-9]+$/;
const onlyDigits = /^\d+$/;

const extensionRest = {
  name: z.string().min(4, "Mínimo 4 caracteres").max(50, "Máximo 50 caracteres"),
  account_code: z
    .string()
    .min(2, "Mínimo 2 caracteres")
    .max(255)
    .regex(alphanumericUnderline, "Apenas letras, números e underline"),
  department_id: z.string().min(1, "Departamento é obrigatório"),
  phone1: z.string().optional().or(z.literal("")),
  phone2: z.string().optional().or(z.literal("")),
  email: z.string().email("Email inválido").optional().or(z.literal("")),
  skype: z.string().min(4).max(150).optional().or(z.literal("")),
};

export const createExtensionSchema = z.object({
  extension: z
    .string()
    .min(2, "Mínimo 2 dígitos")
    .max(20, "Máximo 20 dígitos")
    .regex(onlyDigits, "Apenas números"),
  password: z
    .string()
    .min(4, "Mínimo 4 caracteres")
    .max(255)
    .regex(alphanumericUnderline, "Apenas letras, números e underline"),
  ...extensionRest,
});

export const updateExtensionSchema = z.object({
  // No update o ramal é a PK (readonly, enviado pela URL — não pelo body). `coerce`
  // tolera o valor vir como number do backend e `optional` evita "Valor inválido" /
  // obrigatório ao editar os demais campos. NÃO é validado nem editável.
  extension: z.coerce.string().optional(),
  password: z
    .string()
    .max(255)
    .regex(alphanumericUnderline, "Apenas letras, números e underline")
    .optional()
    .or(z.literal("")),
  ...extensionRest,
});

/** @deprecated Mantido para compat — prefira create/update schemas. */
export const extensionBaseSchema = z.object({
  extension: z.string(),
  ...extensionRest,
});

export type CreateExtensionFormValues = z.infer<typeof createExtensionSchema>;
export type UpdateExtensionFormValues = z.infer<typeof updateExtensionSchema>;
export type ExtensionFormValues = CreateExtensionFormValues | UpdateExtensionFormValues;
