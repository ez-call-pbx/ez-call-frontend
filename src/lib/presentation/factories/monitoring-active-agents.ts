/**
 * Monitoring — Active Agents Factory
 *
 * Snapshot determinístico de agentes ativos. Shape esperado pelo
 * GET /panel/agents/active: dict { [extension]: AgentInfo }.
 *
 * @module lib/presentation/factories/monitoring-active-agents
 */

import { makeRng, pick } from "./common";
import { personByExtension } from "./_canonical";

type ActiveAgent = {
  name: string;
  extension: string;
  project_name?: string;
  project_id?: string;
  shift?: string;
};

const PROJECTS = [
  { id: "1", name: "Cobrança Master" },
  { id: "2", name: "Vendas Outbound" },
  { id: "3", name: "Atendimento Premium" },
  { id: "4", name: "Pesquisa NPS" },
  { id: "5", name: "Suporte L1" },
  { id: "6", name: "Suporte L2" },
] as const;

const SHIFTS = ["INTEGRAL", "MANHA", "TARDE"] as const;

export function monitoringActiveAgentsFactory(opts?: {
  seed?: number;
}): Record<string, ActiveAgent> {
  const rng = makeRng(opts?.seed ?? 42); // seed fixo para snapshot determinístico
  const result: Record<string, ActiveAgent> = {};
  // 15 agentes ativos (extensions 1001-1015). Nome vem do CANONICAL_PEOPLE
  // para garantir consistência cross-view (mesmo ramal = mesmo nome em todas
  // as telas: AgentProfileSheet, AgentTable, QueueCard, etc.).
  for (let i = 0; i < 15; i++) {
    const ext = String(1001 + i);
    const person = personByExtension(ext);
    const project = pick(rng, PROJECTS);
    result[ext] = {
      name: person?.name ?? `Ramal ${ext}`,
      extension: ext,
      project_name: project.name,
      project_id: project.id,
      shift: pick(rng, SHIFTS),
    };
  }
  return result;
}
