/**
 * Canonical Fixtures
 *
 * Fonte ÚNICA de verdade para entidades referenciadas por múltiplas factories.
 * Sem isso, factories geram dados aleatórios em isolamento — mesmo ramal "1001"
 * aparece com nomes diferentes em PBX/Ramais, CC/Operadores e Call Records.
 *
 * Convenção: tudo aqui é determinístico (sem RNG). Cada factory que precisa de
 * "uma pessoa para o ramal X" importa `peopleByExtension` e SEMPRE pega o
 * mesmo nome — consistência cross-view garantida.
 *
 * @module lib/presentation/factories/_canonical
 */

// ─── Departamentos ──────────────────────────────────────────────────────────

export type CanonicalDepartment = { id: string; name: string };

export const CANONICAL_DEPARTMENTS: readonly CanonicalDepartment[] = [
  { id: "1", name: "Comercial" },
  { id: "2", name: "TI" },
  { id: "3", name: "Financeiro" },
  { id: "4", name: "RH" },
  { id: "5", name: "Suporte" },
  { id: "6", name: "Marketing" },
  { id: "7", name: "Operações" },
  { id: "8", name: "Diretoria" },
] as const;

export function departmentById(id: string): CanonicalDepartment | undefined {
  return CANONICAL_DEPARTMENTS.find((d) => d.id === id);
}

// ─── Projetos (Call Center) ─────────────────────────────────────────────────

export type CanonicalProject = { id: string; name: string };

export const CANONICAL_PROJECTS: readonly CanonicalProject[] = [
  { id: "1", name: "Cobrança Master" },
  { id: "2", name: "Vendas Outbound" },
  { id: "3", name: "Atendimento Premium" },
  { id: "4", name: "Pesquisa NPS" },
  { id: "5", name: "Suporte L1" },
  { id: "6", name: "Suporte L2" },
  { id: "7", name: "Retenção" },
  { id: "8", name: "Upgrade" },
  { id: "9", name: "Pesquisa Mercado" },
  { id: "10", name: "Cross-sell" },
  { id: "11", name: "Reativação" },
  { id: "12", name: "SAC Especializado" },
] as const;

export function projectById(id: string): CanonicalProject | undefined {
  return CANONICAL_PROJECTS.find((p) => p.id === id);
}

// ─── Pessoas (ramal → nome canônico) ────────────────────────────────────────
//
// 40 pessoas, uma por ramal (1001-1040). Nomes BR realistas, fixos.
// Toda factory que precise de "nome do ramal X" consulta `personByExtension`.

export type CanonicalPerson = {
  extension: string;
  name: string;
  email: string;
  department_id: string;
};

const RAW_PEOPLE: ReadonlyArray<[string, string]> = [
  ["1001", "Ana Silva"],
  ["1002", "Bruno Souza"],
  ["1003", "Carla Santos"],
  ["1004", "Daniel Oliveira"],
  ["1005", "Eduarda Costa"],
  ["1006", "Felipe Pereira"],
  ["1007", "Gabriela Rodrigues"],
  ["1008", "Henrique Almeida"],
  ["1009", "Isabela Ferreira"],
  ["1010", "João Lima"],
  ["1011", "Karina Carvalho"],
  ["1012", "Lucas Gomes"],
  ["1013", "Mariana Martins"],
  ["1014", "Nelson Araújo"],
  ["1015", "Otávio Ribeiro"],
  ["1016", "Patrícia Barbosa"],
  ["1017", "Rafael Silva"],
  ["1018", "Sabrina Souza"],
  ["1019", "Tiago Santos"],
  ["1020", "Vanessa Oliveira"],
  ["1021", "Wagner Costa"],
  ["1022", "Yasmin Pereira"],
  ["1023", "Zélia Rodrigues"],
  ["1024", "Caio Almeida"],
  ["1025", "Letícia Ferreira"],
  ["1026", "Murilo Lima"],
  ["1027", "Ana Carvalho"],
  ["1028", "Bruno Gomes"],
  ["1029", "Carla Martins"],
  ["1030", "Daniel Araújo"],
  ["1031", "Eduarda Ribeiro"],
  ["1032", "Felipe Barbosa"],
  ["1033", "Gabriela Silva"],
  ["1034", "Henrique Souza"],
  ["1035", "Isabela Santos"],
  ["1036", "João Oliveira"],
  ["1037", "Karina Costa"],
  ["1038", "Lucas Pereira"],
  ["1039", "Mariana Rodrigues"],
  ["1040", "Nelson Almeida"],
];

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove diacritics
    .replace(/\s+/g, ".");
}

export const CANONICAL_PEOPLE: readonly CanonicalPerson[] = RAW_PEOPLE.map(
  ([extension, name], i) => ({
    extension,
    name,
    email: `${slugify(name)}@empresa.com.br`,
    // Distribui round-robin pelos 8 departamentos canônicos (5 ramais/dep).
    department_id: CANONICAL_DEPARTMENTS[i % CANONICAL_DEPARTMENTS.length].id,
  }),
);

const PEOPLE_BY_EXT = new Map<string, CanonicalPerson>(
  CANONICAL_PEOPLE.map((p) => [p.extension, p]),
);

export function personByExtension(
  extension: string,
): CanonicalPerson | undefined {
  return PEOPLE_BY_EXT.get(extension);
}

/**
 * Para uma factory que precisa de "qualquer pessoa", devolve a N-ésima da
 * lista canônica (determinístico). Útil em call-records que pega ramal
 * aleatório mas precisa do nome consistente.
 */
export function personByIndex(i: number): CanonicalPerson {
  return CANONICAL_PEOPLE[i % CANONICAL_PEOPLE.length];
}
