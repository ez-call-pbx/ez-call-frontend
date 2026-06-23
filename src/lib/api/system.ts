/**
 * System API
 *
 * Ações de sistema (reload, manutenção). Em modo apresentação a chamada
 * é bloqueada com toast — recarregar o core do Asterisk não faz sentido
 * em demo e poderia confundir o operador real se o backend estiver vivo.
 *
 * @module lib/api/system
 */

import { ApiService } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { toast } from "@/lib/toast";

class SystemApiService extends ApiService {
  async reloadCore() {
    if (isPresentationActive()) {
      toast(
        "Indisponível em modo apresentação — recarregar o core não é simulado.",
        "warning",
      );
      return { error: "[demo] mutation blocked", status: 403 };
    }
    return this.get<void>("/system/reload-core");
  }

  async getReloadStatus(): Promise<{ need_reload: boolean }> {
    if (isPresentationActive()) return { need_reload: false };
    const result = await this.get<{ need_reload: boolean }>("/system/reload-status");
    return result.data ?? { need_reload: false };
  }
}

export const systemApi = new SystemApiService();
