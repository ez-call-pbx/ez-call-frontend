import { z } from "zod";

export const agentCreateSchema = z.object({
  extension: z.string().min(1),
  name: z.string().min(1),
  account_code: z.string().min(1),
  project_id: z.string().min(1, "Projeto é obrigatório"),
  active: z.boolean().default(true),
  agent_login: z.string().min(11, "CPF inválido"),
  agent_password: z.string().min(4, "Mínimo 4 caracteres"),
  login_hour_active: z.enum(["0", "1"]),
  login_lock_active: z.enum(["0", "1"]),
  shift: z.enum(["INTEGRAL", "MANHA", "TARDE"]),
  entry_time: z.string().min(1),
  break1_time: z.string().min(1),
  lunch_time: z.string().min(1),
  break2_time: z.string().min(1),
  exit_time: z.string().min(1),
  phone1: z.string().optional().or(z.literal("")),
  phone2: z.string().optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  observation: z.string().optional(),
});

export const agentUpdateSchema = agentCreateSchema.extend({
  agent_password: z.string().min(4).optional().or(z.literal("")),
});

export type AgentCreateFormValues = z.infer<typeof agentCreateSchema>;
export type AgentUpdateFormValues = z.infer<typeof agentUpdateSchema>;
export type AgentFormValues = AgentCreateFormValues | AgentUpdateFormValues;
