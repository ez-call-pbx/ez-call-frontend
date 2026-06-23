/**
 * Team — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /users.
 *
 * @module lib/presentation/schemas/team
 */

import { z } from "zod";

const ROLE = z.enum(["ADMIN", "MANAGER", "COORDINATOR", "USER"]);

export const teamCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6).optional(), // backend permite criar sem senha
  role: ROLE,
});

export const teamUpdateSchema = z.object({
  name: z.string().min(2).optional(),
  role: ROLE.optional(),
  password: z.string().min(6).optional(),
});
