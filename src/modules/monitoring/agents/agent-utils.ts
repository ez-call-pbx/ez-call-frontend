/**
 * Agent utils — derive estado canônico de um agente a partir do snapshot WS.
 *
 * Espelha `getStatusObject` do ez-call-front (Agents/index.js:664-712).
 *
 * Cascata de precedência (do mais alto ao mais baixo):
 *  1. Não logado                  → offline
 *  2. DND ou device SIP "4"/"5"   → indisponivel (OVERRIDE)
 *  3. Call ativa (extensionsCalls):
 *       status_id "4" → originando
 *       status_id "5" → recebendo
 *       status_id "6" → emuso
 *  4. Pausa (eventStatus):
 *       LOCKED → bloqueado
 *       LATE   → atraso
 *       ABERTO → pausa_produtiva | pausa_improdutiva
 *  5. Ocioso (idleEnabled && idle ≥ idleMinutes*60) → ocioso
 *  6. Fallback                    → disponivel
 *
 * O parâmetro `idleEnabled`/`idleMinutes` reflete o switch "Considerar ociosos"
 * do drawer. Sem o switch ativo, "ocioso" NUNCA é retornado, e a cascata
 * respeita o threshold como o ez-call-front faz. A coluna Tempo (agent-table)
 * agora amarra a exibição do contador de ociosidade a `status === "ocioso"`,
 * então ela NÃO diverge mais deste status (o KPI de ociosos pode contar por
 * critério próprio).
 *
 * @module modules/monitoring/agents/agent-utils
 */

import type {
  AgentEventStatus,
  AgentStatusAlias,
  ExtensionStatusCode,
} from "@/types/monitoring";
import type { MonitoringPanelState } from "@/hooks/use-monitoring";

const IMPRODUCTIVE_NAME_REGEX = /almo[çc]o|banheiro|particular|t[ée]cnico/i;

interface CallObj {
  status_id?: string;
  calleridnum?: string;
  duration?: number;
  incoming?: boolean;
  /** Nome do canal Asterisk (ex: "SIP/1000-00000c1a") — usado no hangup. */
  channel?: string;
}

function readFirstCall(calls: unknown): CallObj | null {
  if (!calls || typeof calls !== "object") return null;
  const candidate = calls as Record<string, unknown> | CallObj;
  if (typeof (candidate as CallObj).status_id === "string") {
    return candidate as CallObj;
  }
  for (const v of Object.values(candidate)) {
    if (v && typeof v === "object") return v as CallObj;
  }
  return null;
}

function classifyPause(ev: AgentEventStatus): AgentStatusAlias {
  if (ev.status === "LOCKED") return "bloqueado";
  if (ev.status === "LATE") return "atraso";
  // ABERTO — produtiva vs improdutiva. Prefere campo do servidor (isProductive),
  // fallback para heurística pelo nome (compatibilidade com mocks antigos).
  if (typeof ev.isProductive === "boolean") {
    return ev.isProductive ? "pausa_produtiva" : "pausa_improdutiva";
  }
  return IMPRODUCTIVE_NAME_REGEX.test(ev.name ?? "")
    ? "pausa_improdutiva"
    : "pausa_produtiva";
}

export interface DeriveAgentStatusInput {
  ext: string;
  panel: Pick<
    MonitoringPanelState,
    | "loggedExtensions"
    | "eventStatus"
    | "extensionsStatus"
    | "extensionsCalls"
    | "extensionsDnd"
    | "idlesAgents"
  >;
  idleEnabled: boolean;
  idleMinutes: number;
  /**
   * Sets opcionais memoizados pelo painel — quando fornecidos, evitam o
   * `Array.includes` (O(n)) por chamada. Caller que itera N agentes deve
   * sempre fornecer (vira O(1) por linha).
   */
  loggedSet?: Set<number>;
  dndSet?: Set<number>;
}

export interface DeriveAgentStatusResult {
  status: AgentStatusAlias;
  event?: AgentEventStatus;
  call?: CallObj;
  /** Apenas preenchido se status === "ocioso" (passou pelo threshold). */
  idleSeconds?: number;
}

export function deriveAgentStatus(
  input: DeriveAgentStatusInput,
): DeriveAgentStatusResult {
  const { ext, panel, idleEnabled, idleMinutes, loggedSet, dndSet } = input;
  const num = parseInt(ext);

  // 1. Offline — sem login, status não importa.
  // Array.isArray defende contra null/undefined antes do `initialize` WS.
  const isLogged = loggedSet
    ? loggedSet.has(num)
    : Array.isArray(panel.loggedExtensions)
      ? panel.loggedExtensions.includes(num)
      : false;
  if (!isLogged) {
    return { status: "offline" };
  }

  // 2. Call ativa — fonte canônica `extensionsCalls`. Vence DND porque o
  // backend ativa DND auto durante pausa/call em algumas configurações.
  // Espelha o legado: `{logged && calls && <ExtensionCalls />}`.
  const call = readFirstCall(panel.extensionsCalls[ext]);
  if (call) {
    if (call.status_id === "4") return { status: "originando", call };
    if (call.status_id === "5") return { status: "recebendo", call };
    if (call.status_id === "6") return { status: "emuso", call };
    return { status: "emuso", call };
  }

  // 3. Pausa — vence DND. Espelha legado:
  //    `{pause && !calls && <ExtensionPause />}` (pausa renderizada mesmo
  //    com DND ligado pelo backend; DND aparece só pelo ícone separado).
  const event = panel.eventStatus[num];
  if (event) {
    return { status: classifyPause(event), event };
  }

  // 4. Indisponível claro (DND manual ou device SIP unreachable)
  const isDnd = dndSet
    ? dndSet.has(num)
    : Array.isArray(panel.extensionsDnd)
      ? panel.extensionsDnd.includes(num)
      : false;
  const sipCode = (panel.extensionsStatus[ext] ?? "0") as ExtensionStatusCode;
  if (isDnd || sipCode === "4" || sipCode === "5") {
    return { status: "indisponivel" };
  }

  // 5. Fallback de chamada via SIP (caso extensionsCalls esteja vazio mas
  //    o device esteja em INUSE / BUSY / ONHOLD)
  if (sipCode === "1" || sipCode === "2" || sipCode === "3") {
    return { status: "emuso" };
  }

  // 5. Ocioso (só conta se switch ativo E idle ≥ threshold)
  const idleSec = panel.idlesAgents[ext];
  if (
    idleEnabled &&
    typeof idleSec === "number" &&
    idleSec >= idleMinutes * 60
  ) {
    return { status: "ocioso", idleSeconds: idleSec };
  }

  // 6. Disponível
  return { status: "disponivel" };
}
