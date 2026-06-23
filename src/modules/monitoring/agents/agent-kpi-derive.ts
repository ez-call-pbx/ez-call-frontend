/**
 * agent-kpi-derive
 *
 * Funções puras para os 5 KPIs do painel de Agentes:
 *  - Operadores (total logados)
 *  - Ociosos (status derivado === "ocioso" — MESMO critério da listagem)
 *  - Em Pausa (eventStatus com pausa ativa, exceto LOCKED)
 *  - Discando (call.status_id "4")
 *  - Em Ligação (call.status_id "5" ou "6")
 *
 * Espelha a hierarquia do ez-call-front: status da chamada vem de
 * `extensionsCalls[ext][uniqueid].status_id` (callStatusInfo: 4/5/6),
 * NÃO de `extensionsStatus` (que usa códigos do device SIP).
 *
 * O KPI "Ociosos" usa `deriveAgentStatus` (a mesma cascata que pinta a coluna
 * Status), então o número do card é sempre igual à quantidade de linhas
 * "Ocioso" na listagem. Sem o switch "Considerar ociosos", `deriveAgentStatus`
 * nunca retorna "ocioso" → contagem = 0. Isso também exclui automaticamente
 * agentes com `idle` stale que já estão em chamada/pausa/DND.
 *
 * @module modules/monitoring/agents/agent-kpi-derive
 */

import type { MonitoringPanelState } from "@/hooks/use-monitoring";
import { deriveAgentStatus } from "./agent-utils";

export interface AgentKpiCounts {
  operadores: number;
  ociosos: number;
  emPausa: number;
  discando: number;
  emLigacao: number;
}

interface CallLike {
  status_id?: string;
}

function readFirstCallStatusId(calls: unknown): string | null {
  if (!calls || typeof calls !== "object") return null;
  const candidate = calls as Record<string, unknown> | CallLike;
  if (typeof (candidate as CallLike).status_id === "string") {
    return (candidate as CallLike).status_id ?? null;
  }
  for (const v of Object.values(candidate)) {
    if (v && typeof v === "object" && typeof (v as CallLike).status_id === "string") {
      return (v as CallLike).status_id ?? null;
    }
  }
  return null;
}

export function deriveAgentKpis(
  panel: MonitoringPanelState,
  idleEnabled: boolean,
  idleMinThreshold = 3,
): AgentKpiCounts {
  const operadores = panel.loggedExtensions.length;

  // Ociosos: mesmo critério da listagem (status derivado === "ocioso").
  // Sem o switch ativo, deriveAgentStatus nunca classifica "ocioso" → 0.
  // Itera só os logados (universo do KPI "operadores") e reaproveita Sets
  // O(1) para a cascata por agente.
  let ociosos = 0;
  if (idleEnabled) {
    const loggedSet = new Set(
      Array.isArray(panel.loggedExtensions) ? panel.loggedExtensions : [],
    );
    const dndSet = new Set(
      Array.isArray(panel.extensionsDnd) ? panel.extensionsDnd : [],
    );
    for (const ext of loggedSet) {
      const { status } = deriveAgentStatus({
        ext: String(ext),
        panel,
        idleEnabled,
        idleMinutes: idleMinThreshold,
        loggedSet,
        dndSet,
      });
      if (status === "ocioso") ociosos += 1;
    }
  }

  let emPausa = 0;
  for (const ev of Object.values(panel.eventStatus)) {
    if (ev && ev.status !== "LOCKED") emPausa += 1;
  }

  let discando = 0;
  let emLigacao = 0;
  for (const calls of Object.values(panel.extensionsCalls)) {
    const statusId = readFirstCallStatusId(calls);
    if (statusId === "4") discando += 1;
    else if (statusId === "5" || statusId === "6") emLigacao += 1;
  }

  return { operadores, ociosos, emPausa, discando, emLigacao };
}
