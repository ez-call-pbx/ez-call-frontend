/**
 * extension-kpi-derive
 *
 * Funções puras para os 4 KPIs do painel de Ramais.
 *
 * Hierarquia espelhada do ez-call-front:
 *  1. Se há call ativa em `extensionsCalls[ext][uniqueid]` → conta pelo
 *     `status_id` (callStatusInfo): "4"=Originando, "5"=Recebendo, "6"=Em ligação.
 *  2. Total = número de ramais no universo filtrado.
 *
 * O `extensionFilter` é o universo válido após aplicar os filtros do
 * FilterDrawer (projetos, departamentos, showOffline). Sem ele, KPIs
 * contam o PABX inteiro — incoerente com o que o usuário vê na tela.
 *
 * @module modules/monitoring/extensions/extension-kpi-derive
 */

import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export interface ExtensionKpiCounts {
  total: number;
  originando: number;
  recebendo: number;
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

export function deriveExtensionKpis(
  panel: MonitoringPanelState,
  extensionFilter: Set<string>,
): ExtensionKpiCounts {
  const total = extensionFilter.size;
  let originando = 0;
  let recebendo = 0;
  let emLigacao = 0;
  for (const ext of extensionFilter) {
    const statusId = readFirstCallStatusId(panel.extensionsCalls[ext]);
    if (statusId === "4") originando += 1;
    else if (statusId === "5") recebendo += 1;
    else if (statusId === "6") emLigacao += 1;
  }
  return { total, originando, recebendo, emLigacao };
}
