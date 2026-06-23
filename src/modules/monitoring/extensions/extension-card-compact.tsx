/**
 * ExtensionCardCompact
 *
 * Card compacto vertical para grid denso de Ramais. Replica a cascata do
 * ez-call-front (`Extensions/Extension.js`):
 *
 *   call > status SIP > pausa do agente > offline
 *
 * O card inteiro é pintado com o bg/border/text do status (paleta v2 — mesma
 * dos paineis Agentes/Filas), permitindo varredura visual rápida em grids
 * densos (até 10 col em telas grandes).
 *
 * @module modules/monitoring/extensions/extension-card-compact
 */

"use client";

import { memo } from "react";
import { useLiveTick } from "../_shared/live-timer-context";
import { sec2time } from "../_shared/sec2time";
import { deriveCellState } from "../agents/agent-cell-derive";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/Tooltip";
import { dndReasonLabel } from "@/lib/monitoring/dnd-reasons";
import type { AgentEventStatus } from "@/types/monitoring";

interface ExtensionCardCompactProps {
  extension: string;
  name?: string;
  /** Código SIP do device (`extensions-status`). */
  statusCode: string;
  /** Objeto `extensionsCalls[ext]` (shape: `{uniqueid: callObj}` ou plano). */
  calls: unknown;
  /** Evento de pausa do agente vinculado ao ramal. */
  event?: AgentEventStatus;
  /** Segundos de ociosidade reportados pelo servidor. */
  idle?: number;
  /** Switch "Considerar ociosos" do FilterDrawer. */
  idleEnabled: boolean;
  /** Threshold em minutos — só conta como ocioso se idle ≥ idleMinutes*60. */
  idleMinutes: number;
  /** Ramal está em DND. */
  dnd?: boolean;
  /** Código cru do motivo de DND (ex.: "DIALER-TABULATION") para o tooltip. */
  dndReason?: string;
  /** Ramal está logado (`loggedExtensions`). */
  logged: boolean;
  /**
   * Tipo do ramal: 'agent' (operador callcenter) ou 'extension' (admin).
   * Extensões admin nunca aparecem em `loggedExtensions` — usar `!logged`
   * como sinal de offline para elas é falso positivo. O status real vem
   * apenas do `statusCode` (device SIP).
   */
  type: "agent" | "extension";
}

/**
 * Definição visual por status. `bg` cobre o card inteiro, `border` reforça
 * o contorno, `text` é a cor base do conteúdo (extensão + nome).
 *
 * Paleta segue a convenção v2:
 *  - emerald = disponível
 *  - rose    = em ligação (status 6) e bloqueado
 *  - sky     = recebendo (status 5)
 *  - amber   = originando (status 4) e em pausa
 *  - orange  = ocioso e atraso
 *  - slate   = indisponível (DND/SIP-4) e offline
 */
type StatusVisual = {
  label: string;
  bg: string;
  border: string;
  text: string;
  /** Cor secundária para tempo/linha inferior. */
  muted: string;
};

const STATUS_VISUALS: Record<string, StatusVisual> = {
  disponivel: {
    label: "Disponível",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
    border: "border-emerald-300 dark:border-emerald-800",
    text: "text-emerald-900 dark:text-emerald-200",
    muted: "text-emerald-700/80 dark:text-emerald-300/70",
  },
  emligacao: {
    label: "Em Ligação",
    bg: "bg-rose-50 dark:bg-rose-950/30",
    border: "border-rose-300 dark:border-rose-800",
    text: "text-rose-900 dark:text-rose-200",
    muted: "text-rose-700/80 dark:text-rose-300/70",
  },
  recebendo: {
    label: "Recebendo",
    bg: "bg-sky-50 dark:bg-sky-950/30",
    border: "border-sky-300 dark:border-sky-800",
    text: "text-sky-900 dark:text-sky-200",
    muted: "text-sky-700/80 dark:text-sky-300/70",
  },
  originando: {
    label: "Originando",
    bg: "bg-amber-50 dark:bg-amber-950/30",
    border: "border-amber-300 dark:border-amber-800",
    text: "text-amber-900 dark:text-amber-200",
    muted: "text-amber-700/80 dark:text-amber-300/70",
  },
  ocioso: {
    label: "Ocioso",
    bg: "bg-orange-50 dark:bg-orange-950/30",
    border: "border-orange-300 dark:border-orange-800",
    text: "text-orange-900 dark:text-orange-200",
    muted: "text-orange-700/80 dark:text-orange-300/70",
  },
  empausa: {
    label: "Em Pausa",
    bg: "bg-amber-100/70 dark:bg-amber-950/40",
    border: "border-amber-400 dark:border-amber-700",
    text: "text-amber-900 dark:text-amber-200",
    muted: "text-amber-800/80 dark:text-amber-300/70",
  },
  atraso: {
    label: "Atraso",
    bg: "bg-orange-100/70 dark:bg-orange-950/40",
    border: "border-orange-400 dark:border-orange-700",
    text: "text-orange-900 dark:text-orange-200",
    muted: "text-orange-800/80 dark:text-orange-300/70",
  },
  bloqueado: {
    label: "Bloqueado",
    bg: "bg-rose-100/70 dark:bg-rose-950/40",
    border: "border-rose-400 dark:border-rose-700",
    text: "text-rose-900 dark:text-rose-200",
    muted: "text-rose-800/80 dark:text-rose-300/70",
  },
  indisponivel: {
    label: "Indisponível",
    bg: "bg-slate-100 dark:bg-slate-900/50",
    border: "border-slate-300 dark:border-slate-700",
    text: "text-slate-700 dark:text-slate-300",
    muted: "text-slate-500 dark:text-slate-400",
  },
  emespera: {
    label: "Em espera",
    bg: "bg-violet-50 dark:bg-violet-950/30",
    border: "border-violet-300 dark:border-violet-800",
    text: "text-violet-900 dark:text-violet-200",
    muted: "text-violet-700/80 dark:text-violet-300/70",
  },
  offline: {
    label: "Offline",
    bg: "bg-muted/60",
    border: "border-border",
    text: "text-muted-foreground",
    muted: "text-muted-foreground/70",
  },
};

interface CallObj {
  status_id?: string;
}

function readCallStatusId(calls: unknown): string | null {
  if (!calls || typeof calls !== "object") return null;
  const candidate = calls as Record<string, unknown> | CallObj;
  if (typeof (candidate as CallObj).status_id === "string") {
    return (candidate as CallObj).status_id ?? null;
  }
  for (const v of Object.values(candidate)) {
    if (v && typeof v === "object" && typeof (v as CallObj).status_id === "string") {
      return (v as CallObj).status_id ?? null;
    }
  }
  return null;
}

/**
 * Cascata do ez-call-front:
 *   1) Não logado          → offline
 *   2) Em chamada          → call.status_id (4=originando, 5=recebendo, 6=emligacao)
 *   3) Pausa do agente     → ABERTO=empausa, LATE=atraso, LOCKED=bloqueado
 *   4) DND                 → indisponivel
 *   5) Status SIP do device
 *   6) Ocioso (se threshold atingido)
 *   7) Disponível
 */
function resolveStatusSlug(args: {
  type: "agent" | "extension";
  logged: boolean;
  callStatusId: string | null;
  event?: AgentEventStatus;
  dnd?: boolean;
  statusCode: string;
  cellMode: "call" | "pause" | "idle" | "none";
  /** Ociosidade qualificada: switch ativo E idle ≥ threshold. */
  isIdle: boolean;
}): keyof typeof STATUS_VISUALS {
  const { type, logged, callStatusId, event, dnd, statusCode, cellMode, isIdle } =
    args;

  // `logged` só é sinal de offline para agentes — extensões admin nunca
  // aparecem em `loggedExtensions` e devem ser avaliadas pelo statusCode.
  if (type === "agent" && !logged) return "offline";
  if (cellMode === "call") {
    if (callStatusId === "4") return "originando";
    if (callStatusId === "5") return "recebendo";
    return "emligacao";
  }
  if (cellMode === "pause" && event) {
    if (event.status === "LATE") return "atraso";
    if (event.status === "LOCKED") return "bloqueado";
    return "empausa";
  }
  if (dnd) return "indisponivel";
  // Status SIP do device — só relevante quando não há call/pause
  if (statusCode === "1") return "emligacao";
  if (statusCode === "8") return "recebendo";
  if (statusCode === "9") return "originando";
  if (statusCode === "16") return "emespera";
  if (statusCode === "4" || statusCode === "2") return "indisponivel";
  // Só classifica como "ocioso" quando o filtro "Considerar ociosos" está
  // ativo E o idle passou do threshold. Sem o gate, o card ignorava o limite
  // (mostrava "Ocioso" abaixo dos minutos configurados). Espelha Agentes/Filas.
  if (cellMode === "idle" && isIdle) return "ocioso";
  if (statusCode === "0") return "disponivel";
  return "indisponivel";
}

function ExtensionCardCompactImpl({
  extension,
  name,
  statusCode,
  calls,
  event,
  idle,
  idleEnabled,
  idleMinutes,
  dnd,
  dndReason,
  logged,
  type,
}: ExtensionCardCompactProps) {
  const nowMs = useLiveTick();
  const cell = deriveCellState({ calls, event, idle, logged, nowMs });
  const callStatusId = readCallStatusId(calls);

  // Ociosidade qualificada pelo filtro do painel (switch + threshold) — mesma
  // regra de deriveAgentStatus/deriveQueueMemberStatus.
  const isIdle =
    idleEnabled && typeof idle === "number" && idle >= idleMinutes * 60;

  const slug = resolveStatusSlug({
    type,
    logged,
    callStatusId,
    event,
    dnd,
    statusCode,
    cellMode: cell.mode,
    isIdle,
  });
  const visual = STATUS_VISUALS[slug];

  // Em pausa, o badge mostra o nome real da pausa (ex: "Almoço",
  // "Teste 1min (Produtiva)") em vez do slug genérico "ATRASO"/"PAUSA".
  // Espelha o `<ExtensionPause>` do legado e o padrão do painel de Filas.
  const isPause = cell.mode === "pause" && !!event;
  const badgeLabel = isPause && event?.name
    ? event.name
    : visual.label;

  // Rodapé: número (call) ou vazio. Nome da pausa não aparece aqui mais
  // — já é exibido no próprio badge.
  let bottomText = "";
  if (cell.mode === "call") bottomText = cell.number;

  // Tempo de ociosidade só aparece quando o ramal foi de fato classificado
  // como "ocioso" (slug). call/pause sempre mostram. Sem isso o contador de
  // ociosidade vazaria para ramais "Disponível" — deriveCellState ignora o
  // filtro. Espelha Agentes (agent-table) e Filas (queue-member-row).
  const showIdleTempo = cell.mode === "idle" && slug === "ocioso";
  const showTempo =
    cell.mode === "call" || cell.mode === "pause" || showIdleTempo;
  const tempo = showTempo ? sec2time(cell.seconds) : "—";

  return (
    <div
      className={cn(
        "rounded-lg border p-2.5 flex flex-col gap-1 transition-colors",
        visual.bg,
        visual.border,
      )}
    >
      <div className="flex items-baseline justify-between gap-1">
        <span className={cn("text-base font-bold font-mono leading-none", visual.text)}>
          {extension}
        </span>
        {dnd && (
          <Tooltip
            content={
              dndReason
                ? `Em DND — ${dndReasonLabel(dndReason, { fallbackToRaw: true })}`
                : "Em DND"
            }
          >
            <span className="text-[9px] font-semibold uppercase text-rose-600 dark:text-rose-400 cursor-default">
              DND
            </span>
          </Tooltip>
        )}
      </div>
      <span className={cn("text-[11px] truncate leading-tight", visual.text)} title={name}>
        {name ?? "—"}
      </span>
      <span
        className={cn(
          "text-[10px] font-semibold uppercase tracking-wide leading-none mt-0.5 truncate whitespace-nowrap",
          visual.text,
        )}
        // Tooltip nativo permite ver o nome completo da pausa em grids
        // densos onde o badge pode truncar.
        title={badgeLabel}
      >
        {badgeLabel}
      </span>
      <div
        className={cn(
          "flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums leading-tight",
          visual.muted,
        )}
      >
        <span>{tempo}</span>
        {bottomText && <span className="truncate">{bottomText}</span>}
      </div>
    </div>
  );
}

/**
 * Memo permite que apenas cards cujas slices mudaram re-renderizem em um
 * re-render do painel (ex: outro ramal mudou de estado). Em grids com
 * dezenas/centenas de ramais, evita reconciliation de todos os cards a cada
 * mensagem WS. O LiveTick context ainda dispara re-render por segundo, mas
 * só nos componentes que o consomem — o memo limita o blast radius.
 */
export const ExtensionCardCompact = memo(ExtensionCardCompactImpl);
