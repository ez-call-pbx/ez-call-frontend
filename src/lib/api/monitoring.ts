/**
 * Monitoring API Service
 *
 * Endpoints REST do painel de monitoramento: agentes ativos e ações
 * sobre agentes (despausar, logout forçado, encerrar chamada, desbloquear).
 *
 * Em modo apresentação, mutações são bloqueadas com toast informativo.
 * getActiveAgents() usa withPresentation para retornar dados sintéticos.
 *
 * @module lib/api/monitoring
 */

import { ApiService, withPresentation } from "./base";
import type { ApiResponse } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";

type ActiveAgent = {
  name: string;
  extension: string;
  project_name?: string;
  project_id?: string;
  shift?: string;
};

export interface ToggleDndResult {
  /** Ramal afetado (string, espelha o backend). */
  extension: string;
  /** Estado resultante: true = entrou em DND, false = saiu. */
  dnd: boolean;
  /** Código cru do motivo (ex.: "MANUAL-PANEL") quando ligou; null quando desligou. */
  reason: string | null;
}

class MonitoringApiService extends ApiService {
  async unpause(data: { agent_id: string }): Promise<ApiResponse<void>> {
    if (isPresentationActive()) return blockMutationInDemo("Despausar agente");
    return this.post<void>("/callcenter/events/unpause", data);
  }

  async logout(data: { agent_id: string }): Promise<ApiResponse<void>> {
    if (isPresentationActive()) return blockMutationInDemo("Forçar logout");
    return this.post<void>("/callcenter/events/logout", data);
  }

  async hangup(data: { channel: string }): Promise<ApiResponse<void>> {
    if (isPresentationActive()) return blockMutationInDemo("Encerrar chamada");
    return this.post<void>("/callcenter/events/call-hangup", data);
  }

  async unlock(data: {
    agent_id: string;
    reason: string;
  }): Promise<ApiResponse<void>> {
    if (isPresentationActive()) return blockMutationInDemo("Desbloquear agente");
    return this.post<void>("/callcenter/events/unlock", data);
  }

  async toggleDnd(
    data: { extension: string },
  ): Promise<ApiResponse<ToggleDndResult>> {
    if (isPresentationActive())
      return blockMutationInDemo<ToggleDndResult>("Alternar DND");
    return this.put<ToggleDndResult>("/callcenter/events/toggle-dnd", data);
  }

  /**
   * Dispensa a(s) tabulação(ões) pendente(s) do ramal (escape do bloqueio "só
   * pode tabular") e libera o agente. Backend marca failure_reason='SUPERVISOR_WAIVED'.
   */
  async waiveTabulation(
    data: { extension: string },
  ): Promise<ApiResponse<{ waived_count: number }>> {
    if (isPresentationActive())
      return blockMutationInDemo<{ waived_count: number }>("Dispensar tabulação pendente");
    return this.post<{ waived_count: number }>(
      "/callcenter/events/waive-tabulation",
      data,
    );
  }

  async getActiveAgents(): Promise<ApiResponse<Record<string, ActiveAgent>>> {
    return withPresentation<Record<string, ActiveAgent>>(
      () => this.get<Record<string, ActiveAgent>>("/panel/agents/active"),
      "/panel/agents/active",
      "get",
    );
  }
}

export const monitoringApi = new MonitoringApiService();
