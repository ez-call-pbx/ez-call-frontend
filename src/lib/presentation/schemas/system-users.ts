/**
 * System Users — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /users/ (EzCall).
 *
 * @module lib/presentation/schemas/system-users
 */

import { z } from "zod";

const ROLE = z.enum(["ADMIN", "USER"]);

export const systemUsersCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  username: z.string().min(2),
  role: ROLE,
  password: z.string().min(6),
  active: z.boolean(),
  projects: z.array(z.string()).optional(),
  departments: z.array(z.string()).optional(),
});

export const systemUsersUpdateSchema = systemUsersCreateSchema
  .partial()
  .extend({ active: z.boolean() });
