/**
 * Call Center Agents Factory
 *
 * Gera 20 operadores a partir de CANONICAL_PEOPLE (ramais 1001-1020).
 * Nome e email vêm do canônico — garante que o ramal 1001 sempre se chama
 * "Ana Silva" em PBX/Ramais, CC/Operadores e Call Records.
 *
 * @module lib/presentation/factories/call-center-agents
 */

import { makeRng, makePhoneBR, pick } from "./common";
import type { Agent } from "@/types/call-center";
import {
  CANONICAL_PEOPLE,
  CANONICAL_PROJECTS,
} from "./_canonical";

const SHIFTS: Agent["shift"][] = ["INTEGRAL", "MANHA", "TARDE"];

const SHIFT_TIMES: Record<
  Agent["shift"],
  {
    entry_time: string;
    break1_time: string;
    lunch_time: string;
    break2_time: string;
    exit_time: string;
  }
> = {
  INTEGRAL: {
    entry_time: "08:00",
    break1_time: "10:00",
    lunch_time: "12:00",
    break2_time: "15:00",
    exit_time: "17:00",
  },
  MANHA: {
    entry_time: "08:00",
    break1_time: "09:30",
    lunch_time: "11:00",
    break2_time: "00:00",
    exit_time: "13:00",
  },
  TARDE: {
    entry_time: "13:00",
    break1_time: "00:00",
    lunch_time: "15:00",
    break2_time: "16:30",
    exit_time: "18:00",
  },
};

const AGENT_COUNT = 20;

export function callCenterAgentsFactory(opts?: { seed?: number }): Agent[] {
  const rng = makeRng(opts?.seed);
  const items: Agent[] = [];

  // Primeiros 20 ramais (1001-1020) são operadores de CC.
  for (let i = 0; i < AGENT_COUNT; i++) {
    const person = CANONICAL_PEOPLE[i];
    const projectIdx = i % CANONICAL_PROJECTS.length;
    const project = CANONICAL_PROJECTS[projectIdx];
    const shift = pick(rng, SHIFTS);
    const times = SHIFT_TIMES[shift];
    const loginNum = 100001 + i;

    const agent: Agent = {
      id: String(i + 1),
      extension: person.extension,
      name: person.name,
      account_code: `CC-${person.extension}`,
      agent_login: String(loginNum),
      project_id: project.id,
      project_name: project.name,
      shift,
      entry_time: times.entry_time,
      break1_time: times.break1_time,
      lunch_time: times.lunch_time,
      break2_time: times.break2_time,
      exit_time: times.exit_time,
      login_hour_active: times.entry_time,
      login_lock_active: times.exit_time,
      active: rng() > 0.1,
      email: person.email,
    };

    if (rng() > 0.5) agent.phone1 = makePhoneBR(rng);

    items.push(agent);
  }

  return items;
}
