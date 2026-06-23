/**
 * Settings API
 *
 * Configurações do sistema vivendo na tabela `settings` (ezcall). Schema é
 * hardcoded (init-db) — frontend só lê o catálogo e atualiza o `content`
 * de uma setting por vez. Backend rota: `/system/settings/*`.
 *
 * Em modo apresentação, mutations são bloqueadas: feature flag pode
 * esconder áreas inteiras do sistema, então toggle acidental em demo
 * pode confundir o operador real.
 *
 * @module lib/api/settings
 */

import { ApiService, type ApiResponse } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { toast } from "@/lib/toast";
import type { Setting, SettingsByPrefix } from "@/types/setting";

class SettingsApiService extends ApiService {
  /** Lista todas as settings agrupadas por prefix, ordenadas por position. */
  async list(): Promise<ApiResponse<SettingsByPrefix>> {
    return this.get<SettingsByPrefix>("/system/settings/");
  }

  /** Atualiza só o `content` de uma setting; demais campos são readonly. */
  async update(id: number, content: string): Promise<ApiResponse<Setting>> {
    if (isPresentationActive()) {
      toast(
        "Indisponível em modo apresentação — settings não são persistidas em demo.",
        "warning",
      );
      return { error: "[demo] mutation blocked", status: 403 };
    }
    return this.put<Setting>(`/system/settings/${id}`, { content });
  }
}

export const settingsApi = new SettingsApiService();
