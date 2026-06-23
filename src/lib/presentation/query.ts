/**
 * Presentation Mode — Query engine
 *
 * Função pura que aplica filtros, ordenação e paginação sobre um array
 * de items, espelhando o comportamento do backend Slim + adapter do
 * useGenericData. Resposta já no shape do front (não Laravel bruto).
 *
 * @module lib/presentation/query
 */

export type FilterOperator = "eq" | "in" | "range" | "null";

export type QueryParams = {
  page?: number;
  limit?: number;
  // Snake_case é a convenção do contrato HTTP do ez-call-api (Slim PHP).
  // `sort_by` + `sort_order` são o que `useGenericData::buildQueryString`
  // produz. As variantes camelCase (`sortBy`/`sortOrder`) e `sort_dir`
  // ficam aceitas só por compatibilidade durante transição.
  sort_by?: string;
  sort_order?: "asc" | "desc" | "ASC" | "DESC";
  sort_dir?: "asc" | "desc" | "ASC" | "DESC";
  sortBy?: string;
  sortOrder?: "asc" | "desc" | "ASC" | "DESC";
  search?: string;
  filters?: Record<string, unknown>;
};

export type PagedResult<T> = {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
};

export type QuerySpec<T> = {
  searchable: (keyof T | string)[];
  filterable: Record<string, FilterOperator>;
  defaultSort?: { by: keyof T | string; dir: "asc" | "desc" };
};

function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function matchEq(item: unknown, key: string, expected: unknown): boolean {
  const actual = getPath(item, key);
  return String(actual) === String(expected);
}

function matchIn(item: unknown, key: string, expectedArr: unknown[]): boolean {
  const actual = getPath(item, key);
  return expectedArr.map(String).includes(String(actual));
}

function matchRange(
  item: unknown,
  key: string,
  range: { gte?: unknown; lte?: unknown },
): boolean {
  const actual = getPath(item, key);
  if (actual == null) return false;
  // Comparações relacionais em valores `unknown` exigem narrowing — usamos
  // os operadores em uma forma que TypeScript aceita com cast explícito.
  const a = actual as number | string;
  if (range.gte != null && a < (range.gte as number | string)) return false;
  if (range.lte != null && a > (range.lte as number | string)) return false;
  return true;
}

function matchNull(item: unknown, key: string): boolean {
  return getPath(item, key) == null;
}

function compareValues(a: unknown, b: unknown, dir: "asc" | "desc"): number {
  const sign = dir === "asc" ? 1 : -1;
  if (a == null && b == null) return 0;
  if (a == null) return -1 * sign;
  if (b == null) return 1 * sign;
  if (typeof a === "number" && typeof b === "number") {
    return (a - b) * sign;
  }
  return String(a).localeCompare(String(b), "pt-BR") * sign;
}

export function applyQuery<T>(
  items: T[],
  params: QueryParams,
  spec: QuerySpec<T>,
): PagedResult<T> {
  let result = [...items];

  // Filters (whitelist-only)
  if (params.filters) {
    for (const [key, value] of Object.entries(params.filters)) {
      const op = spec.filterable[key];
      if (!op) continue; // silenciosamente ignorado (paridade com Slim)
      if (op === "in" && Array.isArray(value)) {
        result = result.filter((item) => matchIn(item, key, value));
      } else if (
        op === "range" &&
        typeof value === "object" &&
        value !== null
      ) {
        result = result.filter((item) =>
          matchRange(item, key, value as { gte?: unknown; lte?: unknown }),
        );
      } else if (op === "null") {
        if (value === "null" || value === null) {
          result = result.filter((item) => matchNull(item, key));
        }
      } else if (op === "eq") {
        result = result.filter((item) => matchEq(item, key, value));
      }
    }
  }

  // Global search (LIKE case-insensitive nos campos searchable)
  if (params.search && params.search.trim() !== "") {
    const needle = params.search.toLowerCase();
    result = result.filter((item) =>
      spec.searchable.some((field) => {
        const v = getPath(item, String(field));
        return v != null && String(v).toLowerCase().includes(needle);
      }),
    );
  }

  // Sort — preferência por snake_case (contrato canônico); aceita camelCase
  // e `sort_dir` (legado) só para retrocompatibilidade.
  const sortBy =
    params.sort_by ??
    params.sortBy ??
    (spec.defaultSort?.by as string | undefined);
  const rawSortDir =
    params.sort_order ??
    params.sort_dir ??
    params.sortOrder ??
    spec.defaultSort?.dir ??
    "asc";
  const sortDir = (
    String(rawSortDir).toLowerCase() === "desc" ? "desc" : "asc"
  ) as "asc" | "desc";
  if (sortBy) {
    const key = String(sortBy);
    result.sort((a, b) =>
      compareValues(getPath(a, key), getPath(b, key), sortDir),
    );
  }

  // Pagination
  const total = result.length;
  const limit = params.limit ?? 20;
  const page = params.page ?? 1;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const slice = result.slice(start, start + limit);

  return {
    data: slice,
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}
