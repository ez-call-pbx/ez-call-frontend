/**
 * Phone List — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /phone-list.
 *
 * @module lib/presentation/schemas/phone-list
 */

import { z } from "zod";

export const phoneListCreateSchema = z.object({
  name: z.string().min(2),
  extension: z.string().min(1).optional(),
  phone: z.string().min(8).optional(),
  email: z.string().email().optional(),
  description: z.string().optional(),
});

export const phoneListUpdateSchema = phoneListCreateSchema.partial();
