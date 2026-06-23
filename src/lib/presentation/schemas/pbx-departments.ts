/**
 * PBX Departments — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /pbx/departments.
 *
 * @module lib/presentation/schemas/pbx-departments
 */

import { z } from "zod";

export const pbxDepartmentsCreateSchema = z.object({
  name: z.string().min(2),
  active: z.boolean().optional(),
});

export const pbxDepartmentsUpdateSchema = pbxDepartmentsCreateSchema.partial();
