/**
 * derive-counts
 *
 * Funções puras de derivação para o Dashboard de Monitoramento.
 *
 * Universo: o dashboard só computa ramais que pertencem ao escopo de
 * `agents/active ∪ extensions/active` (parâmetro `extensionFilter` —
 * obrigatório). Ramais que aparecem em `extensionsStatus` mas não estão
 * em nenhuma das duas listas são ignorados (lixo do PABX fora do
 * callcenter — ex.: 1002, 1003, 9999).
 *
 * Cascata por ramal:
 *  1. Call ativa em `extensionsCalls[ext][uniqueid]` → conta pelo
 *     `status_id` do call object:
 *       "4" → Originando
 *       "5" → Recebendo
 *       "6" → Em ligação
 *  2. Sem call: Indisponível se o device SIP estiver UNAVAILABLE
 *     (`extensionsStatus[ext] === "4"`) OU se o ramal estiver em DND.
 *     Espelha `extensionStatusInfo` do ez-call-front legado — não
 *     depende de `loggedExtensions` (que pode chegar vazio do backend).
 *  3. Outros estados (disponível, em pausa, etc.) não são exibidos
 *     neste dashboard que foca em volume de chamadas + indisponibilidade.
 *
 * @module modules/monitoring/dashboard/derive-counts
 */

import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export type CountKey = "originando" | "recebendo" | "emLigacao" | "indisponivel";

export interface CountSample {
  originando: number;
  recebendo: number;
  emLigacao: number;
  indisponivel: number;
}

interface CallLike {
  status_id?: string;
}

function readFirstCallStatusId(
  panel: MonitoringPanelState,
  ext: string,
): string | null {
  const calls = panel.extensionsCalls[ext];
  if (!calls || typeof calls !== "object") return null;
  // Shape esperado: { uniqueid: { status_id, ... } } (servidor real).
  // Fallback: { status_id, ... } (seed antigo flat).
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

export function countByStatus(
  panel: MonitoringPanelState,
  extensionFilter: Set<string>,
): CountSample {
  const out: CountSample = {
    originando: 0,
    recebendo: 0,
    emLigacao: 0,
    indisponivel: 0,
  };

  // Defesa: hook tipa como `number[]` mas o WS real pode entregar `null`
  // antes do `initialize`. Trata como vazio nesses casos.
  const dndSet = new Set(
    Array.isArray(panel.extensionsDnd)
      ? panel.extensionsDnd.map(String)
      : [],
  );

  // Itera APENAS o universo válido — ramais fora dele (lixo do PABX,
  // ramais administrativos não vinculados a projeto/departamento) são
  // ignorados mesmo que apareçam em `extensionsStatus` ou `extensionsCalls`.
  for (const ext of extensionFilter) {
    // 1) Call ativa prevalece
    const callStatusId = readFirstCallStatusId(panel, ext);
    if (callStatusId === "4") {
      out.originando += 1;
      continue;
    }
    if (callStatusId === "5") {
      out.recebendo += 1;
      continue;
    }
    if (callStatusId === "6") {
      out.emLigacao += 1;
      continue;
    }

    // 2) Sem call: Indisponível APENAS se device SIP UNAVAILABLE ou DND.
    // Não usa `loggedExtensions` (vem vazio do backend e geraria falso
    // positivo). Espelha o `extensionStatusInfo` do ez-call-front.
    const sipCode = panel.extensionsStatus[ext];
    if (sipCode === "4" || dndSet.has(ext)) {
      out.indisponivel += 1;
      continue;
    }

    // 3) Outros estados (disponível, em pausa, etc.) — fora do escopo
    // deste KPI focado em chamadas + indisponibilidade.
  }

  return out;
}
