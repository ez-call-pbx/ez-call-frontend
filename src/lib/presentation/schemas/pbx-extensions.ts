/**
 * PBX Extensions — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /pbx/extensions.
 *
 * @module lib/presentation/schemas/pbx-extensions
 */

import { z } from "zod";

export const pbxExtensionsCreateSchema = z.object({
  extension: z.string().min(1),
  name: z.string().min(2),
  account_code: z.string().min(1),
  department_id: z.string().min(1),
  password: z.string().min(4).optional(),
  phone1: z.string().optional(),
  phone2: z.string().optional(),
  email: z.string().email().optional(),
  skype: z.string().optional(),
});

export const pbxExtensionsUpdateSchema = pbxExtensionsCreateSchema.partial();
