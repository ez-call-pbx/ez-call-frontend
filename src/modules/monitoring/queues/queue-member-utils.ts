/**
 * queue-member-utils
 *
 * Deriva o status de um member de fila — cascata **device-first**
 * espelhando `parseStatusObject` + `extensionStatusInfo` do
 * ez-call-front (`src/constants.js`).
 *
 * **Diferença fundamental para `deriveAgentStatus`**: members de fila
 * NÃO usam o gate `!loggedExtensions.has(ext) → offline`. O conceito
 * de "logado" não se aplica nesse contexto — o status vem do device
 * SIP, da call ativa ou do evento de pausa. Confirmado no legado
 * (`Queues/index.js` não lê `loggedExtensions`).
 *
 * Cascata:
 *  1. Call ativa em `queueExtensionsCalls[ext]` → `status_id` (4/5/6)
 *  2. Pausa em `eventStatus[extNum]` → ABERTO/LATE/LOCKED
 *  3. sipCode em `queueExtensionStatus[queue][ext]` → extensionStatusInfo
 *  4. DND ativo → indisponivel
 *  5. Fallback → indisponivel
 *
 * @module modules/monitoring/queues/queue-member-utils
 */

import type {
  AgentEventStatus,
  AgentStatusAlias,
} from "@/types/monitoring";

interface CallObj {
  status_id?: string;
  calleridnum?: string;
  duration?: number;
  incoming?: boolean;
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

/**
 * Mapa `extension_status[queue][ext]` → slug.
 *
 * Códigos do **QueueMemberStatus do Asterisk** (eventos AMI `QueueMember`).
 * Diferentes dos códigos PJSIP ExtensionStatus:
 *
 *   1 = AST_DEVICE_NOT_INUSE  → disponível
 *   2 = AST_DEVICE_INUSE      → em uso (em chamada)
 *   3 = AST_DEVICE_BUSY       → ocupado
 *   4 = AST_DEVICE_INVALID    → indisponível (member inválido)
 *   5 = AST_DEVICE_UNAVAILABLE → indisponível
 *   6 = AST_DEVICE_RINGING    → tocando
 *   7 = AST_DEVICE_RINGINUSE  → tocando enquanto em call
 *   8 = AST_DEVICE_ONHOLD     → em espera
 *
 * Quando há call ativa em `queueExtensionsCalls[ext]`, a call **sobrescreve**
 * esse mapa (cascata `call > pause > sipCode`). Espelha o `<ExtensionCalls>`
 * do legado que renderiza com base em `hasCalls`.
 */
const SIP_CODE_TO_SLUG: Record<number, AgentStatusAlias> = {
  1: "disponivel",
  2: "emuso",
  3: "emuso", // BUSY tratado como emuso (mesmo agrupamento do legado)
  4: "indisponivel",
  5: "indisponivel",
  6: "recebendo",
  7: "emuso", // ringing in use
  8: "emuso", // onhold
};

const IMPRODUCTIVE_NAME_REGEX = /almo[çc]o|banheiro|particular|t[ée]cnico/i;

function classifyPause(ev: AgentEventStatus): AgentStatusAlias {
  if (ev.status === "LOCKED") return "bloqueado";
  if (ev.status === "LATE") return "atraso";
  // ABERTO
  if (typeof ev.isProductive === "boolean") {
    return ev.isProductive ? "pausa_produtiva" : "pausa_improdutiva";
  }
  return IMPRODUCTIVE_NAME_REGEX.test(ev.name ?? "")
    ? "pausa_improdutiva"
    : "pausa_produtiva";
}

export interface DeriveQueueMemberStatusInput {
  ext: string;
  /** `queueExtensionStatus[queueId]` — mapa ramal → sipCode. */
  queueExtensionStatusForQueue: Record<string, number> | undefined;
  /** `queueExtensionsCalls` — mapa ramal → call obj (do WS /queues). */
  queueExtensionsCalls: Record<string, unknown>;
  /** Eventos de pausa por ramal num (do WS /queues). */
  eventStatus: Record<number, AgentEventStatus>;
  /** Set de ramais em DND (do WS /queues). */
  dndSet: Set<number>;
  /** Switch "Considerar ociosos" do FilterDrawer. */
  idleEnabled: boolean;
  /** Threshold em minutos (default 3) — só conta como ocioso se >= threshold. */
  idleMinutes: number;
  /** `idlesAgents[ext]` — segundos de ociosidade reportados pelo WS. */
  idleSeconds: number | undefined;
}

export interface DeriveQueueMemberStatusResult {
  status: AgentStatusAlias;
  event?: AgentEventStatus;
  call?: CallObj;
  /** Segundos de ociosidade — só preenchido quando status === "ocioso". */
  idleSeconds?: number;
}

export function deriveQueueMemberStatus(
  input: DeriveQueueMemberStatusInput,
): DeriveQueueMemberStatusResult {
  const {
    ext,
    queueExtensionStatusForQueue,
    queueExtensionsCalls,
    eventStatus,
    dndSet,
    idleEnabled,
    idleMinutes,
    idleSeconds,
  } = input;
  const num = parseInt(ext, 10);

  // 1. Call ativa prevalece — callStatusInfo (4/5/6)
  const call = readFirstCall(queueExtensionsCalls[ext]);
  if (call) {
    if (call.status_id === "4") return { status: "originando", call };
    if (call.status_id === "5") return { status: "recebendo", call };
    if (call.status_id === "6") return { status: "emuso", call };
    return { status: "emuso", call };
  }

  // 2. Pausa
  const event = eventStatus[num];
  if (event) {
    return { status: classifyPause(event), event };
  }

  // 3. Indisponível claro (sipCode 4/5 ou DND)
  const sipCode = queueExtensionStatusForQueue?.[ext];
  if (sipCode === 4 || sipCode === 5 || dndSet.has(num)) {
    return { status: "indisponivel" };
  }

  // 4. Ocioso — só se o switch "Considerar ociosos" estiver ON, idle
  // reportado pelo WS e ≥ threshold. **Guard extra**: o sipCode precisa
  // ser 1 (NOT_INUSE / disponível) — se o ramal está em qualquer outro
  // estado (INUSE, RINGING, ONHOLD, etc.), idle stale do backend não
  // sobrescreve o status real. Garante que mudança de SIP estado tira
  // o member de "Ocioso" automaticamente mesmo se o backend não zerar
  // o idle imediatamente.
  if (
    idleEnabled &&
    typeof idleSeconds === "number" &&
    idleSeconds >= idleMinutes * 60 &&
    sipCode === 1
  ) {
    return { status: "ocioso", idleSeconds };
  }

  // 5. sipCode do device — extensionStatusInfo (QueueMemberStatus do Asterisk)
  if (typeof sipCode === "number") {
    const slug = SIP_CODE_TO_SLUG[sipCode];
    if (slug) return { status: slug };
  }

  // 6. Sem informação — indisponível
  return { status: "indisponivel" };
}
