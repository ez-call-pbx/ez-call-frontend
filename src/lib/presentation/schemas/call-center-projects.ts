/**
 * Call Center Projects — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /callcenter/projects.
 *
 * @module lib/presentation/schemas/call-center-projects
 */

import { z } from "zod";

export const callCenterProjectsCreateSchema = z.object({
  name: z.string().min(2),
  active: z.boolean().optional(),
  pauses: z.array(z.string()).optional(),
});

export const callCenterProjectsUpdateSchema =
  callCenterProjectsCreateSchema.partial();
