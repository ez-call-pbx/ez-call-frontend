/**
 * Queues Factory
 *
 * Gera 10 filas sintéticas com extensões 5001-5010, estratégias de
 * roteamento e contadores de membros realistas.
 *
 * @module lib/presentation/factories/queues
 */

import { makeRng, pick } from "./common";
import type { Queue } from "@/types/queues";

const QUEUE_NAMES = [
  "Cobrança Master",
  "Vendas Outbound",
  "Atendimento Premium",
  "Pesquisa NPS",
  "Suporte L1",
  "Suporte L2",
  "Retenção",
  "Upgrade",
  "Reativação",
  "SAC Especializado",
] as const;

const STRATEGIES = [
  "ringall",
  "leastrecent",
  "fewestcalls",
  "random",
  "rrmemory",
] as const;

/** Contagens de membros por fila (index = fila 0..9) */
const MEMBERS_COUNTS = [5, 6, 4, 3, 6, 5, 4, 3, 4, 5];

export function queuesFactory(opts?: { seed?: number }): Queue[] {
  const rng = makeRng(opts?.seed ?? 5001);
  const items: Queue[] = [];

  for (let i = 0; i < 10; i++) {
    const extension = String(5001 + i);
    const queue: Queue = {
      extension,
      descr: QUEUE_NAMES[i],
      strategy: pick(rng, STRATEGIES),
      timeout: pick(rng, [15, 20, 25, 30, 45, 60]),
      active: rng() > 0.1,
      members_count: MEMBERS_COUNTS[i],
    };
    items.push(queue);
  }

  return items;
}
