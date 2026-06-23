/**
 * useSettings
 *
 * SWR + action wrapper para a API de configurações do sistema
 * (`/system/settings`). Não usa `useGenericData` porque o endpoint é uma
 * carga única agrupada por prefix, sem paginação nem filtros.
 *
 * Após `update`, revalida a chave única `"settings"` no SWR para que a
 * view receba o estado autoritativo do banco (cobre normalização do
 * backend: Boolean vira "true"/"false", Number vira string, etc).
 *
 * @module hooks/use-settings
 */

"use client";

import useSWR, { mutate } from "swr";
import { settingsApi } from "@/lib/api/settings";
import type { Setting, SettingsByPrefix } from "@/types/setting";

const CACHE_KEY = "settings";

export function useSettings() {
  const { data, error, isLoading } = useSWR<SettingsByPrefix>(
    CACHE_KEY,
    async () => {
      const res = await settingsApi.list();
      if (res.error || !res.data) {
        throw new Error(res.error ?? "Falha ao carregar configurações");
      }
      return res.data;
    },
  );

  return {
    settings: data,
    isLoading,
    error,
  };
}

/**
 * Actions (mutations). Separadas da query para que componentes que só
 * disparam updates não causem re-render quando o cache muda.
 */
export function useSettingsActions() {
  async function updateSetting(
    id: number,
    content: string,
  ): Promise<Setting> {
    const res = await settingsApi.update(id, content);
    if (res.error || !res.data) {
      throw new Error(res.error ?? "Falha ao atualizar configuração");
    }
    await mutate(CACHE_KEY);
    return res.data;
  }

  return { updateSetting };
}
