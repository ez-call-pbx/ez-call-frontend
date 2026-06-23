/**
 * PBX Extensions Factory
 *
 * Gera 40 ramais (1001-1040) a partir de CANONICAL_PEOPLE. Cada ramal tem
 * `department_id` E `department_name` preenchidos — a coluna "Departamento"
 * da listagem precisa de `department_name`. Email e phone também vêm do
 * canônico para consistência cross-view.
 *
 * @module lib/presentation/factories/pbx-extensions
 */

import { makeRng, makePhoneBR, pick } from "./common";
import type { Extension } from "@/types/pbx";
import {
  CANONICAL_PEOPLE,
  departmentById,
} from "./_canonical";

const ACCOUNT_CODE_PREFIXES = ["ACC", "EXT", "RML", "PBX"] as const;

export function pbxExtensionsFactory(opts?: { seed?: number }): Extension[] {
  const rng = makeRng(opts?.seed);
  const items: Extension[] = [];

  for (const person of CANONICAL_PEOPLE) {
    const dept = departmentById(person.department_id);
    const item: Extension = {
      extension: person.extension,
      name: person.name,
      account_code: `${pick(rng, ACCOUNT_CODE_PREFIXES)}-${person.extension}`,
      department_id: person.department_id,
      department_name: dept?.name,
      email: person.email,
    };
    // Telefones secundários ocasionais (mantém variação visual).
    if (rng() > 0.5) item.phone1 = makePhoneBR(rng);
    if (rng() > 0.75) item.phone2 = makePhoneBR(rng);
    items.push(item);
  }
  return items;
}
