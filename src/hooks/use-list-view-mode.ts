/**
 * useListViewMode — persiste a escolha tabela ↔ cards de uma listagem por
 * usuário (via `usePreference`, namespace por `uid` do JWT).
 *
 * O path `listView.<screen>` não existe no schema tipado de preferências, então
 * a sobrecarga `usePreference<T>(path, fallback)` (path arbitrário + tipo
 * explícito) é a usada — `PathValue` resolve `never` para paths fora do schema,
 * descartando a 1ª sobrecarga. Default: "table".
 *
 * @example
 *   const [view, setView] = useListViewMode("pbx.ramais");
 *
 * @module hooks/use-list-view-mode
 */

"use client";

import { usePreference } from "@/lib/preferences/use-preference";
import type { ViewMode } from "@/components";

export function useListViewMode(
  screen: string,
): [ViewMode, (next: ViewMode) => void] {
  return usePreference<ViewMode>(`listView.${screen}`, "table");
}
