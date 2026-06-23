import { ApiService } from "./base";
import type { OperatorLastCallsRaw, OperatorLastEvent } from "@/types/operator";
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";

interface PauseOption {
  value: string;
  label: string;
}

interface PhoneContact {
  name: string;
  extension: string;
  phone: string;
}

type UnlockRequestData =
  | { type: "agent" }
  | { type: "coordinator"; username: string; password: string; reason: string };

class OperatorApiService extends ApiService {
  // Retorna o objeto agregado bruto (Record<timestamp, {OUTGOING: stats, ...}>).
  // Consumidores devem usar `useLastCalls()` que já achata em `OperatorCallStats`.
  async getLastCalls() {
    return this.get<OperatorLastCallsRaw>("/painel-agentes/last-calls/");
  }

  async getLastEvents() {
    return this.get<OperatorLastEvent[]>("/painel-agentes/last-events/");
  }

  async getPauseList(projectId: string) {
    return this.get<PauseOption[]>(`/painel-agentes/pause-list/${projectId}/`);
  }

  async getPhoneList() {
    // Sem barra final — rota registrada sem trailing slash no backend
    // (única exceção do grupo /painel-agentes/).
    return this.get<PhoneContact[]>("/painel-agentes/phone-list");
  }

  async startPause(data: { pause_id: string }) {
    if (isPresentationActive()) return blockMutationInDemo("Iniciar pausa");
    return this.post<void>("/painel-agentes/pause/", data);
  }

  async stopPause() {
    if (isPresentationActive())
      return blockMutationInDemo<{ held_for_tabulation?: boolean; pending_count?: number }>("Encerrar pausa");
    return this.post<{
      held_for_tabulation?: boolean;
      pending_count?: number;
    }>("/painel-agentes/unpause/", {});
  }

  async unlock(data: { username: string; password: string }) {
    if (isPresentationActive()) return blockMutationInDemo("Desbloquear");
    return this.post<void>("/painel-agentes/unlock/", data);
  }

  async unlockRequest(data: UnlockRequestData) {
    if (isPresentationActive()) return blockMutationInDemo("Solicitar desbloqueio");
    return this.post<void>("/painel-agentes/unlock-request/", data);
  }

  // Desativa o DND (Do Not Disturb) do ramal do operador. Backend chama
  // o Asterisk AMI para limpar a flag.
  async removeDND() {
    if (isPresentationActive())
      return blockMutationInDemo<{
        success: boolean;
        message?: string;
        held_for_tabulation?: boolean;
        pending_count?: number;
      }>("Remover DND");
    return this.post<{
      success: boolean;
      message?: string;
      held_for_tabulation?: boolean;
      pending_count?: number;
    }>("/painel-agentes/remove-dnd/", {});
  }

  // Origina (disca) uma chamada do ramal do operador para `number` (AMI).
  // Usado pelo botão "Discar" do modal de tabulação de agendamento (callback).
  async makeCall(number: string) {
    if (isPresentationActive())
      return blockMutationInDemo<{ success: boolean; message: string }>("Discar");
    return this.post<{ success: boolean; message: string }>(
      "/painel-agentes/make-call/",
      { number },
    );
  }

  // Desliga a chamada ativa do ramal do operador (AMI Hangup, escopo = sessão).
  // Usado pelo botão "Desligar" do modal de tabulação de agendamento (callback).
  async hangupCall() {
    if (isPresentationActive())
      return blockMutationInDemo<{ success: boolean; message: string }>("Desligar chamada");
    return this.post<{ success: boolean; message: string }>(
      "/painel-agentes/hangup/",
      {},
    );
  }
}

export const operatorApi = new OperatorApiService();
