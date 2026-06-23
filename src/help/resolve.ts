/**
 * Resolução de chave de ajuda a partir da rota atual. Lógica PURA (sem React).
 *
 * @module help/resolve
 */

/** Converte uma chave-padrão (com `[seg]` dinâmicos) em RegExp âncorada. */
export function compilePattern(pathPart: string): RegExp {
  const parts = pathPart.split("/").map((seg) => {
    if (/^\[.+\]$/.test(seg)) return "[^/]+";
    return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return new RegExp("^" + parts.join("/") + "/?$");
}

/** Conta segmentos literais (não-dinâmicos) — usado para desempate por especificidade. */
function countLiterals(pathPart: string): number {
  return pathPart.split("/").filter((s) => s && !/^\[.+\]$/.test(s)).length;
}

/**
 * Casa a rota atual (pathname + search) contra as chaves do registro.
 * Retorna a chave mais específica aplicável, ou null.
 *
 * Pontuação: aba cadastrada == aba atual → 2; chave sem aba (fallback) → 1;
 * aba cadastrada != aba atual → descartada. Empate → mais segmentos literais.
 */
export function matchRouteKey(
  pathname: string,
  search: string,
  keys: string[],
): string | null {
  const currentTab = new URLSearchParams(search).get("tab");
  const cands: { key: string; score: number; literals: number }[] = [];

  for (const key of keys) {
    if (!key.startsWith("/")) continue; // ignora chaves modal:*
    const [pathPart, queryPart] = key.split("?");
    const keyTab = queryPart
      ? new URLSearchParams(queryPart).get("tab")
      : null;
    if (!compilePattern(pathPart).test(pathname)) continue;

    let score: number;
    if (keyTab === null) score = 1;
    else if (keyTab === currentTab) score = 2;
    else continue;

    cands.push({ key, score, literals: countLiterals(pathPart) });
  }

  if (cands.length === 0) return null;
  cands.sort((a, b) =>
    b.score !== a.score ? b.score - a.score : b.literals - a.literals,
  );
  return cands[0].key;
}
