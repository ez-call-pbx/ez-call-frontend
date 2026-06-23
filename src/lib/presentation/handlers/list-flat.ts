/**
 * Special handler — Endpoints de listagem flat (sufixo "/list" ou "/list/")
 *
 * Endpoints do backend Slim que devolvem array sem paginação para popular
 * selects/combos. O projeto tem DOIS padrões de consumo conflitantes:
 *
 * 1. `agent-form.tsx` espera `[{id, name}]` (acessa p.id e p.name).
 * 2. `user-form.tsx` e `extension-form.tsx` esperam `[{value, label}]`
 *    (acessam p.value e p.label) — esse é o shape que o backend real
 *    devolve segundo comentários no código e AGENTS.md.
 *
 * Para satisfazer ambos sem quebrar nenhum, devolvemos **shape dual**:
 * cada item tem `id`, `name`, `value` e `label` simultaneamente, todos
 * preenchidos com o mesmo dado canônico do dataset CRUD.
 *
 * @module lib/presentation/handlers/list-flat
 */

import type { ApiResponse } from "@/lib/api/base";
import { datasets } from "../datasets";
import { factoryFor, FACTORY_VERSIONS } from "../factories";
import { readDataset, writeDataset } from "../storage";

const LIST_FLAT_RE = /^(.+?)\/list\/?$/;

// Heurística para escolher o campo de label canônico.
function pickLabel(item: Record<string, unknown>): string {
  if (typeof item.name === "string") return item.name;
  if (typeof item.label === "string") return item.label;
  if (typeof item.descr === "string") return item.descr;
  if (typeof item.description === "string") return item.description;
  if (typeof item.title === "string") return item.title;
  return String(item.id ?? item.value ?? "");
}

function pickValue(
  item: Record<string, unknown>,
  idField: string,
): string {
  const v = item[idField];
  if (v == null) return "";
  return String(v);
}

export async function handleListFlatGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const cleanPath = path.replace(/\?.*$/, "");
  const match = LIST_FLAT_RE.exec(cleanPath);
  if (!match) return null;
  const basePath = match[1]; // ex.: "/callcenter/projects"

  // Match exato: o dataset CRUD precisa registrar esse mesmo basePath.
  let bestDs: { key: string; idField: string } | null = null;
  let bestLen = -1;
  for (const ds of Object.values(datasets)) {
    for (const p of ds.apiPaths) {
      if (p === basePath && p.length > bestLen) {
        bestDs = { key: ds.key, idField: String(ds.idField) };
        bestLen = p.length;
      }
    }
  }

  if (!bestDs) return null;

  // Lê items: prioriza IndexedDB (preserva edits do admin via CRUD),
  // fallback para a factory (estado inicial).
  type Stored = { version: number; items: Record<string, unknown>[] };
  const stored = await readDataset<Stored>(bestDs.key);
  let items: Record<string, unknown>[];
  if (stored && stored.version === (FACTORY_VERSIONS[bestDs.key] ?? 0)) {
    items = stored.items;
  } else {
    const factory = factoryFor(bestDs.key);
    if (!factory) return null;
    items = factory() as Record<string, unknown>[];
    await writeDataset(bestDs.key, {
      version: FACTORY_VERSIONS[bestDs.key] ?? 0,
      items,
    });
  }

  // Shape dual: cada item carrega tanto suas chaves originais (`id`,
  // `name`, etc.) quanto `value`/`label` derivados. Assim consumers que
  // acessam `p.id`/`p.name` E consumers que acessam `p.value`/`p.label`
  // funcionam ambos. Itens originais que já tinham `value`/`label`
  // (ex.: dataset que usa esses nomes diretamente) ficam preservados —
  // o spread garante a precedência das chaves originais.
  const flat = items.map((item) => {
    const derivedValue = pickValue(item, bestDs!.idField);
    const derivedLabel = pickLabel(item);
    return {
      value: derivedValue,
      label: derivedLabel,
      ...item,
    };
  });

  console.debug(
    `[demo] GET ${path} → list-flat from "${bestDs.key}" (${flat.length} items, dual shape)`,
  );
  return { data: flat as unknown as T, status: 200 };
}
