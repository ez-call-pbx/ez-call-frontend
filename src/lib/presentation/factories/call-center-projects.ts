/**
 * Call Center Projects Factory
 *
 * Gera 12 projetos a partir de CANONICAL_PROJECTS. O `agents_count` é
 * derivado da distribuição round-robin dos 20 agentes (factory cc-agents
 * faz `i % 12` → projeto, então alguns projetos têm 2 agentes, outros 1).
 *
 * @module lib/presentation/factories/call-center-projects
 */

import type { Project } from "@/types/call-center";
import { CANONICAL_PROJECTS } from "./_canonical";

const AGENTS_TOTAL = 20;

export function callCenterProjectsFactory(_opts?: {
  seed?: number;
}): Project[] {
  return CANONICAL_PROJECTS.map((p, idx) => {
    // Distribuição round-robin de 20 agentes entre 12 projetos.
    // Projetos 0-7 recebem 2 agentes, 8-11 recebem 1.
    const baseAgents = Math.floor(AGENTS_TOTAL / CANONICAL_PROJECTS.length);
    const extra = idx < AGENTS_TOTAL % CANONICAL_PROJECTS.length ? 1 : 0;
    return {
      id: p.id,
      name: p.name,
      active: true,
      agents_count: baseAgents + extra,
    };
  });
}
