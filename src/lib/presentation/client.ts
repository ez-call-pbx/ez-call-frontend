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
import { withBasePath } from "@/lib/base-path";
import { readDataset, writeDataset } from "./storage";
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

/**
 * Busca o seed do dataset com retry. O dev server do Turbopack (Next 16)
 * pode estar recompilando uma rota fria logo após um OOM-restart (ver
 * `scripts/dev-guard.sh`): o 1º request dispara a compilação e pode estourar
 * o timeout do nginx (502/504), mas a rota fica QUENTE para o 2º — por isso
 * o retry costuma resolver o caso comum.
 */
async function fetchSeed<T>(endpoint: string, attempts = 3): Promise<T[]> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      // `/demo-data/*` é uma rota Next → sob `/ezcall` em prod. fetch cru NÃO
      // recebe o basePath automaticamente → prefixa aqui (senão 404 em prod).
      const res = await fetch(withBasePath(endpoint));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { data: T[] };
      return body.data;
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        // Backoff curto e crescente entre tentativas.
        await new Promise((r) => setTimeout(r, 500 * (i + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function ensureSeeded<T>(
  spec: DatasetSpec<T>,
): Promise<StoredDataset<T>> {
  const stored = await readDataset<StoredDataset<T>>(spec.key);
  const currentVersion = FACTORY_VERSIONS[spec.key] ?? 0;

  if (stored && stored.version === currentVersion) {
    return stored;
  }

  // Reseed (primeira leitura OU versão divergente).
  let items: T[];
  try {
    items = await fetchSeed<T>(spec.factoryEndpoint);
  } catch (err) {
    // Falha ao semear (dev server fora do ar / recompilando após OOM). Demo
    // com dado velho é melhor que demo em branco: se houver QUALQUER cache —
    // mesmo de versão divergente — devolve ele. Só propaga se o cache estiver
    // realmente frio (não há nada a exibir).
    const reason = err instanceof Error ? err.message : String(err);
    if (stored) {
      console.warn(
        `[demo] seed de "${spec.key}" falhou (${reason}) — usando cache existente (v${stored.version}).`,
      );
      return stored;
    }
    throw new Error(`[demo] failed to seed dataset "${spec.key}": ${reason}`);
  }

  const fresh: StoredDataset<T> = {
    version: currentVersion,
    items,
  };
  await writeDataset(spec.key, fresh);

  if (
    stored &&
    stored.version !== currentVersion &&
    typeof window !== "undefined"
  ) {
    // Avisa a UI que houve reseed por mismatch de versão — banner pode
    // mostrar toast informativo. Listener é opcional.
    window.dispatchEvent(
      new CustomEvent("ezcall:demo-reseed", { detail: { dataset: spec.key } }),
    );
  }

  return fresh;
}

function ok<T>(data: T): ApiResponse<T> {
  return { data, status: 200 };
}

function fail<T>(message: string, status = 400): ApiResponse<T> {
  return { error: message, status };
}

function stripQuery(path: string): string {
  return path.replace(/\?.*$/, "");
}

function extractIdFromPath(path: string, basePath: string): string | null {
  const clean = stripQuery(path);
  if (!clean.startsWith(basePath + "/")) return null;
  const rest = clean.slice(basePath.length + 1).replace(/\/$/, "");
  if (!rest || rest.includes("/")) return null;
  return rest;
}

 
function findMatchedBase(spec: DatasetSpec<any>, path: string): string | undefined {
  const clean = stripQuery(path);
  return spec.apiPaths.find((p) => clean === p || clean.startsWith(p + "/"));
}

/**
 * Extrai params da URL quando o *Api.ts envia query embutida no path
 * (ex.: `this.get("/users?page=2&limit=20")`). Em hooks que usam
 * useGenericData, o caller geralmente passa params como objeto separado,
 * mas alguns *Api.ts seguem a outra convenção.
 */
function paramsFromUrl(path: string): Record<string, unknown> {
  const qIdx = path.indexOf("?");
  if (qIdx < 0) return {};
  const params: Record<string, unknown> = {};
  const usp = new URLSearchParams(path.slice(qIdx + 1));
  for (const [k, v] of usp.entries()) {
    // Coerce básico: números puros viram number, "true"/"false" viram bool.
    if (/^-?\d+$/.test(v)) params[k] = Number(v);
    else if (v === "true") params[k] = true;
    else if (v === "false") params[k] = false;
    else params[k] = v;
  }
  return params;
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
    if (!spec) return fail<T>(`[demo] no dataset for GET ${path}`, 404);

    const stored = await ensureSeeded(spec);
    const matchedBase = findMatchedBase(spec, path);
    const idMaybe = matchedBase ? extractIdFromPath(path, matchedBase) : null;

    if (idMaybe) {
      const item = stored.items.find(
        (i) =>
          String(
            (i as Record<string, unknown>)[spec.idField as string],
          ) === idMaybe,
      );
      if (!item) return fail<T>(`not found`, 404);
      console.debug(`[demo] GET ${path} → item ${idMaybe}`);
      return ok(item as unknown as T);
    }

    // Se o caller não passou params explícitos, tenta extrair da URL.
    // Hooks via useGenericData passam params separados; *Api.ts legados
    // como organization-users concatenam a query no path (ex.:
    // `this.get("/users?page=2")`).
    const effectiveParams =
      params && Object.keys(params).length > 0 ? params : paramsFromUrl(path);
    const result = applyQuery(
      stored.items,
      effectiveParams as QueryParams,
      spec,
    );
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
    if (!spec) return fail<T>(`[demo] no dataset for POST ${path}`, 404);

    const { validateForDataset } = await import("./schemas");
    const validation = validateForDataset(spec.key, "create", body);
    if (!validation.ok) return fail<T>(validation.message, 422);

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
    const { handleSpecialPut } = await import("./handlers");
    const special = await handleSpecialPut<T>(path, body);
    if (special !== null) return special;

    const spec = datasetForPath(path);
    if (!spec) return fail<T>(`[demo] no dataset for PUT ${path}`, 404);

    const matchedBase = findMatchedBase(spec, path);
    const id = matchedBase ? extractIdFromPath(path, matchedBase) : null;
    if (!id) return fail<T>(`[demo] PUT requires id in path`, 400);

    const { validateForDataset } = await import("./schemas");
    const validation = validateForDataset(spec.key, "update", body);
    if (!validation.ok) return fail<T>(validation.message, 422);

    const stored = await ensureSeeded(spec);
    const idx = stored.items.findIndex(
      (i) =>
        String((i as Record<string, unknown>)[spec.idField as string]) === id,
    );
    if (idx === -1) return fail<T>(`not found`, 404);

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
    if (!spec) return fail<T>(`[demo] no dataset for DELETE ${path}`, 404);

    const matchedBase = findMatchedBase(spec, path);
    const id = matchedBase ? extractIdFromPath(path, matchedBase) : null;
    if (!id) return fail<T>(`[demo] DELETE requires id in path`, 400);

    const stored = await ensureSeeded(spec);
    const before = stored.items.length;
    stored.items = stored.items.filter(
      (i) =>
        String((i as Record<string, unknown>)[spec.idField as string]) !== id,
    );
    if (stored.items.length === before) return fail<T>(`not found`, 404);
    await writeDataset(spec.key, stored);
    console.debug(`[demo] DELETE ${path} → removed`);
    return ok({ deleted: 1 } as unknown as T);
  },
};
