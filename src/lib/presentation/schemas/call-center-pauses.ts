/**
 * Call Center Pauses — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /callcenter/pauses.
 *
 * @module lib/presentation/schemas/call-center-pauses
 */

import { z } from "zod";

export const callCenterPausesCreateSchema = z.object({
  name: z.string().min(2),
  description: z.string().min(1),
  type: z.enum(["PRODUTIVO", "IMPRODUTIVO"]),
  limit: z.number().int().min(0),
  tolerance: z.number().int().min(0),
  active: z.boolean().optional(),
  projects: z.array(z.string()).optional(),
});

export const callCenterPausesUpdateSchema =
  callCenterPausesCreateSchema.partial();
