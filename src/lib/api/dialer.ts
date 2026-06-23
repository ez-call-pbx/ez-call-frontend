/**
 * DialerApiService — consumidor do backend ez-call-api para o módulo Discador.
 *
 * Endpoints documentados em `ez-call-dialer/docs/DIALER_ADMIN_API_DESIGN.md`
 * (Etapas 1-7 + 6.5). Todas as rotas vivem sob `/dialer/*` no backend,
 * protegidas por `PermissionMiddleware('dialer')`.
 *
 * Convenções respeitadas:
 *   - Trailing slash em coleções (`/dialer/campaigns/`); SEM em itens (`/dialer/campaigns/{id}`).
 *   - Query params snake_case (`sort_by`, `sort_order`, `filter_by`).
 *   - Listagens paginadas devolvem `ApiListResponse<T>` (data + pagination).
 *   - Endpoints `/list/` devolvem `Array<{value:string,label:string}>` — convenção global.
 *   - Upload multipart via `uploadFormData` (novo helper da base — sem Content-Type manual).
 *
 * @module lib/api/dialer
 */

import { ApiService, withPresentation } from "./base";
import { BASE_URL } from "@/environments";
import type { ApiListResponse } from "@/types/common";
import type {
  Campaign,
  CampaignAgent,
  CampaignAgentMetrics,
  AgentCallRecord,
  CampaignOverview,
  DialerDashboard,
  DialerLeadAttempt,
  DialerLeadData,
  Disposition,
  Field,
  DialerList,
  Import,
  ImportPreview,
  ImportError,
  ImportMappingColumn,
  Lead,
  RecyclePreview,
  RecycleRow,
} from "@/types/dialer";

class DialerApiService extends ApiService {
  // ── Dashboard global (Escopo B Frente B.1) ──────────────────────────────

  /**
   * GET /dialer/overview — KPIs globais + lista compacta de campanhas ACTIVE/PAUSED.
   * Híbrido SQL + Redis snapshot do dialer Node. Polling 5s no front.
   */
  async getDialerOverview() {
    return withPresentation<DialerDashboard>(
      () => this.get<DialerDashboard>("/dialer/overview"),
      "/dialer/overview",
      "get",
    );
  }

  // ── Campaigns ────────────────────────────────────────────────────────────

  async listCampaigns(params: string) {
    const fullPath = `/dialer/campaigns/?${params}`;
    return withPresentation<ApiListResponse<Campaign>>(
      () => this.get<ApiListResponse<Campaign>>(fullPath),
      fullPath,
      "get",
    );
  }

  async getCampaign(id: string | number) {
    return withPresentation<Campaign>(
      () => this.get<Campaign>(`/dialer/campaigns/${id}`),
      `/dialer/campaigns/${id}`,
      "get",
    );
  }

  /**
   * GET /dialer/campaigns/{id}/overview — KPIs ao vivo (Escopo B).
   * Híbrido SQL + Redis snapshot. Frontend polla a cada 5s.
   */
  async getCampaignOverview(id: string | number) {
    return withPresentation<CampaignOverview>(
      () => this.get<CampaignOverview>(`/dialer/campaigns/${id}/overview`),
      `/dialer/campaigns/${id}/overview`,
      "get",
    );
  }

  /**
   * GET /dialer/campaigns/{id}/leads — drilldown paginado (Escopo B).
   * Phones eager-loaded no `lead.phones[]`. Filtros: search, status, import_id.
   */
  async listCampaignLeads(campaignId: string | number, params: string) {
    const fullPath = `/dialer/campaigns/${campaignId}/leads?${params}`;
    return withPresentation<ApiListResponse<Lead>>(
      () => this.get<ApiListResponse<Lead>>(fullPath),
      fullPath,
      "get",
    );
  }

  /**
   * POST /dialer/campaigns/{id}/leads — cria 1 lead manual (avulso).
   * Body: { list_id|list_name, name?, document?, email?, external_reference?,
   *         phones:[{number, priority?}], field_values?:{field_id:valor} }.
   */
  async createLead(campaignId: string | number, body: object) {
    const path = `/dialer/campaigns/${campaignId}/leads`;
    return this.post<{ id: number }>(path, body);
  }

  async createCampaign(data: object) {
    return withPresentation<Campaign>(
      () => this.post<Campaign>("/dialer/campaigns/", data),
      "/dialer/campaigns/",
      "post",
      data,
    );
  }

  async updateCampaign(id: string | number, data: object) {
    return withPresentation<Campaign>(
      () => this.put<Campaign>(`/dialer/campaigns/${id}`, data),
      `/dialer/campaigns/${id}`,
      "put",
      data,
    );
  }

  /**
   * Atalho para mudar status — backend tem `/status` próprio.
   * Body: `{ status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED" }`.
   */
  async updateCampaignStatus(id: string | number, status: string) {
    return withPresentation<Campaign>(
      () => this.put<Campaign>(`/dialer/campaigns/${id}/status`, { status }),
      `/dialer/campaigns/${id}/status`,
      "put",
      { status },
    );
  }

  /** Destrava itens/leads presos da campanha (não toca chamada ativa). */
  async unstickCampaign(id: string | number) {
    return withPresentation<{ unstuck_items: number; unstuck_leads: number }>(
      () =>
        this.post<{ unstuck_items: number; unstuck_leads: number }>(
          `/dialer/campaigns/${id}/unstick`,
          {},
        ),
      `/dialer/campaigns/${id}/unstick`,
      "post",
      {},
    );
  }

  /** Arquiva (soft) — backend implementa `DELETE` como status=ARCHIVED. */
  async deleteCampaign(id: string | number) {
    return withPresentation<void>(
      () => this.delete<void>(`/dialer/campaigns/${id}`),
      `/dialer/campaigns/${id}`,
      "delete",
    );
  }

  // ── Campaign Agents (vínculo agentes ↔ campanha) ────────────────────────

  async listCampaignAgents(campaignId: string | number) {
    // Trailing slash em coleções (memória `feedback_trailing_slash_routes`):
    // backend Slim registra `/agents/` COM barra final — sem barra = 404.
    // Envelope `{data, count}` (não array direto).
    const path = `/dialer/campaigns/${campaignId}/agents/`;
    return withPresentation<{ data: CampaignAgent[]; count: number }>(
      () => this.get<{ data: CampaignAgent[]; count: number }>(path),
      path,
      "get",
    );
  }

  /** Vincula 1 agente. Body: `{agent_id}`. */
  async linkCampaignAgent(campaignId: string | number, agentId: number) {
    const path = `/dialer/campaigns/${campaignId}/agents/`;
    return withPresentation<CampaignAgent>(
      () => this.post<CampaignAgent>(path, { agent_id: agentId }),
      path,
      "post",
      { agent_id: agentId },
    );
  }

  async unlinkCampaignAgent(
    campaignId: string | number,
    agentId: number,
  ) {
    const path = `/dialer/campaigns/${campaignId}/agents/${agentId}`;
    return withPresentation<void>(
      () => this.delete<void>(path),
      path,
      "delete",
    );
  }

  /** Bulk replace — substitui TODA a lista de agentes da campanha. Mais robusto
   *  que N POSTs em paralelo (1 transação no backend, valida todos os ids,
   *  retorna `invalid_agent_ids` se algum for inválido/inativo). */
  async replaceCampaignAgents(
    campaignId: string | number,
    agentIds: number[],
  ) {
    const path = `/dialer/campaigns/${campaignId}/agents/`;
    return withPresentation<{ message: string; count: number }>(
      () => this.put<{ message: string; count: number }>(path, { agent_ids: agentIds }),
      path,
      "put",
      { agent_ids: agentIds },
    );
  }

  /** Muda só o status do vínculo (ACTIVE | PAUSED | INACTIVE). */
  async updateCampaignAgentStatus(
    campaignId: string | number,
    agentId: number,
    status: "ACTIVE" | "PAUSED" | "INACTIVE",
  ) {
    const path = `/dialer/campaigns/${campaignId}/agents/${agentId}/status`;
    return withPresentation<{ success: boolean; status: string }>(
      () => this.put<{ success: boolean; status: string }>(path, { status }),
      path,
      "put",
      { status },
    );
  }

  // ── Campaign Calls (dados de CHAMADA do discador — controller próprio) ───
  // NÃO vem do controller de vínculo de agente: chamada é outro domínio.

  /** Métricas de chamadas atendidas por agent_id (mapa) — mescladas no roster da aba Agentes. */
  async getAgentCallStats(campaignId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/calls/agent-stats`;
    return withPresentation<{ data: Record<string, CampaignAgentMetrics> }>(
      () => this.get<{ data: Record<string, CampaignAgentMetrics> }>(path),
      path,
      "get",
    );
  }

  /** Registros (paginados) das chamadas atendidas de um agente na campanha. */
  async getAgentCalls(
    campaignId: string | number,
    agentId: number,
    params = "",
  ) {
    const qs = params ? `?${params}` : "";
    const path = `/dialer/campaigns/${campaignId}/calls/agent/${agentId}${qs}`;
    return withPresentation<ApiListResponse<AgentCallRecord>>(
      () => this.get<ApiListResponse<AgentCallRecord>>(path),
      path,
      "get",
    );
  }

  // ── Dispositions (tabulações) ───────────────────────────────────────────

  async listDispositions(campaignId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/dispositions/`;
    return withPresentation<{ data: Disposition[]; count: number }>(
      () => this.get<{ data: Disposition[]; count: number }>(path),
      path,
      "get",
    );
  }

  async createDisposition(campaignId: string | number, data: object) {
    const path = `/dialer/campaigns/${campaignId}/dispositions/`;
    return withPresentation<Disposition>(
      () => this.post<Disposition>(path, data),
      path,
      "post",
      data,
    );
  }

  async updateDisposition(
    campaignId: string | number,
    dispositionId: string | number,
    data: object,
  ) {
    const path = `/dialer/campaigns/${campaignId}/dispositions/${dispositionId}`;
    return withPresentation<Disposition>(
      () => this.put<Disposition>(path, data),
      path,
      "put",
      data,
    );
  }

  async deleteDisposition(
    campaignId: string | number,
    dispositionId: string | number,
  ) {
    const path = `/dialer/campaigns/${campaignId}/dispositions/${dispositionId}`;
    return withPresentation<void>(
      () => this.delete<void>(path),
      path,
      "delete",
    );
  }

  async bulkCreateDispositions(
    campaignId: string | number,
    dispositions: object[],
  ) {
    const path = `/dialer/campaigns/${campaignId}/dispositions/bulk`;
    return withPresentation<{ data: Disposition[]; count: number }>(
      () =>
        this.post<{ data: Disposition[]; count: number }>(path, {
          dispositions,
        }),
      path,
      "post",
      { dispositions },
    );
  }

  // ── Fields (campos dinâmicos) ───────────────────────────────────────────

  async listFields(campaignId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/fields/`;
    return withPresentation<{ data: Field[]; count: number }>(
      () => this.get<{ data: Field[]; count: number }>(path),
      path,
      "get",
    );
  }

  async createField(campaignId: string | number, data: object) {
    const path = `/dialer/campaigns/${campaignId}/fields/`;
    return withPresentation<Field>(
      () => this.post<Field>(path, data),
      path,
      "post",
      data,
    );
  }

  async updateField(
    campaignId: string | number,
    fieldId: string | number,
    data: object,
  ) {
    const path = `/dialer/campaigns/${campaignId}/fields/${fieldId}`;
    return withPresentation<Field>(
      () => this.put<Field>(path, data),
      path,
      "put",
      data,
    );
  }

  async deleteField(
    campaignId: string | number,
    fieldId: string | number,
  ) {
    const path = `/dialer/campaigns/${campaignId}/fields/${fieldId}`;
    return withPresentation<void>(
      () => this.delete<void>(path),
      path,
      "delete",
    );
  }

  // ── Lists (mailing lists) ───────────────────────────────────────────────

  async listDialerLists(campaignId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/lists/`;
    return withPresentation<{ data: DialerList[]; count: number }>(
      () => this.get<{ data: DialerList[]; count: number }>(path),
      path,
      "get",
    );
  }

  /** Hard-delete do mailing (só quando nunca discou; 409 se já discou). */
  async deleteMailing(campaignId: string | number, listId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/lists/${listId}`;
    return this.delete<Record<string, never>>(path);
  }

  /** Arquiva o mailing (soft-delete). PATCH direto: withPresentation não cobre patch. */
  async archiveMailing(campaignId: string | number, listId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/lists/${listId}/archive`;
    return this.patch<DialerList>(path, {});
  }

  /** Restaura um mailing arquivado. */
  async restoreMailing(campaignId: string | number, listId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/lists/${listId}/restore`;
    return this.patch<DialerList>(path, {});
  }

  // ── Imports (mailing upload temporário + criação atômica + ativação) ────

  /**
   * Lista os imports de uma lista (ordenados do mais recente). Cada item já
   * vem com a flag derivada `can_activate` (Etapa 6.5).
   */
  async listImportsByList(listId: string | number) {
    const path = `/dialer/lists/${listId}/imports/`;
    return withPresentation<{ data: Import[]; count: number }>(
      () => this.get<{ data: Import[]; count: number }>(path),
      path,
      "get",
    );
  }

  /**
   * Upload TEMPORÁRIO (multipart). NÃO cria lista/import — devolve upload_token +
   * colunas + preview p/ o wizard. O `finalizeImport` é que persiste tudo.
   */
  async uploadTemp(file: File) {
    const path = `/dialer/uploads`;
    const fd = new FormData();
    fd.append("file", file);
    return this.uploadFormData<{
      upload_token: string;
      filename: string;
      columns: string[];
      preview_rows: Record<string, string>[];
      total_rows: number;
    }>(path, fd);
  }

  /**
   * Finalize: cria lista + import + colunas atomicamente (1 import = 1 lista).
   * Body: { list_name, upload_token, filename?, mapping[] }.
   */
  async finalizeImport(
    campaignId: string | number,
    body: {
      list_name: string;
      upload_token: string;
      filename?: string;
      mapping: ImportMappingColumn[];
    },
  ) {
    const path = `/dialer/campaigns/${campaignId}/imports`;
    return withPresentation<{
      success: boolean;
      list_id: number;
      import_id: number;
      status: string;
    }>(
      () => this.post(path, body),
      path,
      "post",
      body,
    );
  }

  async getImport(importId: string | number) {
    return withPresentation<Import>(
      () => this.get<Import>(`/dialer/imports/${importId}`),
      `/dialer/imports/${importId}`,
      "get",
    );
  }

  async getImportPreview(importId: string | number, limit: number = 5) {
    const path = `/dialer/imports/${importId}/preview?limit=${limit}`;
    return withPresentation<ImportPreview>(
      () => this.get<ImportPreview>(path),
      path,
      "get",
    );
  }

  /** Etapa 6.5 — ativa o import processado. */
  async activateImport(importId: string | number) {
    const path = `/dialer/imports/${importId}/activate`;
    return withPresentation<{
      success: boolean;
      import_id: number;
      activated_at: string;
      activated_leads: number;
    }>(
      () => this.post(path, {}),
      path,
      "post",
      {},
    );
  }

  async listImportErrors(importId: string | number) {
    const path = `/dialer/imports/${importId}/errors`;
    return withPresentation<{ data: ImportError[]; count: number }>(
      () => this.get<{ data: ImportError[]; count: number }>(path),
      path,
      "get",
    );
  }

  // ── IVRs (URAs disponíveis para campanha URA) ───────────────────────────

  /** Opções de URA (ivr_details) para o dropdown da campanha URA. Shape {value,label}. */
  async listIvrOptions() {
    // SEM barra final: a rota Slim da Fase 1 é GET /dialer/ivrs/list (sem barra). Slim é estrito —
    // /dialer/ivrs/list/ dá 404. (Confirmado empiricamente: list→401, list/→404.)
    return withPresentation<Array<{ value: string; label: string }>>(
      () => this.get<Array<{ value: string; label: string }>>("/dialer/ivrs/list"),
      "/dialer/ivrs/list",
      "get",
    );
  }

  // ── Recycling (reciclagem de leads sem-sucesso) ─────────────────────────
  //
  // Rotas SEM barra final (Slim estrito — barra → 404; memória
  // `feedback_trailing_slash_routes`). PHP re-ativa leads terminais de
  // no-contato (status=INVALID) com desfecho reciclável.

  /** GET /dialer/campaigns/{id}/recycle/preview — elegíveis agrupados por desfecho. */
  async recyclePreview(id: string | number) {
    const path = `/dialer/campaigns/${id}/recycle/preview`;
    return withPresentation<RecyclePreview>(
      () => this.get<RecyclePreview>(path),
      path,
      "get",
    );
  }

  /** POST /dialer/campaigns/{id}/recycle — re-ativa os leads dos buckets selecionados. */
  async recycle(id: string | number, outcomes: string[]) {
    const path = `/dialer/campaigns/${id}/recycle`;
    return withPresentation<{
      success: boolean;
      recycle_id: number;
      leads_count: number;
    }>(
      () => this.post(path, { outcomes }),
      path,
      "post",
      { outcomes },
    );
  }

  /** GET /dialer/campaigns/{id}/recycles — histórico + métricas por rodada. */
  async listRecycles(id: string | number) {
    const path = `/dialer/campaigns/${id}/recycles`;
    return withPresentation<RecycleRow[]>(
      () => this.get<RecycleRow[]>(path),
      path,
      "get",
    );
  }

  /** GET /dialer/campaigns/{campaignId}/leads/{leadId}/attempts — timeline de auditoria (read-only). */
  async getLeadAttempts(campaignId: string | number, leadId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/leads/${leadId}/attempts`;
    return withPresentation<DialerLeadAttempt[]>(
      () => this.get<DialerLeadAttempt[]>(path),
      path,
      "get",
    );
  }

  /** GET /dialer/campaigns/{campaignId}/leads/{leadId} — dados completos do lead (Lead 360 → aba Dados, read-only). */
  async getLeadData(campaignId: string | number, leadId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/leads/${leadId}`;
    return withPresentation<DialerLeadData>(
      () => this.get<DialerLeadData>(path),
      path,
      "get",
    );
  }
}

export const dialerApi = new DialerApiService();

/**
 * URL de export XLSX dos leads (respeitando os filtros aplicados na aba). Usada com
 * `window.open` (auth por cookie EZCALL, não Bearer — espelha `callRecordsDownloadUrl`).
 * Serializa os filtros em memória (status/search/list_id/recycle_id) + `download=true`.
 * SEM barra final (item-scoped; Slim estrito).
 */
export function dialerLeadsDownloadUrl(
  campaignId: string | number,
  filters: Record<string, unknown>,
): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.append(key, String(value));
    }
  });
  params.append("download", "true");
  return `${BASE_URL}/dialer/campaigns/${campaignId}/leads?${params.toString()}`;
}
