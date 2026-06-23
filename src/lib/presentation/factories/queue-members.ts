/**
 * Queue Members Factory
 *
 * Gera membros sintéticos para cada uma das 10 filas (extensões 5001-5010).
 * Nomes vêm de CANONICAL_PEOPLE — mesmo ramal sempre tem mesmo nome em
 * todas as filas e em outras views.
 *
 * @module lib/presentation/factories/queue-members
 */

import { makeRng, intBetween } from "./common";
import type { QueueMember } from "@/types/queues";
import { personByExtension } from "./_canonical";

/** Extensão da fila → quantos membros e quais ramais de agentes */
export const QUEUE_MEMBER_MAP: Array<{ queueExt: string; agentExts: number[] }> = [
  { queueExt: "5001", agentExts: [1001, 1002, 1003, 1004, 1005] },
  { queueExt: "5002", agentExts: [1003, 1006, 1007, 1008, 1009, 1010] },
  { queueExt: "5003", agentExts: [1011, 1012, 1013, 1014] },
  { queueExt: "5004", agentExts: [1015, 1016, 1017] },
  { queueExt: "5005", agentExts: [1001, 1004, 1007, 1010, 1013, 1016] },
  { queueExt: "5006", agentExts: [1002, 1005, 1008, 1011, 1014] },
  { queueExt: "5007", agentExts: [1006, 1009, 1012, 1018] },
  { queueExt: "5008", agentExts: [1017, 1019, 1020] },
  { queueExt: "5009", agentExts: [1003, 1007, 1015, 1018] },
  { queueExt: "5010", agentExts: [1001, 1005, 1010, 1016, 1020] },
];

/**
 * Statuses Asterisk para membros de fila:
 * 1=idle, 2=inuse, 4=unavailable, 5=ringing, 6=onhold
 */
const MEMBER_STATUSES = [1, 1, 1, 2, 2, 4, 5] as const;

export interface QueueMemberWithMeta extends QueueMember {
  /** Extension da fila dona deste membro — usado para filtro no handler. */
  queue_extension: string;
}

export function queueMembersFactory(
  opts?: { seed?: number },
): QueueMemberWithMeta[] {
  const rng = makeRng(opts?.seed ?? 5100);
  const items: QueueMemberWithMeta[] = [];

  for (const { queueExt, agentExts } of QUEUE_MEMBER_MAP) {
    for (const agentExtNum of agentExts) {
      const extString = String(agentExtNum);
      const person = personByExtension(extString);
      const status = MEMBER_STATUSES[
        Math.floor(rng() * MEMBER_STATUSES.length)
      ] as number;
      const incall = status === 2;

      items.push({
        extension: extString,
        name: person?.name ?? `Ramal ${extString}`,
        status,
        incall,
        queue_extension: queueExt,
      });
    }
  }

  // Adiciona variação realista: ~8% unavailable pause
  for (const m of items) {
    if (rng() < 0.08) {
      m.status = 4;
      m.incall = false;
    }
  }

  // Garante 2-5 em chamada
  const inCallCount = intBetween(rng, 2, 5);
  let set = 0;
  for (const m of items) {
    if (set >= inCallCount) break;
    if (m.status === 1 && rng() > 0.5) {
      m.status = 2;
      m.incall = true;
      set++;
    }
  }

  return items;
}
