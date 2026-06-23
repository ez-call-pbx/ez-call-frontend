/**
 * System Users Factory
 *
 * Gera 10 usuários do sistema EzCall (admins do tenant com acesso a
 * projetos e departamentos). Projetos e departamentos vêm de
 * CANONICAL_* — checkbox no form de usuário bate com listagens reais.
 *
 * @module lib/presentation/factories/system-users
 */

import { makeRng, intBetween } from "./common";
import type { SystemUser } from "@/types/user";
import {
  CANONICAL_PROJECTS,
  CANONICAL_DEPARTMENTS,
  personByIndex,
} from "./_canonical";

function pickN<T>(rng: () => number, arr: readonly T[], n: number): T[] {
  const shuffled = [...arr].sort(() => rng() - 0.5);
  return shuffled.slice(0, Math.min(n, arr.length));
}

export function systemUsersFactory(opts?: { seed?: number }): SystemUser[] {
  const rng = makeRng(opts?.seed);
  const items: SystemUser[] = [];
  for (let i = 0; i < 10; i++) {
    // Offset 25 evita conflito com os 20 agentes de CC (que usam ramais 1001-1020).
    const person = personByIndex(25 + i);
    const isAdmin = i < 3;
    const role_alias = isAdmin ? "ADMIN" : "USER";
    const role_id = isAdmin ? 1 : 3;
    const username = person.name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, ".");
    items.push({
      id: String(i + 1),
      name: person.name,
      email: person.email,
      username,
      role_alias,
      role_id,
      active: rng() > 0.1,
      projects: pickN(rng, CANONICAL_PROJECTS, intBetween(rng, 1, 3)),
      departments: pickN(rng, CANONICAL_DEPARTMENTS, intBetween(rng, 1, 2)),
    });
  }
  return items;
}
