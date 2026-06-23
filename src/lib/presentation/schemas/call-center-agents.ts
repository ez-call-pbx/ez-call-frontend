/**
 * Call Center Agents — Zod validation schemas
 *
 * Espelha as regras mínimas que o backend Slim aplica em /callcenter/agents.
 *
 * @module lib/presentation/schemas/call-center-agents
 */

import { z } from "zod";

export const callCenterAgentsCreateSchema = z.object({
  extension: z.string().min(1),
  name: z.string().min(2),
  account_code: z.string().min(1),
  agent_login: z.string().min(1),
  agent_password: z.string().min(4).optional(),
  project_id: z.string().min(1),
  shift: z.enum(["INTEGRAL", "MANHA", "TARDE"]),
  entry_time: z.string().min(1),
  break1_time: z.string().min(1),
  lunch_time: z.string().min(1),
  break2_time: z.string().min(1),
  exit_time: z.string().min(1),
  login_hour_active: z.string().min(1),
  login_lock_active: z.string().min(1),
  phone1: z.string().optional(),
  phone2: z.string().optional(),
  email: z.string().email().optional(),
  observation: z.string().optional(),
  active: z.boolean().optional(),
});

export const callCenterAgentsUpdateSchema =
  callCenterAgentsCreateSchema.partial();
