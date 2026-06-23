/**
 * Call Center Pauses Factory
 *
 * Gera 6 tipos de pausa sintéticos com limites de duração e tolerância
 * realistas para operação de call center.
 *
 * @module lib/presentation/factories/call-center-pauses
 */

import { makeRng } from "./common";
import type { Pause } from "@/types/call-center";

const PAUSE_DEFS: {
  name: string;
  type: Pause["type"];
  limit: number;
  tolerance: number;
  description: string;
}[] = [
  {
    name: "Almoço",
    type: "PRODUTIVO",
    limit: 60,
    tolerance: 5,
    description: "Intervalo de almoço",
  },
  {
    name: "Banheiro",
    type: "PRODUTIVO",
    limit: 10,
    tolerance: 2,
    description: "Necessidades fisiológicas",
  },
  {
    name: "Reunião",
    type: "PRODUTIVO",
    limit: 30,
    tolerance: 5,
    description: "Participação em reunião",
  },
  {
    name: "Capacitação",
    type: "PRODUTIVO",
    limit: 120,
    tolerance: 10,
    description: "Treinamento e capacitação",
  },
  {
    name: "Particular",
    type: "IMPRODUTIVO",
    limit: 15,
    tolerance: 0,
    description: "Motivo pessoal",
  },
  {
    name: "Técnico",
    type: "IMPRODUTIVO",
    limit: 20,
    tolerance: 5,
    description: "Problema técnico no sistema",
  },
];

export function callCenterPausesFactory(opts?: { seed?: number }): Pause[] {
  const rng = makeRng(opts?.seed);
  const items: Pause[] = [];

  for (let i = 0; i < PAUSE_DEFS.length; i++) {
    const def = PAUSE_DEFS[i];
    items.push({
      id: String(i + 1),
      name: def.name,
      description: def.description,
      type: def.type,
      limit: def.limit,
      tolerance: def.tolerance,
      active: rng() > 0.05,
    });
  }

  return items;
}
