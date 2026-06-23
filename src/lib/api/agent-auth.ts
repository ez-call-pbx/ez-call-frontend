import { ApiService, setEzcallAgentToken, clearEzcallAgentToken, withPresentation } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";
import type { AgentLoginRequest, AgentUser } from "@/types/auth";

type BackendEnvelope<T> = { status?: number; success?: boolean; message?: string; data?: T } & Record<string, unknown>;

class AgentAuthApiService extends ApiService {
  async check() {
    const result = await withPresentation<BackendEnvelope<AgentUser>>(
      () => this.get<BackendEnvelope<AgentUser>>("/painel-agentes/check/"),
      "/painel-agentes/check/",
      "get",
    );
    const user = (result.data?.data ?? result.data) as AgentUser | undefined;
    return { ...result, data: user };
  }

  async login(credentials: AgentLoginRequest) {
    const result = await withPresentation<BackendEnvelope<AgentUser> & { token?: string }>(
      () => this.post<BackendEnvelope<AgentUser> & { token?: string }>("/painel-agentes/login/", credentials),
      "/painel-agentes/login/",
      "post",
      credentials,
    );
    if (result.data?.token) {
      setEzcallAgentToken(result.data.token as string);
    }
    return result;
  }

  async logout() {
    clearEzcallAgentToken();
    if (isPresentationActive()) return {};
    return this.put<void>("/painel-agentes/logout/", {});
  }

  async getProfile() {
    return withPresentation<AgentUser>(
      () => this.get<AgentUser>("/painel-agentes/profile/"),
      "/painel-agentes/profile/",
      "get",
    );
  }

  // PUT /painel-agentes/profile/ atualiza nome e senha do agente (senha
  // opcional). Backend faz md5 da senha antes de salvar. Espelha o legado
  // FormProfile.js (campos: name, password, password-confirm).
  async updateProfile(data: { name: string; password?: string }) {
    if (isPresentationActive()) return blockMutationInDemo("Salvar perfil");
    return this.put<void>("/painel-agentes/profile/", data);
  }

  async removeDND() {
    if (isPresentationActive()) return blockMutationInDemo("Remover DND");
    return this.post<void>("/painel-agentes/remove-dnd/", {});
  }
}

export const agentAuthApi = new AgentAuthApiService();
