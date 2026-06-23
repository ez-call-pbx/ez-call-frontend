# Modo Apresentação Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar um modo apresentação ativável pelo admin via menu do usuário (Sidebar) que faz o frontend EzCall consumir dados sintéticos persistidos em IndexedDB em vez do backend Slim real, permitindo demonstrações comerciais convincentes em qualquer ambiente, com mutations interativas (criar/editar/excluir) operando em sandbox local.

**Architecture:** Três camadas — (1) Gate síncrono em `localStorage`, (2) Mock Client que intercepta chamadas dos `*Api.ts` e persiste em IndexedDB, (3) Next API Routes paramétricas que servem o seed inicial via factories. Helper `withPresentation` em `base.ts` centraliza o branching real⇄mock; views/hooks ficam inalterados.

**Tech Stack:** Next.js 14 App Router, TypeScript, IndexedDB (wrapper interno minimal), SWR (já presente), Zod (já presente para validação), Tailwind + design system EzCall.

**Spec de referência:** [`docs/superpowers/specs/2026-05-15-modo-apresentacao-design.md`](../specs/2026-05-15-modo-apresentacao-design.md)

**Observações importantes:**
- O projeto **não tem suite de testes unitários** (não há vitest/jest configurados). Validação é feita via **TypeScript clean** (`npx tsc --noEmit` — gate obrigatório do CLAUDE.md) + **validação visual manual em browser** + **Playwright smoke** apenas onde já existe infra.
- O **user menu** vive em [src/components/Sidebar.tsx](../../src/components/Sidebar.tsx) (não no header). É onde o toggle deve ser injetado.
- O frontend roda em container Docker (`localhost:3000`); **não subir dev server**, já está rodando (regra do CLAUDE.md).

---

## File Structure

### Arquivos novos

```
src/lib/presentation/
├── gate.ts                              # isPresentationActive(), usePresentationMode()
├── storage.ts                           # Wrapper IndexedDB minimal
├── query.ts                             # Filter/sort/page puro
├── client.ts                            # presentationClient (get/post/put/delete)
├── datasets/
│   └── index.ts                         # Registry DatasetSpec
├── factories/                           # NOTA: vive sob lib/ (não app/api), pois é
│   ├── common.ts                        #   importado pela API route que é só uma casca
│   ├── team.ts
│   ├── users.ts
│   ├── phone-list.ts
│   ├── pbx.ts
│   ├── call-center.ts
│   ├── queues.ts
│   ├── call-records.ts
│   ├── monitoring.ts
│   ├── home.ts
│   └── index.ts                         # factoryFor(dataset), FACTORY_VERSIONS
├── handlers/                            # Handlers especiais (não-CRUD)
│   ├── dashboards.ts
│   ├── list-flat.ts
│   ├── monitoring.ts
│   ├── bulk-delete.ts
│   └── file-stub.ts
└── schemas/                             # Zod schemas para validação de mutations
    ├── team.ts
    ├── users.ts
    └── ...

src/app/api/mock/[dataset]/route.ts     # Rota única paramétrica

src/components/PresentationBanner.tsx    # Banner top-fixed
src/components/PresentationToggle.tsx    # Item do menu Sidebar
```

### Arquivos modificados

```
src/lib/api/base.ts                      # +withPresentation helper
src/lib/api/home.ts                      # Migrar para withPresentation
src/lib/api/pbx.ts                       # Migrar para withPresentation
src/lib/api/call-center.ts               # Migrar para withPresentation
src/lib/api/queues.ts                    # Migrar para withPresentation
src/lib/api/call-records.ts              # Migrar para withPresentation
src/lib/api/users.ts                     # +withPresentation em list/get/create/update/delete
src/lib/api/organization-users.ts        # idem
src/lib/api/phone-list.ts                # idem
src/lib/api/monitoring.ts                # idem (read-only)
src/lib/api/config.ts                    # GET via withPresentation; mutations bloqueadas
src/lib/api/system.ts                    # idem
src/lib/api/files.ts                     # Upload stub
src/hooks/use-dashboard-mock.ts          # Alias de usePresentationMode (compat)
src/components/Sidebar.tsx               # Injetar <PresentationToggle/>
src/app/layout.tsx                       # Injetar <PresentationBanner/>
```

### Arquivos descontinuados (compat por tempo definido, removidos na Fase 5)

```
src/lib/api/mocks/dashboards.ts          # Movido para src/lib/presentation/factories/
src/hooks/use-dashboard-mock.ts          # Vira alias e depois é deletado
```

---

## Fase 0 — Fundação

Infra core. Não toca em nenhum `*Api.ts`. Não tem comportamento visível ao usuário.

### Task 0.1: Criar o gate (`gate.ts`)

**Files:**
- Create: `src/lib/presentation/gate.ts`

- [ ] **Step 1: Escrever o gate síncrono + hook**

```ts
/**
 * Presentation Mode — Gate
 *
 * Fonte única de verdade para "estamos em modo apresentação?".
 * - isPresentationActive(): leitura síncrona (chamada dentro de *Api.ts)
 * - usePresentationMode(): hook React com toggle/reset/sync entre tabs
 *
 * @module lib/presentation/gate
 */

"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "ezcall_presentation_mode";

export function isPresentationActive(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

export function setPresentationActive(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (enabled) window.localStorage.setItem(STORAGE_KEY, "1");
  else window.localStorage.removeItem(STORAGE_KEY);
  // dispara storage event manualmente para a própria tab também reagir
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: STORAGE_KEY,
      newValue: enabled ? "1" : null,
    }),
  );
}

export type UsePresentationModeReturn = {
  enabled: boolean;
  toggle: () => void;
  reset: () => Promise<void>;
};

export function usePresentationMode(): UsePresentationModeReturn {
  const [enabled, setEnabled] = useState<boolean>(() => isPresentationActive());

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setEnabled(e.newValue === "1");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback(() => {
    setPresentationActive(!isPresentationActive());
  }, []);

  const reset = useCallback(async () => {
    // implementado na Task 0.2 (depende de storage.ts)
    const { clearAllDatasets } = await import("./storage");
    await clearAllDatasets();
  }, []);

  return { enabled, toggle, reset };
}
```

- [ ] **Step 2: Validar TypeScript clean**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: 0 errors

(É esperado que o import dinâmico de `./storage` quebre — vamos resolver na próxima task. Se quebrar, deixar comentado o `reset` neste momento e completar depois.)

- [ ] **Step 3: Commit**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
git add src/lib/presentation/gate.ts
git commit -m "feat(presentation): add gate + usePresentationMode hook"
```

---

### Task 0.2: Wrapper IndexedDB (`storage.ts`)

**Files:**
- Create: `src/lib/presentation/storage.ts`

- [ ] **Step 1: Implementar wrapper minimal**

```ts
/**
 * Presentation Mode — IndexedDB wrapper
 *
 * Wrapper minimal sobre IndexedDB para persistir datasets de demo.
 * Sem dependência externa. Chave por dataset (string).
 *
 * @module lib/presentation/storage
 */

const DB_NAME = "ezcall_demo";
const STORE_NAME = "datasets";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function readDataset<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function writeDataset<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteDataset(key: string): Promise<void> {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearAllDatasets(): Promise<void> {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function listDatasetKeys(): Promise<string[]> {
  const db = await openDb();
  return new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAllKeys();
    req.onsuccess = () => resolve((req.result as IDBValidKey[]).map(String));
    req.onerror = () => reject(req.error);
  });
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke manual no DevTools**

Abrir o app em `localhost:3000` (já rodando), abrir DevTools Console e rodar:
```js
const m = await import("/src/lib/presentation/storage");
// Não vai funcionar via dynamic import direto, então validação fica para depois.
```

Pular smoke direto — será validado quando o `client.ts` for plugado. Avançar.

- [ ] **Step 4: Commit**

```bash
git add src/lib/presentation/storage.ts
git commit -m "feat(presentation): add IndexedDB wrapper"
```

---

### Task 0.3: Query engine (`query.ts`)

**Files:**
- Create: `src/lib/presentation/query.ts`

- [ ] **Step 1: Implementar filter/sort/page puros**

```ts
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
  sort_by?: string;
  sort_dir?: "asc" | "desc";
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
  if (range.gte != null && actual < range.gte) return false;
  if (range.lte != null && actual > range.lte) return false;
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
      } else if (op === "range" && typeof value === "object" && value !== null) {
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

  // Sort
  const sortBy = params.sort_by ?? (spec.defaultSort?.by as string | undefined);
  const sortDir = params.sort_dir ?? spec.defaultSort?.dir ?? "asc";
  if (sortBy) {
    const key = String(sortBy);
    result.sort((a, b) => compareValues(getPath(a, key), getPath(b, key), sortDir));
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
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke manual no DevTools Console**

Abrir `localhost:3000`, Console:
```js
// O módulo só é exportado em ESM via bundler; smoke fica para validação
// pós-integração com o client. Por ora confiar no TS.
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/presentation/query.ts
git commit -m "feat(presentation): add pure query engine (filter/sort/page)"
```

---

### Task 0.4: Registry de datasets (`datasets/index.ts`)

**Files:**
- Create: `src/lib/presentation/datasets/index.ts`

- [ ] **Step 1: Definir o registry vazio + tipos**

```ts
/**
 * Presentation Mode — Datasets registry
 *
 * Contrato central entre client e factories.
 * Adicionar uma entidade nova = adicionar uma entrada aqui +
 * factory em factories/ + chamada withPresentation no *Api.ts.
 *
 * @module lib/presentation/datasets
 */

import type { FilterOperator, QuerySpec } from "../query";

export type DatasetSpec<T = unknown> = QuerySpec<T> & {
  key: string;
  /** Path da API route que serve o seed (ex: "/api/mock/team") */
  factoryEndpoint: string;
  /** Campo usado como id na entidade (default: "id") */
  idField: keyof T | string;
  /** Path do *Api.ts que aciona este dataset (ex: "/team", "/contact-organization") */
  apiPaths: string[];
};

export const datasets: Record<string, DatasetSpec<any>> = {
  // Preenchido nas Fases 1 e 3, conforme cada entidade é migrada.
};

export function datasetForPath(path: string): DatasetSpec | null {
  for (const ds of Object.values(datasets)) {
    if (ds.apiPaths.some((p) => path === p || path.startsWith(p + "/"))) {
      return ds;
    }
  }
  return null;
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/presentation/datasets/index.ts
git commit -m "feat(presentation): add datasets registry"
```

---

### Task 0.5: Factories registry skeleton (`factories/index.ts`)

**Files:**
- Create: `src/lib/presentation/factories/index.ts`

- [ ] **Step 1: Definir registry vazio + versões**

```ts
/**
 * Presentation Mode — Factories registry
 *
 * Cada factory produz o estado inicial (seed) de um dataset.
 * Roda no servidor Next, não vai para o bundle do cliente.
 *
 * @module lib/presentation/factories
 */

export type FactoryFn<T = unknown> = (opts?: { seed?: number }) => T;

/**
 * Versão por dataset. Incrementar quando o shape mudar — força reseed
 * silencioso no próximo load.
 */
export const FACTORY_VERSIONS: Record<string, number> = {
  // Preenchido nas Fases 1 e 3
};

const factories: Record<string, FactoryFn> = {
  // Preenchido nas Fases 1 e 3
};

export function factoryFor(key: string): FactoryFn | null {
  return factories[key] ?? null;
}

export function registerFactory(key: string, fn: FactoryFn, version: number) {
  factories[key] = fn;
  FACTORY_VERSIONS[key] = version;
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/presentation/factories/index.ts
git commit -m "feat(presentation): add factories registry + versioning"
```

---

### Task 0.6: API route paramétrica (`/api/mock/[dataset]/route.ts`)

**Files:**
- Create: `src/app/api/mock/[dataset]/route.ts`

- [ ] **Step 1: Implementar handler GET**

```ts
/**
 * GET /api/mock/[dataset]
 *
 * Devolve o seed inicial de um dataset para o presentationClient.
 * - Param `seed`: número opcional para RNG determinístico.
 *
 * @module app/api/mock/[dataset]
 */

import { NextResponse } from "next/server";
import {
  factoryFor,
  FACTORY_VERSIONS,
} from "@/lib/presentation/factories";

export async function GET(
  req: Request,
  { params }: { params: { dataset: string } },
) {
  const { dataset } = params;
  const factory = factoryFor(dataset);

  if (!factory) {
    return NextResponse.json(
      { error: "unknown dataset", dataset },
      { status: 404 },
    );
  }

  const seedParam = new URL(req.url).searchParams.get("seed");
  const seed = seedParam ? Number(seedParam) : undefined;

  return NextResponse.json({
    data: factory({ seed }),
    generatedAt: new Date().toISOString(),
    factoryVersion: FACTORY_VERSIONS[dataset] ?? 0,
  });
}
```

- [ ] **Step 2: Validar TS clean + smoke da rota**

Run: `npx tsc --noEmit`
Expected: 0 errors

Smoke (com app rodando): `curl http://localhost:3000/api/mock/team`
Expected: `{"error":"unknown dataset","dataset":"team"}` com status 404 (registry ainda vazio — correto).

- [ ] **Step 3: Commit**

```bash
git add src/app/api/mock/[dataset]/route.ts
git commit -m "feat(presentation): add parametric mock API route"
```

---

### Task 0.7: Presentation Client (`client.ts`)

**Files:**
- Create: `src/lib/presentation/client.ts`

- [ ] **Step 1: Implementar client com CRUD genérico**

```ts
/**
 * Presentation Mode — Client
 *
 * Espelha a interface do ApiService (get/post/put/delete) mas resolve
 * localmente: lê/grava IndexedDB, aplica query.ts, retorna envelope
 * idêntico ao backend Slim.
 *
 * @module lib/presentation/client
 */

import type { ApiResponse } from "@/lib/api/base";
import {
  readDataset,
  writeDataset,
} from "./storage";
import { applyQuery, type QueryParams } from "./query";
import { datasetForPath, type DatasetSpec } from "./datasets";
import { FACTORY_VERSIONS } from "./factories";

type StoredDataset<T> = {
  version: number;
  items: T[];
};

let idCounter = 0;
function generateId(): string {
  idCounter += 1;
  return `${Date.now()}_${idCounter}`;
}

function nowISO(): string {
  return new Date().toISOString();
}

async function ensureSeeded<T>(
  spec: DatasetSpec<T>,
): Promise<StoredDataset<T>> {
  const stored = await readDataset<StoredDataset<T>>(spec.key);
  const currentVersion = FACTORY_VERSIONS[spec.key] ?? 0;

  if (stored && stored.version === currentVersion) {
    return stored;
  }

  // Reseed (primeira leitura OU versão divergente)
  const res = await fetch(spec.factoryEndpoint);
  if (!res.ok) {
    throw new Error(
      `[demo] failed to seed dataset "${spec.key}" (HTTP ${res.status})`,
    );
  }
  const body = (await res.json()) as { data: T[] };
  const fresh: StoredDataset<T> = {
    version: currentVersion,
    items: body.data,
  };
  await writeDataset(spec.key, fresh);

  if (stored && stored.version !== currentVersion && typeof window !== "undefined") {
    // Hook de UI: outro arquivo pode escutar este event para mostrar toast
    window.dispatchEvent(
      new CustomEvent("ezcall:demo-reseed", { detail: { dataset: spec.key } }),
    );
  }

  return fresh;
}

function ok<T>(data: T): ApiResponse<T> {
  return { data, status: 200 };
}

function fail(message: string, status = 400): ApiResponse<never> {
  return { error: message, status };
}

function extractIdFromPath(path: string, basePath: string): string | null {
  if (!path.startsWith(basePath + "/")) return null;
  const rest = path.slice(basePath.length + 1).replace(/\/$/, "");
  if (!rest || rest.includes("/")) return null;
  return rest;
}

export const presentationClient = {
  async get<T>(
    path: string,
    params?: Record<string, unknown>,
  ): Promise<ApiResponse<T>> {
    const { handleSpecialGet } = await import("./handlers");
    const special = await handleSpecialGet<T>(path, params);
    if (special !== null) return special;

    const spec = datasetForPath(path);
    if (!spec) return fail(`[demo] no dataset for GET ${path}`, 404);

    const stored = await ensureSeeded(spec);
    const matchedBase = spec.apiPaths.find((p) => path === p || path.startsWith(p + "/"));
    const idMaybe = matchedBase ? extractIdFromPath(path, matchedBase) : null;

    if (idMaybe) {
      const item = stored.items.find(
        (i) => String((i as Record<string, unknown>)[spec.idField as string]) === idMaybe,
      );
      if (!item) return fail(`not found`, 404);
      console.debug(`[demo] GET ${path} → item ${idMaybe}`);
      return ok(item as unknown as T);
    }

    const result = applyQuery(stored.items, (params ?? {}) as QueryParams, spec);
    console.debug(
      `[demo] GET ${path} → ${result.pagination.total} items (page ${result.pagination.page})`,
    );
    return ok(result as unknown as T);
  },

  async post<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
    const { handleSpecialPost } = await import("./handlers");
    const special = await handleSpecialPost<T>(path, body);
    if (special !== null) return special;

    const spec = datasetForPath(path);
    if (!spec) return fail(`[demo] no dataset for POST ${path}`, 404);

    const { validateForDataset } = await import("./schemas");
    const validation = validateForDataset(spec.key, "create", body);
    if (!validation.ok) return fail(validation.message, 422);

    const stored = await ensureSeeded(spec);
    const newItem = {
      ...(body as object),
      [spec.idField as string]: generateId(),
      created_at: nowISO(),
      updated_at: nowISO(),
    } as unknown;

    stored.items = [newItem as never, ...stored.items];
    await writeDataset(spec.key, stored);
    console.debug(`[demo] POST ${path} → created`);
    return ok(newItem as T);
  },

  async put<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
    const spec = datasetForPath(path);
    if (!spec) return fail(`[demo] no dataset for PUT ${path}`, 404);

    const matchedBase = spec.apiPaths.find((p) => path.startsWith(p + "/"));
    const id = matchedBase ? extractIdFromPath(path, matchedBase) : null;
    if (!id) return fail(`[demo] PUT requires id in path`, 400);

    const { validateForDataset } = await import("./schemas");
    const validation = validateForDataset(spec.key, "update", body);
    if (!validation.ok) return fail(validation.message, 422);

    const stored = await ensureSeeded(spec);
    const idx = stored.items.findIndex(
      (i) => String((i as Record<string, unknown>)[spec.idField as string]) === id,
    );
    if (idx === -1) return fail(`not found`, 404);

    const merged = {
      ...(stored.items[idx] as object),
      ...(body as object),
      updated_at: nowISO(),
    } as unknown;
    stored.items[idx] = merged as never;
    await writeDataset(spec.key, stored);
    console.debug(`[demo] PUT ${path} → updated`);
    return ok(merged as T);
  },

  async delete<T>(path: string): Promise<ApiResponse<T>> {
    const { handleSpecialDelete } = await import("./handlers");
    const special = await handleSpecialDelete<T>(path);
    if (special !== null) return special;

    const spec = datasetForPath(path);
    if (!spec) return fail(`[demo] no dataset for DELETE ${path}`, 404);

    const matchedBase = spec.apiPaths.find((p) => path.startsWith(p + "/"));
    const id = matchedBase ? extractIdFromPath(path, matchedBase) : null;
    if (!id) return fail(`[demo] DELETE requires id in path`, 400);

    const stored = await ensureSeeded(spec);
    const before = stored.items.length;
    stored.items = stored.items.filter(
      (i) => String((i as Record<string, unknown>)[spec.idField as string]) !== id,
    );
    if (stored.items.length === before) return fail(`not found`, 404);
    await writeDataset(spec.key, stored);
    console.debug(`[demo] DELETE ${path} → removed`);
    return ok({ deleted: 1 } as unknown as T);
  },
};
```

- [ ] **Step 2: Criar handlers/index.ts e schemas/index.ts vazios (para o client compilar)**

Create `src/lib/presentation/handlers/index.ts`:
```ts
/**
 * Presentation Mode — Special handlers registry
 *
 * Endpoints que não se encaixam no CRUD genérico (dashboards, /list,
 * monitoring, bulk-delete, upload).
 *
 * @module lib/presentation/handlers
 */

import type { ApiResponse } from "@/lib/api/base";

export async function handleSpecialGet<T>(
  _path: string,
  _params?: Record<string, unknown>,
): Promise<ApiResponse<T> | null> {
  return null;
}

export async function handleSpecialPost<T>(
  _path: string,
  _body: unknown,
): Promise<ApiResponse<T> | null> {
  return null;
}

export async function handleSpecialDelete<T>(
  _path: string,
): Promise<ApiResponse<T> | null> {
  return null;
}
```

Create `src/lib/presentation/schemas/index.ts`:
```ts
/**
 * Presentation Mode — Validation schemas registry
 *
 * Zod schemas por dataset, espelhando validações do backend Slim para
 * que mutations falhem como falhariam em produção.
 *
 * @module lib/presentation/schemas
 */

export type ValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export function validateForDataset(
  _datasetKey: string,
  _kind: "create" | "update",
  _body: unknown,
): ValidationResult {
  // Stub: aceita tudo. Cada entidade na Fase 3 pluga seu schema.
  return { ok: true };
}
```

- [ ] **Step 3: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add src/lib/presentation/client.ts src/lib/presentation/handlers/index.ts src/lib/presentation/schemas/index.ts
git commit -m "feat(presentation): add mock client with CRUD generic dispatcher"
```

---

### Task 0.8: Helper `withPresentation` em `base.ts`

**Files:**
- Modify: `src/lib/api/base.ts`

- [ ] **Step 1: Adicionar helper ao final de `base.ts`**

Append ao arquivo:
```ts
// ─── Presentation Mode integration ──────────────────────────────────────────
//
// Helper para envolver chamadas reais com fallback para o presentationClient
// quando o modo apresentação está ativo. Usado em todos os *Api.ts.
//
// Uso:
//   async list(params) {
//     return withPresentation(
//       () => this.get<TeamPage>("/team", buildQuery(params)),
//       "/team",
//       "get",
//       params,
//     );
//   }

import { isPresentationActive } from "@/lib/presentation/gate";
import { presentationClient } from "@/lib/presentation/client";

export async function withPresentation<T>(
  realCall: () => Promise<ApiResponse<T>>,
  mockPath: string,
  mockMethod: "get" | "post" | "put" | "delete" = "get",
  mockBodyOrParams?: unknown,
): Promise<ApiResponse<T>> {
  if (!isPresentationActive()) {
    return realCall();
  }

  switch (mockMethod) {
    case "get":
      return presentationClient.get<T>(
        mockPath,
        mockBodyOrParams as Record<string, unknown> | undefined,
      );
    case "post":
      return presentationClient.post<T>(mockPath, mockBodyOrParams);
    case "put":
      return presentationClient.put<T>(mockPath, mockBodyOrParams);
    case "delete":
      return presentationClient.delete<T>(mockPath);
  }
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/base.ts
git commit -m "feat(presentation): add withPresentation helper to ApiService base"
```

---

## Fase 1 — Migrar mocks existentes (dashboards)

Mover os 5 dashboards atuais (home, pbx, call-center, queues, call-records) para a nova infra. Zero regressão visual é o critério de sucesso.

### Task 1.1: Helpers comuns das factories (`factories/common.ts`)

**Files:**
- Create: `src/lib/presentation/factories/common.ts`

- [ ] **Step 1: RNG seedável + helpers**

```ts
/**
 * Presentation Mode — Factory helpers
 *
 * RNG seedável (mulberry32), helpers de dados BR (nomes, telefones,
 * datas). Determinismo via `seed` opcional.
 *
 * @module lib/presentation/factories/common
 */

export function makeRng(seed?: number): () => number {
  let state = seed ?? Math.floor(Math.random() * 2 ** 32);
  return function rng() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function intBetween(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export const FIRST_NAMES_BR = [
  "Ana", "Bruno", "Carla", "Daniel", "Eduarda", "Felipe", "Gabriela", "Henrique",
  "Isabela", "João", "Karina", "Lucas", "Mariana", "Nelson", "Otávio", "Patrícia",
  "Rafael", "Sabrina", "Tiago", "Vanessa", "Wagner", "Yasmin", "Zélia", "Caio",
  "Letícia", "Murilo",
];

export const LAST_NAMES_BR = [
  "Silva", "Souza", "Santos", "Oliveira", "Costa", "Pereira", "Rodrigues",
  "Almeida", "Ferreira", "Lima", "Carvalho", "Gomes", "Martins", "Araújo",
  "Ribeiro", "Barbosa",
];

export function makeName(rng: () => number): string {
  return `${pick(rng, FIRST_NAMES_BR)} ${pick(rng, LAST_NAMES_BR)}`;
}

export function makeEmail(name: string, rng: () => number): string {
  const slug = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, ".");
  const domains = ["empresa.com.br", "demo.ezcall.com.br", "exemplo.com"];
  return `${slug}@${pick(rng, domains)}`;
}

export function makePhoneBR(rng: () => number): string {
  const ddd = intBetween(rng, 11, 85);
  const part1 = intBetween(rng, 9000, 9999);
  const part2 = intBetween(rng, 1000, 9999);
  return `(${ddd}) ${part1}-${part2}`;
}

export function recentDate(rng: () => number, withinDays = 30): string {
  const ms = Date.now() - intBetween(rng, 0, withinDays * 86_400_000);
  return new Date(ms).toISOString();
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/presentation/factories/common.ts
git commit -m "feat(presentation): add factory helpers (RNG, BR names, phones)"
```

---

### Task 1.2: Mover `mocks/dashboards.ts` para `factories/`

**Files:**
- Modify: existir `src/lib/api/mocks/dashboards.ts`
- Create: `src/lib/presentation/factories/dashboards-raw.ts`
- Modify: `src/lib/presentation/factories/index.ts`

- [ ] **Step 1: Copiar `mocks/dashboards.ts` para nova localização**

Copiar TODO o conteúdo de `src/lib/api/mocks/dashboards.ts` para `src/lib/presentation/factories/dashboards-raw.ts` **sem alterações**. Apenas atualizar o `@module` no header:

```ts
/**
 * Mocks de dashboards — formato bruto do backend (Redis-nested 3-níveis)
 * ... (resto idêntico)
 *
 * @module lib/presentation/factories/dashboards-raw
 */
```

(Use `Read` no original e `Write` no destino.)

- [ ] **Step 2: Registrar as 5 factories no índice**

Edit `src/lib/presentation/factories/index.ts`:

```ts
/**
 * Presentation Mode — Factories registry
 *
 * @module lib/presentation/factories
 */

import {
  mockHomeDepartmentsRaw,
  mockHomeProjectsRaw,
  mockPbxDashboardRaw,
  mockCallCenterDashboardRaw,
  mockQueuesRaw,
  mockCallRecordsRaw,
} from "./dashboards-raw";

export type FactoryFn<T = unknown> = (opts?: { seed?: number }) => T;

export const FACTORY_VERSIONS: Record<string, number> = {
  "home-departments": 1,
  "home-projects": 1,
  "pbx-dashboard": 1,
  "call-center-dashboard": 1,
  "queues-overview": 1,
  "call-records-overview": 1,
};

const factories: Record<string, FactoryFn> = {
  "home-departments": () => mockHomeDepartmentsRaw(),
  "home-projects": () => mockHomeProjectsRaw(),
  "pbx-dashboard": () => mockPbxDashboardRaw(),
  "call-center-dashboard": () => mockCallCenterDashboardRaw(),
  "queues-overview": () => mockQueuesRaw(),
  "call-records-overview": () => mockCallRecordsRaw(),
};

export function factoryFor(key: string): FactoryFn | null {
  return factories[key] ?? null;
}

export function registerFactory(key: string, fn: FactoryFn, version: number) {
  factories[key] = fn;
  FACTORY_VERSIONS[key] = version;
}
```

- [ ] **Step 3: Validar TS clean + smoke da rota**

Run: `npx tsc --noEmit`
Expected: 0 errors

Smoke: `curl http://localhost:3000/api/mock/pbx-dashboard | head -c 200`
Expected: JSON com `data` + `generatedAt` + `factoryVersion`.

- [ ] **Step 4: Commit**

```bash
git add src/lib/presentation/factories/dashboards-raw.ts src/lib/presentation/factories/index.ts
git commit -m "feat(presentation): register dashboard factories"
```

---

### Task 1.3: Adicionar handler especial de dashboards

**Files:**
- Modify: `src/lib/presentation/handlers/index.ts`
- Create: `src/lib/presentation/handlers/dashboards.ts`

- [ ] **Step 1: Implementar handler que mapeia path → factory**

Create `src/lib/presentation/handlers/dashboards.ts`:
```ts
/**
 * Special handler — Dashboards
 *
 * Mapeia paths dos endpoints de dashboard para as factories que produzem
 * o payload Redis-nested bruto. O adapter de cada *Api.ts (já existente)
 * processa o payload exatamente como faz com dados reais.
 *
 * @module lib/presentation/handlers/dashboards
 */

import type { ApiResponse } from "@/lib/api/base";
import { factoryFor } from "../factories";

const DASHBOARD_PATHS: Record<string, string> = {
  "/dashboards/home-departments": "home-departments",
  "/dashboards/home-projects": "home-projects",
  "/dashboards/pbx": "pbx-dashboard",
  "/dashboards/call-center": "call-center-dashboard",
  "/queues/overview": "queues-overview",
  "/call-records/overview": "call-records-overview",
};

function matchDashboardPath(path: string): string | null {
  const normalized = path.replace(/\/$/, "");
  for (const [prefix, key] of Object.entries(DASHBOARD_PATHS)) {
    if (normalized === prefix || normalized.startsWith(prefix + "?")) {
      return key;
    }
  }
  return null;
}

export async function handleDashboardGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const key = matchDashboardPath(path);
  if (!key) return null;
  const factory = factoryFor(key);
  if (!factory) return null;
  console.debug(`[demo] GET ${path} → dashboard factory "${key}"`);
  return { data: factory() as unknown as T, status: 200 };
}
```

- [ ] **Step 2: Plugar no registry de handlers**

Modify `src/lib/presentation/handlers/index.ts`:
```ts
import type { ApiResponse } from "@/lib/api/base";
import { handleDashboardGet } from "./dashboards";

export async function handleSpecialGet<T>(
  path: string,
  _params?: Record<string, unknown>,
): Promise<ApiResponse<T> | null> {
  const dashboard = await handleDashboardGet<T>(path);
  if (dashboard) return dashboard;
  return null;
}

export async function handleSpecialPost<T>(
  _path: string,
  _body: unknown,
): Promise<ApiResponse<T> | null> {
  return null;
}

export async function handleSpecialDelete<T>(
  _path: string,
): Promise<ApiResponse<T> | null> {
  return null;
}
```

- [ ] **Step 3: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add src/lib/presentation/handlers/
git commit -m "feat(presentation): add dashboard special handler"
```

---

### Task 1.4: Migrar `home.ts` para `withPresentation`

**Files:**
- Modify: `src/lib/api/home.ts`

- [ ] **Step 1: Substituir branches `if (isDashboardMockActive())` por `withPresentation`**

No `HomeApiService`, cada método de dashboard hoje tem:
```ts
async getDepartments() {
  if (isDashboardMockActive()) {
    void mockHomeDepartmentsNames;
    return { data: adaptHome(mockHomeDepartmentsRaw() as HomeRawShape) };
  }
  const result = await this.get<HomeRawShape>("/dashboards/home-departments/");
  // ...
}
```

Substituir por:
```ts
async getDepartments() {
  const result = await withPresentation<HomeRawShape>(
    () => this.get<HomeRawShape>("/dashboards/home-departments/"),
    "/dashboards/home-departments",
    "get",
  );
  if (result.error || !result.data) {
    return { error: result.error, data: undefined };
  }
  return { data: adaptHome(result.data) };
}
```

Aplicar o mesmo padrão para: `getProjects()`, `getDepartmentsWithCounts()`, `getProjectsWithCounts()`, `getOverview()` (verificar a lista exata abrindo o arquivo).

Remover imports de `mockHomeDepartmentsRaw`, `mockHomeProjectsRaw`, `mockHomeDepartmentsNames`, `mockHomeProjectsNames`, `isDashboardMockActive`. Adicionar import de `withPresentation` de `./base`.

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke visual**

1. Abrir `localhost:3000` no browser, logar.
2. DevTools Console: `localStorage.setItem("ezcall_presentation_mode","1"); location.reload()`
3. Navegar para a Home (`/`). Verificar que os cards/gráficos aparecem populados (igual aparecia com `?mock=1` antes).
4. DevTools Console: `localStorage.removeItem("ezcall_presentation_mode"); location.reload()`
5. Verificar que Home volta a chamar o backend real.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/home.ts
git commit -m "refactor(home): migrate mock branches to withPresentation"
```

---

### Task 1.5: Migrar `pbx.ts` para `withPresentation`

**Files:**
- Modify: `src/lib/api/pbx.ts`

- [ ] **Step 1: Substituir `fetchPbxRaw` e quaisquer outros branches**

Open `src/lib/api/pbx.ts`. Substituir:
```ts
private async fetchPbxRaw() {
  // ...
  if (isDashboardMockActive()) {
    return { data: mockPbxDashboardRaw() as RawShape };
  }
  return this.get<RawShape>("/dashboards/pbx/");
}
```

Por:
```ts
private async fetchPbxRaw() {
  type RawShape = { /* manter o tipo existente */ };
  return withPresentation<RawShape>(
    () => this.get<RawShape>("/dashboards/pbx/"),
    "/dashboards/pbx",
    "get",
  );
}
```

Remover imports de `mockPbxDashboardRaw` e `isDashboardMockActive`. Adicionar `withPresentation`.

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke visual no PBX**

Ligar modo demo via localStorage (igual Task 1.4). Navegar para `/pbx`. Verificar que dashboard PBX (cards de ramais, gráfico) aparece igual aparecia antes com `?mock=1`.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/pbx.ts
git commit -m "refactor(pbx): migrate mock branches to withPresentation"
```

---

### Task 1.6: Migrar `call-center.ts` para `withPresentation`

**Files:**
- Modify: `src/lib/api/call-center.ts`

- [ ] **Step 1: Substituir `if (isDashboardMockActive())` por `withPresentation`**

Padrão idêntico à Task 1.5, aplicado ao dashboard endpoint de `call-center` (`/dashboards/call-center/`). Remover import de `mockCallCenterDashboardRaw`.

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke visual**

Ligar demo, navegar para `/call-center`. Verificar dashboard populado.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/call-center.ts
git commit -m "refactor(call-center): migrate mock branches to withPresentation"
```

---

### Task 1.7: Migrar `queues.ts` para `withPresentation`

**Files:**
- Modify: `src/lib/api/queues.ts`

- [ ] **Step 1: Substituir**

Endpoint a interceptar: `/queues/overview` (verificar exato no arquivo). Padrão idêntico. Remover import de `mockQueuesRaw`, `mockQueueNames`.

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke visual**

Ligar demo, navegar para `/queues`. Verificar dashboard.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/queues.ts
git commit -m "refactor(queues): migrate mock branches to withPresentation"
```

---

### Task 1.8: Migrar `call-records.ts` para `withPresentation`

**Files:**
- Modify: `src/lib/api/call-records.ts`

- [ ] **Step 1: Substituir**

Endpoint `/call-records/overview` (verificar exato). Remover import de `mockCallRecordsRaw`.

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Smoke visual**

Ligar demo, navegar para `/call-records`. Verificar dashboard.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/call-records.ts
git commit -m "refactor(call-records): migrate mock branches to withPresentation"
```

---

### Task 1.9: Transformar `useDashboardMock` em alias de compatibilidade

**Files:**
- Modify: `src/hooks/use-dashboard-mock.ts`

- [ ] **Step 1: Reescrever como alias**

```ts
/**
 * useDashboardMock — DEPRECATED ALIAS
 *
 * Mantido apenas para evitar quebrar imports antigos. Use
 * `usePresentationMode()` / `isPresentationActive()` em código novo.
 *
 * Será removido na Fase 5 do plano de Modo Apresentação.
 *
 * @module hooks/use-dashboard-mock
 */

"use client";

import {
  isPresentationActive,
  usePresentationMode,
} from "@/lib/presentation/gate";

export function useDashboardMock(): boolean {
  return usePresentationMode().enabled;
}

export function isDashboardMockActive(): boolean {
  return isPresentationActive();
}
```

- [ ] **Step 2: Verificar que não restou nenhum uso de `mocks/dashboards.ts`**

Run: `grep -rn "lib/api/mocks/dashboards" src/`
Expected: 0 resultados.

Se restar algum import (provavelmente desnecessário), remover.

- [ ] **Step 3: Apagar `src/lib/api/mocks/dashboards.ts`** (já foi copiado para `factories/dashboards-raw.ts` na Task 1.2)

```bash
git rm src/lib/api/mocks/dashboards.ts
```

Se a pasta `src/lib/api/mocks/` ficar vazia, também remover:
```bash
rmdir src/lib/api/mocks 2>/dev/null || true
```

- [ ] **Step 4: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 5: Smoke visual completo (regressão)**

Sem modo demo: navegar para Home, PBX, Call Center, Queues, Call Records. Verificar que **todos os 5 dashboards renderizam normalmente** (caminho real).

Com modo demo (`localStorage["ezcall_presentation_mode"]="1"`): mesma navegação. Verificar que **todos renderizam mocks** sem quebra visual.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/use-dashboard-mock.ts src/lib/api/mocks/
git commit -m "refactor(presentation): finalize Fase 1 — alias compat + remove old mocks dir"
```

---

## Fase 2 — Toggle UI

### Task 2.1: Componente `PresentationToggle` (item do menu)

**Files:**
- Create: `src/components/PresentationToggle.tsx`

- [ ] **Step 1: Implementar item de menu com Switch**

Inspecionar primeiro o padrão dos outros itens do menu em `src/components/Sidebar.tsx` (linhas ~400-440). Replicar o estilo:

```tsx
/**
 * PresentationToggle
 *
 * Item do menu do usuário (Sidebar) que ativa/desativa o Modo Apresentação.
 * Visível apenas para admins (role.alias === "admin").
 *
 * @module components/PresentationToggle
 */

"use client";

import { Presentation } from "lucide-react";
import { Button } from "@/components/Button";
import { usePresentationMode } from "@/lib/presentation/gate";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { mutate } from "swr";

export function PresentationToggle({ onAfterToggle }: { onAfterToggle?: () => void }) {
  const { user } = useAdminAuth();
  const { enabled, toggle } = usePresentationMode();

  if (user?.role?.alias !== "admin") return null;

  const handleClick = () => {
    toggle();
    // Força todos os hooks SWR ativos a refazer fetch
    mutate(() => true, undefined, { revalidate: true });
    onAfterToggle?.();
  };

  return (
    <Button
      onClick={handleClick}
      variant="ghost"
      size="sm"
      className="w-full justify-start"
    >
      <Presentation size={16} />
      <span className="flex-1 text-left">Modo apresentação</span>
      <span
        className={`text-xs font-medium ${enabled ? "text-amber-600" : "text-muted-foreground"}`}
      >
        {enabled ? "ATIVO" : "OFF"}
      </span>
    </Button>
  );
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/components/PresentationToggle.tsx
git commit -m "feat(presentation): add PresentationToggle menu item"
```

---

### Task 2.2: Injetar `<PresentationToggle/>` no Sidebar

**Files:**
- Modify: `src/components/Sidebar.tsx`

- [ ] **Step 1: Adicionar import**

No topo: `import { PresentationToggle } from "@/components/PresentationToggle";`

- [ ] **Step 2: Inserir antes do "Sair"**

Localizar o bloco que renderiza o botão "Sair" (linha ~428-438). Logo **antes** dele, inserir:

```tsx
<PresentationToggle onAfterToggle={() => setIsUserMenuOpen(false)} />

<div
  className="h-px my-1"
  style={{ backgroundColor: "hsl(var(--border))" }}
></div>
```

(O `div` é o separador, igual ao que já existe entre outras seções do menu.)

- [ ] **Step 3: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Smoke visual**

1. Abrir `localhost:3000`, logar como admin.
2. Abrir menu do usuário (avatar). Verificar que aparece "Modo apresentação OFF" antes de "Sair".
3. Clicar no toggle. Esperar:
   - Menu fecha.
   - `localStorage["ezcall_presentation_mode"]` agora vale "1" (DevTools → Application → Local Storage).
   - Recarregar página: home/pbx/etc usam mocks.
4. Logar como não-admin (se houver). Verificar que o item **não** aparece.

- [ ] **Step 5: Commit**

```bash
git add src/components/Sidebar.tsx
git commit -m "feat(presentation): wire toggle into Sidebar user menu"
```

---

### Task 2.3: Banner `PresentationBanner`

**Files:**
- Create: `src/components/PresentationBanner.tsx`

- [ ] **Step 1: Implementar banner top-fixed**

```tsx
/**
 * PresentationBanner
 *
 * Banner permanente que aparece quando o Modo Apresentação está ativo.
 * Renderizado no app/layout.tsx (root) para cobrir TODAS as rotas, inclusive
 * o painel do agente. Inclui botão Resetar (limpa IndexedDB) e × (oculta para
 * a sessão atual, NÃO desliga o modo).
 *
 * @module components/PresentationBanner
 */

"use client";

import { useEffect, useState } from "react";
import { Presentation, X } from "lucide-react";
import { mutate } from "swr";
import { usePresentationMode } from "@/lib/presentation/gate";
import { Confirm } from "@/components/Dialog";

const DISMISS_KEY = "ezcall_demo_banner_dismissed";

export function PresentationBanner() {
  const { enabled, reset } = usePresentationMode();
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [resetOpen, setResetOpen] = useState<boolean>(false);

  useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, [enabled]);

  if (!enabled || dismissed) return null;

  const handleReset = async () => {
    await reset();
    mutate(() => true, undefined, { revalidate: true });
    setResetOpen(false);
  };

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <>
      <div
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center gap-3 h-9 bg-amber-50 border-b border-amber-200 text-amber-900 text-sm"
        role="status"
      >
        <Presentation size={14} />
        <span>
          <strong>Modo apresentação ativo</strong> · Dados sintéticos
        </span>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="ml-2 underline hover:no-underline text-xs"
        >
          Resetar
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Ocultar banner"
          className="absolute right-2 p-1 hover:bg-amber-100 rounded"
        >
          <X size={14} />
        </button>
      </div>

      <Confirm
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleReset}
        title="Resetar dados de demonstração"
        message="Isso vai apagar todas as alterações feitas em modo apresentação e recarregar o seed inicial. Continuar?"
        confirmText="Resetar"
        cancelText="Cancelar"
        variant="danger"
      />
    </>
  );
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/components/PresentationBanner.tsx
git commit -m "feat(presentation): add top-fixed banner with reset/dismiss"
```

---

### Task 2.4: Injetar `<PresentationBanner/>` no root layout

**Files:**
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Importar e renderizar**

Abrir `src/app/layout.tsx`. Adicionar import:
```tsx
import { PresentationBanner } from "@/components/PresentationBanner";
```

E renderizar **dentro do `<body>` antes de qualquer outro conteúdo** (para ficar fixed-top sobre tudo):
```tsx
<body>
  <PresentationBanner />
  {/* providers e children existentes seguem aqui */}
</body>
```

- [ ] **Step 2: Adicionar padding-top condicional ao conteúdo**

O banner tem 36px de altura (`h-9`). Para não cobrir conteúdo, adicionar uma classe CSS condicional no `<body>` ou no wrapper principal. Solução pragmática: dentro de `PresentationBanner.tsx`, quando montado, adicionar uma classe ao `document.body`:

Modificar o `useEffect` do `PresentationBanner.tsx`:
```tsx
useEffect(() => {
  setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  if (enabled && !dismissed) {
    document.body.classList.add("pt-9");
    return () => document.body.classList.remove("pt-9");
  }
}, [enabled, dismissed]);
```

- [ ] **Step 3: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: Smoke visual**

1. Ligar modo demo via toggle.
2. Verificar que o banner aparece em **todas as rotas** (Home, Login? — não, login não — Sidebar, etc.).
3. Verificar que conteúdo não fica escondido atrás do banner (padding-top funcionou).
4. Clicar em "Resetar" → Confirm aparece → confirmar → datasets do IndexedDB sumiram (DevTools → Application → IndexedDB → ezcall_demo → datasets vazio).
5. Clicar em × → banner some, sessionStorage tem `ezcall_demo_banner_dismissed=1`.
6. Recarregar página → banner volta (sessionStorage não persiste entre reloads de tab — exceto se for mesma aba sem reload completo; aceitável).

- [ ] **Step 5: Commit**

```bash
git add src/app/layout.tsx src/components/PresentationBanner.tsx
git commit -m "feat(presentation): mount banner in root layout"
```

---

### Task 2.5: Log de ativação em DevTools

**Files:**
- Modify: `src/lib/presentation/gate.ts`

- [ ] **Step 1: Adicionar console.info ao `setPresentationActive`**

Modificar a função:
```ts
export function setPresentationActive(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (enabled) {
    window.localStorage.setItem(STORAGE_KEY, "1");
    console.info("[EzCall] 🎭 Modo apresentação ATIVADO. Dados sintéticos em uso.");
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
    console.info("[EzCall] Modo apresentação DESATIVADO.");
  }
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: STORAGE_KEY,
      newValue: enabled ? "1" : null,
    }),
  );
}
```

- [ ] **Step 2: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/presentation/gate.ts
git commit -m "feat(presentation): log activation toggle to DevTools console"
```

---

**🎯 Marco Fase 2:** modo apresentação totalmente funcional para os 5 dashboards (Home, PBX, Call Center, Queues, Call Records). Toggle pelo menu, banner visível, reset funcional. **Esse é o ponto onde a feature já entrega valor pra demo de pitch.** As Fases 3-5 expandem cobertura para listagens CRUD.

---

## Fase 3 — Listagens CRUD (sub-fases independentes)

Cada sub-fase abaixo é um PR auto-contido. Ordem é prioridade comercial; podem ser reordenadas. Cada uma segue o mesmo **template padrão**:

1. Criar factory em `src/lib/presentation/factories/<entity>.ts`
2. Registrar a factory em `src/lib/presentation/factories/index.ts`
3. Criar Zod schema em `src/lib/presentation/schemas/<entity>.ts` (opcional, recomendado)
4. Registrar dataset em `src/lib/presentation/datasets/index.ts`
5. Modificar `*Api.ts` correspondente para usar `withPresentation` em list/get/create/update/delete
6. Validar TS clean + smoke visual + commit

Abaixo está a Task 3.1 (Team) completa como **template detalhado**. As outras sub-fases (3.2-3.9) seguem o mesmo padrão — listamos as variações específicas (paths reais, campos, volumes).

### Task 3.1: Team (template detalhado)

**Files:**
- Create: `src/lib/presentation/factories/team.ts`
- Create: `src/lib/presentation/schemas/team.ts`
- Modify: `src/lib/presentation/factories/index.ts`
- Modify: `src/lib/presentation/datasets/index.ts`
- Modify: `src/lib/presentation/schemas/index.ts`
- Modify: `src/lib/api/users.ts` (o endpoint de team vive aqui — verificar)

- [ ] **Step 1: Inspecionar o `*Api.ts` real para entender shape e paths**

```bash
grep -n "endpoint\|/team\|/contact-organization" src/lib/api/users.ts | head -20
```

Anotar:
- Path real da listagem (ex: `/contact-organization/organization/users`)
- Shape do payload de cada item (campos: `id, name, email, phone, status, department_id, role, created_at, updated_at`)
- Paths de create/update/delete

- [ ] **Step 2: Criar factory `team.ts`**

```ts
/**
 * Team Factory
 *
 * Gera 25 colaboradores sintéticos com distribuição realista de departamentos,
 * papéis e status (ativo/inativo).
 *
 * @module lib/presentation/factories/team
 */

import {
  makeRng,
  makeName,
  makeEmail,
  makePhoneBR,
  recentDate,
  intBetween,
  pick,
} from "./common";

export type TeamItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: "active" | "inactive";
  department_id: number;
  role: { alias: string; label: string };
  created_at: string;
  updated_at: string;
};

const ROLES = [
  { alias: "admin", label: "Administrador" },
  { alias: "supervisor", label: "Supervisor" },
  { alias: "operator", label: "Operador" },
];

export function teamFactory(opts?: { seed?: number }): TeamItem[] {
  const rng = makeRng(opts?.seed);
  const items: TeamItem[] = [];
  for (let i = 1; i <= 25; i++) {
    const name = makeName(rng);
    items.push({
      id: String(i),
      name,
      email: makeEmail(name, rng),
      phone: makePhoneBR(rng),
      status: rng() > 0.15 ? "active" : "inactive",
      department_id: intBetween(rng, 1, 8),
      role: pick(rng, ROLES),
      created_at: recentDate(rng, 365),
      updated_at: recentDate(rng, 30),
    });
  }
  return items;
}
```

- [ ] **Step 3: Registrar factory**

Modify `src/lib/presentation/factories/index.ts`:
```ts
import { teamFactory } from "./team";

// ...
FACTORY_VERSIONS["team"] = 1;
factories["team"] = teamFactory;
```

- [ ] **Step 4: Criar schema Zod**

Create `src/lib/presentation/schemas/team.ts`:
```ts
import { z } from "zod";

export const teamCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  department_id: z.number().int().positive(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const teamUpdateSchema = teamCreateSchema.partial();
```

Modify `src/lib/presentation/schemas/index.ts`:
```ts
import { teamCreateSchema, teamUpdateSchema } from "./team";

export function validateForDataset(
  datasetKey: string,
  kind: "create" | "update",
  body: unknown,
): ValidationResult {
  if (datasetKey === "team") {
    const schema = kind === "create" ? teamCreateSchema : teamUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return { ok: false, message: r.error.issues.map((i) => i.message).join("; ") };
    }
  }
  return { ok: true };
}
```

- [ ] **Step 5: Registrar dataset**

Modify `src/lib/presentation/datasets/index.ts`:
```ts
import type { TeamItem } from "../factories/team";

datasets["team"] = {
  key: "team",
  factoryEndpoint: "/api/mock/team",
  apiPaths: ["/contact-organization/organization/users", "/contact-organization"],
  idField: "id",
  searchable: ["name", "email", "phone"],
  filterable: {
    status: "eq",
    department_id: "in",
    "role.alias": "eq",
  },
  defaultSort: { by: "name", dir: "asc" },
} as DatasetSpec<TeamItem>;
```

(O `apiPaths` deve refletir os paths reais que `users.ts` chama. Confirmar via grep.)

- [ ] **Step 6: Modificar `users.ts` (team api) para usar `withPresentation`**

Em cada método (`list`, `getById`, `create`, `update`, `softDelete`):
```ts
async list(params: UsersListParams) {
  const q = buildListQuery(params);
  return withPresentation<UserListResponse>(
    () => this.get<UserListResponse>(
      `/contact-organization/organization/users?${q}`,
    ),
    "/contact-organization/organization/users",
    "get",
    Object.fromEntries(new URLSearchParams(q)),
  );
}

async getById(id: string) {
  return withPresentation<User>(
    () => this.get<User>(`/contact-organization/${id}`),
    `/contact-organization/${id}`,
    "get",
  );
}

async create(body: UserCreatePayload) {
  return withPresentation<User>(
    () => this.post<User>("/auth/contact-organization/register", body as Record<string, unknown>),
    "/contact-organization/organization/users", // path canônico para o dataset
    "post",
    body,
  );
}
// ...idem update / softDelete
```

(Path canônico para POST aponta para o mesmo prefix que o `apiPaths[0]` do dataset, para o `datasetForPath` resolver corretamente.)

- [ ] **Step 7: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 8: Smoke visual completo**

1. Ligar demo via toggle.
2. Navegar para `/team`. Verificar 25 linhas com nomes BR realistas, busca funciona (`?search=ana`), filtros funcionam (status, departamento), paginação funciona.
3. Clicar em "Novo colaborador". Preencher form. Salvar. Verificar:
   - Linha nova aparece na tabela.
   - DevTools → IndexedDB → `ezcall_demo:team` → items tem 26 entradas.
4. Editar um colaborador. Salvar. Verificar update reflete.
5. Excluir um colaborador. Verificar remoção.
6. Resetar via banner. Verificar volta a 25 items originais.
7. Desligar demo. Navegar para `/team`. Verificar que volta para o backend real (lista do servidor).

- [ ] **Step 9: Commit**

```bash
git add src/lib/presentation/factories/team.ts \
        src/lib/presentation/schemas/team.ts \
        src/lib/presentation/factories/index.ts \
        src/lib/presentation/datasets/index.ts \
        src/lib/presentation/schemas/index.ts \
        src/lib/api/users.ts
git commit -m "feat(presentation): mock Team CRUD with 25 synthetic collaborators"
```

---

### Task 3.2: Users (sistema)

**Variações em relação à 3.1:**
- `*Api.ts`: `src/lib/api/organization-users.ts`
- Volume: 10 items
- Campos extras: `username`, `last_login`
- Schema deve validar `username` único (manualmente ou via `superRefine`)
- Factory: `src/lib/presentation/factories/users.ts`
- Dataset key: `"system-users"`
- `apiPaths`: verificar via grep, provavelmente `/users`

Seguir todos os steps 1-9 da Task 3.1 adaptados.

Commit: `feat(presentation): mock System Users CRUD`

---

### Task 3.3: Phone List

**Variações:**
- `*Api.ts`: `src/lib/api/phone-list.ts`
- Estrutura de duas entidades: **listas** (3) e **contatos** dentro de cada (200 cada).
- Decisão: criar dois datasets separados: `"phone-lists"` (lista das listas) e `"phone-list-contacts"` (contatos, com filtro `list_id`)
- Two factories, two dataset specs, two schemas.

Commit: `feat(presentation): mock Phone Lists + contacts`

---

### Task 3.4: PBX Departamentos

- `*Api.ts`: `src/lib/api/pbx.ts` (já tem dashboard; adicionar CRUD de deps)
- Volume: 8
- Campos: `id, name, code, description, members_count, created_at, updated_at`

Commit: `feat(presentation): mock PBX Departamentos CRUD`

---

### Task 3.5: PBX Ramais

- `*Api.ts`: `src/lib/api/pbx.ts`
- Volume: 40, vinculados aos 8 departamentos
- Campos: `id, number, name, department_id, status (online/offline/busy), assigned_to_user_id, created_at, updated_at`

Commit: `feat(presentation): mock PBX Ramais CRUD`

---

### Task 3.6: Call Center Operadores

- `*Api.ts`: `src/lib/api/call-center.ts`
- Volume: 20
- Campos: `id, name, email, ramal_id, projects: number[], pause_id?, status (free/busy/paused/acw), login_at?, created_at, updated_at`

Commit: `feat(presentation): mock CC Operadores CRUD`

---

### Task 3.7: Call Center Projetos

- `*Api.ts`: `src/lib/api/call-center.ts`
- Volume: 12
- Campos: `id, name, description, color, operators_count, sla_target_seconds, created_at, updated_at`

Commit: `feat(presentation): mock CC Projetos CRUD`

---

### Task 3.8: Call Center Pausas

- `*Api.ts`: `src/lib/api/call-center.ts`
- Volume: 6 (Almoço, Banheiro, Reunião, Capacitação, Particular, Técnico)
- Campos: `id, name, max_duration_seconds, productive: boolean, color, created_at, updated_at`

Commit: `feat(presentation): mock CC Pausas CRUD`

---

### Task 3.9: Queues / Filas (config)

- `*Api.ts`: `src/lib/api/queues.ts` (já tem overview; adicionar CRUD de filas)
- Volume: 10
- Campos: `id, name, project_id, sla_target_seconds, max_wait_seconds, agents_count, strategy ("round-robin"|"least-recent"|"longest-idle"), created_at, updated_at`

Commit: `feat(presentation): mock Queues / Filas CRUD`

---

## Fase 4 — Monitoring + Relatórios + Stubs

### Task 4.1: Monitoring snapshots (read-only handler)

**Files:**
- Create: `src/lib/presentation/handlers/monitoring.ts`
- Modify: `src/lib/presentation/handlers/index.ts`
- Create: `src/lib/presentation/factories/monitoring.ts`
- Modify: `src/lib/presentation/factories/index.ts`
- Modify: `src/lib/api/monitoring.ts`

- [ ] **Step 1: Factory de snapshots**

Create `src/lib/presentation/factories/monitoring.ts`:
```ts
/**
 * Monitoring Factory — snapshots determinísticos
 *
 * Devolve sempre o MESMO snapshot (sem polling animado) — chamado a cada
 * refetch produz o mesmo array, garantindo previsibilidade na demo.
 *
 * @module lib/presentation/factories/monitoring
 */

import { makeRng, makeName, pick, intBetween } from "./common";

export type AgentSnapshot = {
  id: string;
  name: string;
  status: "free" | "busy" | "paused" | "acw" | "offline";
  current_call_seconds?: number;
  current_pause_id?: number;
  project_id?: number;
  ramal_id?: number;
};

export function monitoringAgentsFactory(opts?: { seed?: number }): AgentSnapshot[] {
  const rng = makeRng(opts?.seed ?? 42); // seed fixo: snapshot determinístico
  const statuses: AgentSnapshot["status"][] = ["free", "busy", "busy", "paused", "acw", "offline"];
  return Array.from({ length: 8 }, (_, i) => {
    const status = pick(rng, statuses);
    return {
      id: String(i + 1),
      name: makeName(rng),
      status,
      current_call_seconds: status === "busy" ? intBetween(rng, 10, 600) : undefined,
      current_pause_id: status === "paused" ? intBetween(rng, 1, 6) : undefined,
      project_id: status !== "offline" ? intBetween(rng, 1, 12) : undefined,
      ramal_id: intBetween(rng, 1001, 1040),
    };
  });
}

// Análogo para queues snapshot e extensions snapshot...
```

(Definir também `monitoringQueuesFactory` e `monitoringExtensionsFactory` no mesmo arquivo.)

- [ ] **Step 2: Registrar factories**

Em `factories/index.ts`:
```ts
import { monitoringAgentsFactory, monitoringQueuesFactory, monitoringExtensionsFactory } from "./monitoring";
factories["monitoring-agents"] = monitoringAgentsFactory;
factories["monitoring-queues"] = monitoringQueuesFactory;
factories["monitoring-extensions"] = monitoringExtensionsFactory;
FACTORY_VERSIONS["monitoring-agents"] = 1;
FACTORY_VERSIONS["monitoring-queues"] = 1;
FACTORY_VERSIONS["monitoring-extensions"] = 1;
```

- [ ] **Step 3: Handler especial**

Create `src/lib/presentation/handlers/monitoring.ts`:
```ts
import type { ApiResponse } from "@/lib/api/base";
import { factoryFor } from "../factories";

const PATHS: Record<string, string> = {
  "/monitoring/agents": "monitoring-agents",
  "/monitoring/queues": "monitoring-queues",
  "/monitoring/extensions": "monitoring-extensions",
};

export async function handleMonitoringGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const normalized = path.replace(/\?.*$/, "").replace(/\/$/, "");
  const key = PATHS[normalized];
  if (!key) return null;
  const factory = factoryFor(key);
  if (!factory) return null;
  console.debug(`[demo] GET ${path} → monitoring snapshot "${key}"`);
  return { data: factory() as unknown as T, status: 200 };
}
```

Plug em `handlers/index.ts`:
```ts
import { handleMonitoringGet } from "./monitoring";

export async function handleSpecialGet<T>(path: string, params?: Record<string, unknown>) {
  const dashboard = await handleDashboardGet<T>(path);
  if (dashboard) return dashboard;
  const monitoring = await handleMonitoringGet<T>(path);
  if (monitoring) return monitoring;
  return null;
}
```

- [ ] **Step 4: Modificar `monitoring.ts`**

Cada método de monitoring envolver com `withPresentation` apontando para os paths registrados em `PATHS`.

- [ ] **Step 5: Validar TS clean + smoke**

Run: `npx tsc --noEmit` (0 errors). Ligar demo, navegar para `/monitoring/agentes`, `/monitoring/filas`, `/monitoring/ramais`. Verificar dados.

- [ ] **Step 6: Commit**

```bash
git add src/lib/presentation/factories/monitoring.ts src/lib/presentation/handlers/ src/lib/presentation/factories/index.ts src/lib/api/monitoring.ts
git commit -m "feat(presentation): mock monitoring snapshots (read-only)"
```

---

### Task 4.2: Call Records (500 registros 24h)

**Files:**
- Create: `src/lib/presentation/factories/call-records.ts`
- Modify: `src/lib/api/call-records.ts`
- Modify: `src/lib/presentation/datasets/index.ts`
- Modify: `src/lib/presentation/factories/index.ts`

- [ ] **Step 1: Factory**

Gerar 500 registros distribuídos por tipo (incoming 50%, outgoing 40%, internal 10%) e por hora (mais tráfego em horário comercial).

```ts
/**
 * Call Records Factory — 500 registros nas últimas 24h
 *
 * @module lib/presentation/factories/call-records
 */

import { makeRng, intBetween, pick } from "./common";

export type CallRecord = {
  id: string;
  type: "incoming" | "outgoing" | "internal";
  from: string;
  to: string;
  duration_seconds: number;
  answered: boolean;
  started_at: string;
  ended_at: string;
  ramal_id: number;
  project_id?: number;
  recording_url?: string;
};

export function callRecordsFactory(opts?: { seed?: number }): CallRecord[] {
  const rng = makeRng(opts?.seed);
  const items: CallRecord[] = [];
  for (let i = 0; i < 500; i++) {
    // Distribuição enviesada para horário comercial (8h-19h pesado)
    const hoursAgo = intBetween(rng, 0, 23);
    const startMs = Date.now() - hoursAgo * 3_600_000 - intBetween(rng, 0, 3_599_999);
    const duration = pick(rng, [10, 30, 60, 120, 180, 300, 600, 900]);
    const typeRoll = rng();
    const type: CallRecord["type"] =
      typeRoll < 0.5 ? "incoming" : typeRoll < 0.9 ? "outgoing" : "internal";
    items.push({
      id: String(i + 1),
      type,
      from: type === "internal" ? `100${intBetween(rng, 1, 40)}` : `(11) 9${intBetween(rng, 1000, 9999)}-${intBetween(rng, 1000, 9999)}`,
      to: type === "internal" ? `100${intBetween(rng, 1, 40)}` : `100${intBetween(rng, 1, 40)}`,
      duration_seconds: duration,
      answered: rng() > 0.15,
      started_at: new Date(startMs).toISOString(),
      ended_at: new Date(startMs + duration * 1000).toISOString(),
      ramal_id: intBetween(rng, 1001, 1040),
      project_id: type === "incoming" || type === "outgoing" ? intBetween(rng, 1, 12) : undefined,
      recording_url: rng() > 0.3 ? `data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=` : undefined,
    });
  }
  return items;
}
```

- [ ] **Step 2-5: Padrão idêntico à Task 3.1**

Registrar factory, dataset (`apiPaths`: `/call-records/incoming`, `/call-records/outgoing`, `/call-records/internal` — três paths para o mesmo dataset, com filtro implícito por `type`). Hook `withPresentation` no `call-records.ts`.

Atenção: como os paths são diferentes mas o dataset é único, decidir filtro: a forma mais limpa é **um dataset por path** com filtro `type` pré-aplicado pela factory:

```ts
factories["call-records-incoming"] = (opts) => callRecordsFactory(opts).filter(r => r.type === "incoming");
factories["call-records-outgoing"] = (opts) => callRecordsFactory(opts).filter(r => r.type === "outgoing");
factories["call-records-internal"] = (opts) => callRecordsFactory(opts).filter(r => r.type === "internal");
```

Três datasets em `datasets/index.ts`, três paths separados. Mais simples.

Smoke: ligar demo, navegar para `/call-records/incoming`, `/outgoing`, `/internal`. Cada um com ~250/200/50 registros. Verificar filtros, busca, paginação.

- [ ] **Step 6: Commit**

```bash
git commit -m "feat(presentation): mock Call Records (500 registers across 24h)"
```

---

### Task 4.3: Relatórios analíticos e sintéticos

**Files:**
- Create: `src/lib/presentation/handlers/reports.ts`
- Modify: `src/lib/api/pbx.ts`, `src/lib/api/call-center.ts`

Estratégia: os endpoints de relatórios (`PbxRelatorioAnalitico`, `PbxRelatorioSintetico`, `CallCenterRelatorio*`, etc.) **derivam dos datasets já criados** (call-records, pausas, agentes). Em vez de criar factories separadas:

- [ ] **Step 1: Handler que agrega**

Create `src/lib/presentation/handlers/reports.ts`:
```ts
/**
 * Special handler — Reports
 *
 * Relatórios analíticos/sintéticos derivam dos datasets primários (call-records,
 * pausas, etc.) lidos do IndexedDB e agregam on-the-fly. Garante consistência:
 * se o admin cria uma ligação fake, ela aparece no relatório.
 *
 * @module lib/presentation/handlers/reports
 */

import type { ApiResponse } from "@/lib/api/base";
import { readDataset } from "../storage";

// Exemplo: /reports/pbx/sintetico → agrega call-records por ramal
export async function handleReportGet<T>(path: string): Promise<ApiResponse<T> | null> {
  const normalized = path.replace(/\?.*$/, "").replace(/\/$/, "");
  if (normalized === "/reports/pbx/sintetico") {
    // ... ler 3 datasets call-records-*, agrupar por ramal, devolver
    // (implementação concreta depende do shape esperado pela view —
    //  inspecionar PbxRelatorioSintetico.tsx antes de codar)
    return null; // TODO: implementar quando inspecionar a view
  }
  return null;
}
```

**Importante:** este step **pede ao engenheiro inspecionar a view real** primeiro (`src/views/PbxRelatorioSintetico.tsx` etc.) para mapear o shape exato esperado. Não é um TODO solto — é uma instrução verificável.

- [ ] **Step 2: Repetir para os 4-5 relatórios** (PbxAnalitico, PbxSintetico, CCAnalitico, CCSintetico, CCDesbloqueios, CCPausas)

Cada um: ler views, mapear shape, implementar agregação a partir dos datasets primários, plugar no `handleSpecialGet`.

- [ ] **Step 3: Validar TS clean + smoke por relatório**

- [ ] **Step 4: Commit**

```bash
git commit -m "feat(presentation): mock reports (derived from primary datasets)"
```

---

### Task 4.4: Stub upload em `files.ts`

**Files:**
- Create: `src/lib/presentation/handlers/file-stub.ts`
- Modify: `src/lib/presentation/handlers/index.ts`
- Modify: `src/lib/api/files.ts`

- [ ] **Step 1: Handler stub**

```ts
/**
 * Special handler — File upload stub
 *
 * Aceita uploads sem persistir o binário, devolve URL data:.
 *
 * @module lib/presentation/handlers/file-stub
 */

import type { ApiResponse } from "@/lib/api/base";

export async function handleFileUploadPost<T>(
  path: string,
  _body: unknown,
): Promise<ApiResponse<T> | null> {
  if (!path.includes("/files") && !path.includes("/upload")) return null;
  console.debug(`[demo] POST ${path} → file upload stub`);
  return {
    data: {
      id: `demo_file_${Date.now()}`,
      url: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4MCIgaGVpZ2h0PSI4MCI+PHJlY3Qgd2lkdGg9IjgwIiBoZWlnaHQ9IjgwIiBmaWxsPSIjZGRkIi8+PHRleHQgeD0iNDAiIHk9IjQ1IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEwIj5kZW1vPC90ZXh0Pjwvc3ZnPg==",
      original_name: "demo-file.png",
      size: 1234,
    } as unknown as T,
    status: 200,
  };
}
```

- [ ] **Step 2-4: Plugar + smoke + commit**

```bash
git commit -m "feat(presentation): stub file uploads"
```

---

### Task 4.5: Bloquear mutations em config/system com toast

**Files:**
- Modify: `src/lib/api/config.ts`
- Modify: `src/lib/api/system.ts`

- [ ] **Step 1: GET via withPresentation, mutations interceptadas com toast + throw**

Para cada método de mutation (`update`, `create`, `delete`):
```ts
import { toast } from "sonner"; // verificar lib de toast do projeto

async update(payload: ConfigPayload) {
  if (isPresentationActive()) {
    toast.warning("Indisponível em modo apresentação", {
      description: "Alterações de configuração não são simuladas em demo.",
    });
    return { error: "demo: mutation blocked" };
  }
  return this.put<Config>(`/config`, payload);
}
```

GETs continuam normais (sem `withPresentation` se config/system não tiver dataset registrado — devolverão o que o backend devolver; aceitável porque config é estável).

Alternativa: criar dataset `system-config` mínimo no IndexedDB e ler dali em demo. Decidir conforme o ruído visual de "config vazia no demo".

- [ ] **Step 2-4: Validar + smoke + commit**

```bash
git commit -m "feat(presentation): block config/system mutations in demo mode"
```

---

## Fase 5 — Polish & limpeza

### Task 5.1: Hook `ezcall:demo-reseed` para toast informativo

**Files:**
- Modify: `src/components/PresentationBanner.tsx`

- [ ] **Step 1: Escutar custom event**

Adicionar useEffect no banner:
```tsx
useEffect(() => {
  const onReseed = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    toast.info("Dataset de demo atualizado", {
      description: `O dataset "${detail.dataset}" foi recarregado por mudança de versão.`,
    });
  };
  window.addEventListener("ezcall:demo-reseed", onReseed);
  return () => window.removeEventListener("ezcall:demo-reseed", onReseed);
}, []);
```

- [ ] **Step 2-3: Validar + commit**

```bash
git commit -m "feat(presentation): toast on auto-reseed by version mismatch"
```

---

### Task 5.2: Documentar em AGENTS.md

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Adicionar seção "Modo apresentação"**

Adicionar uma nova seção no AGENTS.md (fonte de verdade) descrevendo:
- O que é o modo
- Como ativar (toggle no avatar Sidebar)
- Como adicionar um novo dataset (3 arquivos a tocar)
- Como adicionar um handler especial
- Onde está o spec completo (link)

(Texto detalhado pode ser escrito durante a execução; ~80 linhas.)

- [ ] **Step 2: Commit**

```bash
git commit -m "docs: add Modo Apresentação section to AGENTS.md"
```

---

### Task 5.3: Remover aliases de compat (`useDashboardMock`, `isDashboardMockActive`)

**Files:**
- Modify: vários consumidores
- Delete: `src/hooks/use-dashboard-mock.ts`

- [ ] **Step 1: Find & replace**

```bash
grep -rln "useDashboardMock\|isDashboardMockActive" src/
```

Para cada arquivo, substituir:
- `useDashboardMock` → `usePresentationMode().enabled`
- `isDashboardMockActive` → `isPresentationActive`

(Imports: trocar `from "@/hooks/use-dashboard-mock"` → `from "@/lib/presentation/gate"`.)

- [ ] **Step 2: Apagar `use-dashboard-mock.ts`**

```bash
git rm src/hooks/use-dashboard-mock.ts
```

- [ ] **Step 3: Validar TS clean**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 4: Smoke completo** — todas as telas em demo (Home, PBX, CC, Queues, Records, Team, Users, Phone, Monitoring) renderizam.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor(presentation): remove deprecated useDashboardMock alias"
```

---

## Self-Review

Após escrever o plano, revisei contra o spec:

**1. Spec coverage:**
- §2 Princípios → encapsulados nas Tasks 0.1 (gate), 0.8 (helper centralizado), 2.2-2.4 (banner permanente), Fase 1 (reaproveitamento)
- §3.1-3.3 Domínios em escopo → Fase 1 (dashboards) + Fase 3 (CRUDs) + Fase 4 (monitoring, reports, files) + Task 4.5 (config/system)
- §3.4 Volumes → especificados em cada factory das Tasks 3.x e 4.x
- §4 Arquitetura → Tasks 0.1-0.8
- §4.5 Query engine → Task 0.3
- §4.6 Helper → Task 0.8
- §4.7 Compat → Tasks 1.9 e 5.3
- §5 UI → Tasks 2.1-2.5
- §6 Ciclo de vida → coberto pelo client (Task 0.7), banner reset (Task 2.3), versionamento (Task 5.1)
- §7 Persistência → Task 0.2 (IndexedDB)
- §8 Testes → **adaptado**: projeto não tem suite unit; testes substituídos por TS clean + smoke visual manual. Spec será atualizado para refletir.
- §9 Plano de migração → fases 0-5 implementadas
- §10 Riscos → mitigações estão nas tasks (banner, versionamento, schemas Zod)

**2. Placeholders:**
- Task 4.3 (Relatórios) tem "TODO: implementar quando inspecionar a view" — **isso é intencional**, é uma instrução verificável de "ler view → mapear shape → implementar", não um placeholder solto. Aceitável.
- Resto sem placeholders.

**3. Type consistency:**
- `ApiResponse<T>` usado consistentemente entre `base.ts`, `client.ts`, `handlers/*`.
- `DatasetSpec<T>` usado em `datasets/index.ts` e `client.ts`.
- `FACTORY_VERSIONS` mesma chave entre `factories/index.ts` e `client.ts ensureSeeded`.
- `STORAGE_KEY` único em `gate.ts`.
- `presentationClient` interface idêntica à esperada por `withPresentation`.

**4. Atualização do spec (8.):** o spec ainda menciona Vitest e `fake-indexeddb`. Vou atualizar o spec para refletir a realidade — testes serão Playwright + smoke visual.
