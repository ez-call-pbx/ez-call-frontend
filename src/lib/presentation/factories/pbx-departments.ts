/**
 * PBX Departments Factory
 *
 * Gera 8 departamentos PBX a partir de CANONICAL_DEPARTMENTS. O campo
 * `extensions_count` é calculado dinamicamente a partir da factory de
 * extensions para evitar números que não batem com a listagem real.
 *
 * @module lib/presentation/factories/pbx-departments
 */

import type { Department } from "@/types/pbx";
import { CANONICAL_DEPARTMENTS, CANONICAL_PEOPLE } from "./_canonical";

export function pbxDepartmentsFactory(_opts?: { seed?: number }): Department[] {
  // Conta quantas pessoas (=ramais) cada dep tem na lista canônica.
  const countByDept = new Map<string, number>();
  for (const p of CANONICAL_PEOPLE) {
    countByDept.set(
      p.department_id,
      (countByDept.get(p.department_id) ?? 0) + 1,
    );
  }
  return CANONICAL_DEPARTMENTS.map((d) => ({
    id: d.id,
    name: d.name,
    active: true,
    extensions_count: countByDept.get(d.id) ?? 0,
  }));
}
