/**
 * Phone List Factory
 *
 * Gera 200 contatos. Cada contato TEM um telefone formatado (resolve #7
 * do relatório de inconsistências — antes ~30% mostravam só extension na
 * coluna Telefone). Departamentos vêm de CANONICAL_DEPARTMENTS.
 *
 * ~30% dos contatos também têm um `extension` adicional (ramal interno) —
 * útil para representar funcionários da empresa que aparecem na agenda.
 *
 * @module lib/presentation/factories/phone-list
 */

import { makeRng, makePhoneBR, intBetween, pick } from "./common";
import type { PhoneContact } from "@/types/phone-list";
import { CANONICAL_DEPARTMENTS, personByIndex } from "./_canonical";

export function phoneListFactory(opts?: { seed?: number }): PhoneContact[] {
  const rng = makeRng(opts?.seed);
  const items: PhoneContact[] = [];

  for (let i = 1; i <= 200; i++) {
    // Mistura nomes canônicos (primeiros 40) e variações para os outros 160.
    const person = personByIndex(i);
    const dept = pick(rng, CANONICAL_DEPARTMENTS);
    const item: PhoneContact = {
      id: String(i),
      name: person.name,
      department: dept.name,
      email: rng() > 0.3 ? person.email : undefined,
      // SEMPRE tem telefone formatado — resolve coluna "Telefone" vazia/com ramal.
      phone: makePhoneBR(rng),
      active: rng() > 0.1,
    };
    if (rng() > 0.7) {
      item.phone2 = makePhoneBR(rng);
    }
    // ~30% adicionam ramal interno (funcionário da empresa).
    if (rng() < 0.3) {
      item.extension = String(intBetween(rng, 1001, 1040));
    }
    items.push(item);
  }
  return items;
}
