/**
 * AgentProfileSheet
 *
 * SlideOver lateral com detalhes do agente + ações de supervisor.
 *
 * Espelha o `AgentProfile` do ez-call-front (Monitoramento/Agents/AgentProfile.js)
 * mantendo os componentes/tokens catalogados do v2:
 *
 *  - Avatar grande com `StatusBullet` no canto (logado/indisponível/offline)
 *  - Card "Ações do Operador" com 5 botões horizontais (Desbloquear,
 *    Forçar volta da pausa, Forçar logout, Desligar chamada, Escutar)
 *    cada um com Tooltip e regra de enabled
 *  - Banner informativo amarelo sobre delay
 *  - Card "Informações" (Projeto + Turno)
 *  - Card "Status Atual" com blocos condicionais espelhando a cascata da
 *    tabela (Chamada | Pausa | Status do Ramal | Tempo de Ociosidade)
 *  - DND como Switch interativo (com Confirm antes de aplicar)
 *
 * @module modules/monitoring/agents/agent-profile-sheet
 */

"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Ear,
  Headphones,
  Info,
  LogOut,
  PhoneOff,
  PlayCircle,
  Unlock,
} from "lucide-react";
import type { AgentEventStatus, AgentStatusAlias } from "@/types/monitoring";
import type { ActionPatch } from "@/hooks/use-monitoring";
import { Avatar, Button, Dropdown } from "@/components";
import { Confirm } from "@/components/Dialog";
import SlideOver from "@/components/SlideOver";
import { Switch } from "@/components/Form/Fields/Switch";
import { Tooltip } from "@/components/Tooltip";
import { dndReasonLabel } from "@/lib/monitoring/dnd-reasons";
import { monitoringApi } from "@/lib/api/monitoring";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { AgentStatusBadge } from "./agent-status-badge";
import { UnlockModal } from "./unlock-modal";
import { LiveTimer } from "../_shared/live-timer";
import { StatusBullet } from "../_shared/status-bullet";
import { sec2time } from "../_shared/sec2time";

interface CallInfo {
  status_id?: string;
  calleridnum?: string;
  duration?: number;
  /** Nome do canal Asterisk (ex: "SIP/1000-00000c1a") — usado no hangup. */
  channel?: string;
}

export interface AgentProfileData {
  extension: string;
  /**
   * PK da tabela `agents` no backend (NÃO confundir com `extension`).
   * Necessário para `unpause/logout/unlock` que recebem `agent_id`.
   * Pode vir do `event.agentId` (quando em pausa) ou de `agentsActive[ext].id`.
   */
  agentId?: number;
  name: string;
  project_name?: string;
  shift?: string;
  email?: string;
  status: AgentStatusAlias;
  event?: AgentEventStatus;
  logged: boolean;
  dnd: boolean;
  /** Código cru do motivo de DND (ex.: "DIALER-TABULATION") para exibir o label. */
  dndReason?: string;
  /** Segundos de ociosidade (já filtrado pelo switch idleEnabled). */
  idleSeconds?: number;
  /** Threshold em minutos (para o tooltip de ajuda). */
  idleMinutes: number;
  /** First call object (se houver). */
  call?: CallInfo;
  /** Solicitação de desbloqueio pendente. */
  unlockRequest?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  agent: AgentProfileData | null;
  /**
   * Chamado após o 200 de uma ação, com o patch otimista a aplicar no estado
   * do hook (switch/listagem atualizam na hora). O painel fia ao seu hook.
   */
  onActionApplied?: (patch: ActionPatch) => void;
}

type ActionKind =
  | "logout"
  | "unpause"
  | "unlock"
  | "hangup"
  | "toggleDnd"
  | "waiveTabulation";

interface PendingAction {
  title: string;
  message: string;
  kind: ActionKind;
  variant?: "danger" | "default";
}

export function AgentProfileSheet({
  open,
  onClose,
  agent,
  onActionApplied,
}: Props) {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  // Unlock tem fluxo próprio: modal pede motivo (mín. 20 chars) por
  // requisito de auditoria. Não passa pelo Confirm genérico.
  const [unlockOpen, setUnlockOpen] = useState(false);

  // Reseta o Confirm quando o sheet fecha OU quando muda de agente. Sem isso,
  // o Confirm fica preso e a próxima confirmação executaria a ação no agente
  // errado (carregado depois).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset ao trocar de agente/fechar sheet (sync com props externas)
    setPendingAction(null);
  }, [agent?.extension, open]);

  if (!agent) {
    return (
      <SlideOver isOpen={open} onClose={onClose} title="Agente" width="md">
        <div className="text-sm text-muted-foreground">
          Nenhum agente selecionado.
        </div>
      </SlideOver>
    );
  }

  const isLocked = agent.event?.status === "LOCKED";
  const hasEvent = !!agent.event;
  const hasCall = !!agent.call;
  const isIndisponivel = agent.status === "indisponivel";
  const isOffline = agent.status === "offline";

  // Indicador do avatar (logado/indisponível/offline)
  const bulletState: { tone: "green" | "red" | "orange"; label: string } =
    isOffline
      ? { tone: "red", label: "Offline" }
      : isIndisponivel
        ? { tone: "orange", label: "Indisponível" }
        : { tone: "green", label: "Online" };

  // DND imposto por tabulação pendente do discador → habilita o "Dispensar"
  // (escape do supervisor para o bloqueio "só pode tabular" do operador).
  const isDialerTabulationDnd =
    !!agent.dnd &&
    (agent.dndReason || "").toUpperCase().includes("DIALER-TABULATION");

  // Regras de enabled (espelham ez-call-front:386-417)
  const canRemoveBlock = isLocked;
  const canRemovePause = hasEvent && !isLocked;
  const canLogout = agent.logged && !hasEvent && !hasCall;
  const canHangup = hasCall;
  const canListen = hasCall;

  async function doAction(kind: ActionKind) {
    if (!agent) return;
    const ext = Number(agent.extension);
    // `agent_id` no backend é a PK da tabela `agents` (NÃO a extension).
    // Vem do `event.agentId` ou do `agentsActive[ext].id`.
    const agentIdStr = agent.agentId != null ? String(agent.agentId) : null;
    try {
      let res;
      if (kind === "logout") {
        if (!agentIdStr) {
          toast("Agente sem ID associado.", "error");
          return;
        }
        res = await monitoringApi.logout({ agent_id: agentIdStr });
      } else if (kind === "unpause") {
        if (!agentIdStr) {
          toast("Agente sem ID associado.", "error");
          return;
        }
        res = await monitoringApi.unpause({ agent_id: agentIdStr });
      } else if (kind === "hangup") {
        // Canal real do Asterisk (ex: "SIP/1000-00000c1a") — vem do
        // `extensionsCalls[ext].channel`. Sem ele, AMI retorna "Channel
        // not found" silenciosamente.
        const channel = agent.call?.channel;
        if (!channel) {
          toast("Sem canal de chamada para encerrar.", "error");
          return;
        }
        res = await monitoringApi.hangup({ channel });
      } else if (kind === "toggleDnd") {
        res = await monitoringApi.toggleDnd({ extension: agent.extension });
      } else if (kind === "waiveTabulation") {
        res = await monitoringApi.waiveTabulation({ extension: agent.extension });
      }
      // `unlock` agora é tratado pelo UnlockModal (motivo obrigatório,
      // mínimo 20 caracteres por requisito de auditoria — tabela `unlocks`).
      if (res?.error) {
        toast(res.error, "error");
      } else {
        if (kind === "toggleDnd" && res?.data) {
          onActionApplied?.({
            type: "dnd",
            ext,
            dnd: res.data.dnd,
            reason: res.data.reason,
          });
        } else if (kind === "unpause") {
          onActionApplied?.({ type: "unpause", ext });
        } else if (kind === "logout") {
          onActionApplied?.({ type: "logout", ext });
        } else if (kind === "hangup") {
          onActionApplied?.({ type: "hangup", ext });
        } else if (kind === "waiveTabulation") {
          // Dispensou → backend removeu o DND DIALER-TABULATION; reflete na hora.
          onActionApplied?.({ type: "dnd", ext, dnd: false, reason: null });
        }
        toast("Ação executada", "success");
      }
    } catch {
      toast("Erro ao executar ação", "error");
    }
  }

  function handleConfirm() {
    if (!pendingAction) return;
    const kind = pendingAction.kind;
    setPendingAction(null);
    void doAction(kind);
  }

  return (
    <>
      <SlideOver
        isOpen={open}
        onClose={onClose}
        title="Agente"
        width="md"
        // Dialogs/Confirms filhos AGORA são detectados automaticamente
        // pelo SlideOver via `useHasOpenDialog`. Esta prop fica reservada
        // para casos que NÃO são modal (ex.: form com unsaved changes).
        preventDismiss={false}
      >
        <div className="space-y-6">
          {/* Avatar + nome */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar size="xl" alt={agent.name} />
              <div className="absolute -bottom-1 -right-1 ring-2 ring-card rounded-full">
                <StatusBullet
                  active
                  tone={bulletState.tone}
                  activeLabel={bulletState.label}
                  inactiveLabel={bulletState.label}
                />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-xl font-bold text-foreground truncate">
                {agent.name}
              </h3>
              <div className="text-sm text-muted-foreground">
                Ramal:{" "}
                <span className="font-medium text-foreground">
                  {agent.extension}
                </span>
              </div>
              <div className="mt-2">
                <AgentStatusBadge status={agent.status} />
              </div>
            </div>
          </div>

          {/* Alerta de desbloqueio */}
          {agent.unlockRequest && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30 p-3">
              <div className="flex items-center gap-2 text-sm text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Solicitação de desbloqueio pendente</span>
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={() => setUnlockOpen(true)}
              >
                Desbloquear
              </Button>
            </div>
          )}

          {/* Ações do operador */}
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="bg-muted/60 px-3 py-2 border-b border-border">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground text-center">
                Ações do Operador
              </p>
            </div>
            <div className="p-3 flex flex-wrap justify-center gap-2">
              <ActionIconButton
                tooltip="Remover bloqueio"
                icon={<Unlock className="w-4 h-4" />}
                disabled={!canRemoveBlock}
                onClick={() => setUnlockOpen(true)}
              />
              <ActionIconButton
                tooltip="Remover pausa"
                icon={<PlayCircle className="w-4 h-4" />}
                disabled={!canRemovePause}
                onClick={() =>
                  setPendingAction({
                    title: "Forçar volta da pausa",
                    message: `Tem certeza que deseja encerrar a pausa de ${agent.name}?`,
                    kind: "unpause",
                  })
                }
              />
              <ActionIconButton
                tooltip="Deslogar operador"
                icon={<LogOut className="w-4 h-4" />}
                disabled={!canLogout}
                onClick={() =>
                  setPendingAction({
                    title: "Forçar logout",
                    message: `Desconectar ${agent.name} do sistema?`,
                    kind: "logout",
                    variant: "danger",
                  })
                }
              />
              <ActionIconButton
                tooltip="Desligar chamada"
                icon={<PhoneOff className="w-4 h-4" />}
                disabled={!canHangup}
                onClick={() =>
                  setPendingAction({
                    title: "Desligar chamada",
                    message: `Encerrar a chamada atual de ${agent.name}?`,
                    kind: "hangup",
                    variant: "danger",
                  })
                }
              />
              <ListenButton
                extension={agent.extension}
                disabled={!canListen}
              />
            </div>
          </div>

          {/* Banner informativo */}
          <div className="flex items-center gap-2 rounded-lg bg-muted/50 border border-border p-3 text-xs text-muted-foreground">
            <Info className="w-4 h-4 shrink-0" />
            <span>As atualizações podem demorar alguns segundos.</span>
          </div>

          {/* Card de Informações (Projeto + Turno) */}
          {(agent.project_name || agent.shift) && (
            <div className="rounded-lg border border-border bg-card p-4 space-y-3">
              {agent.project_name && (
                <div className="pb-3 border-b border-border last:border-b-0 last:pb-0">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                    Projeto
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {agent.project_name}
                  </p>
                </div>
              )}
              {agent.shift && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                    Turno
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {agent.shift}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Card de Status Atual com blocos condicionais */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            {/* DND como Switch interativo */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">
                  DND
                </p>
                <p className="text-xs text-muted-foreground/80">
                  {agent.dnd
                    ? agent.dndReason
                      ? `${dndReasonLabel(agent.dndReason, {
                          fallbackToRaw: true,
                        })} - (Ativado)`
                      : "Ativado"
                    : "Desativado"}
                </p>
              </div>
              <Switch
                name="profile-dnd"
                checked={agent.dnd}
                onCheckedChange={() =>
                  setPendingAction({
                    title: agent.dnd ? "Desativar DND" : "Ativar DND",
                    message: agent.dnd
                      ? `Permitir que ${agent.name} volte a receber chamadas?`
                      : `Bloquear ${agent.name} para não receber novas chamadas?`,
                    kind: "toggleDnd",
                  })
                }
                forceStandalone
                controlled
              />
            </div>

            {/* Dispensar tabulação pendente — escape do supervisor quando o
                agente está travado em DND DIALER-TABULATION (só pode tabular). */}
            {isDialerTabulationDnd && (
              <div className="pt-3 border-t border-border">
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                  Tabulação pendente
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setPendingAction({
                      title: "Dispensar tabulação pendente",
                      message: `Dispensar a tabulação pendente de ${agent.name} e liberar o agente? O atendimento ficará registrado como dispensado (sem desfecho).`,
                      kind: "waiveTabulation",
                      variant: "default",
                    })
                  }
                >
                  Dispensar tabulação pendente
                </Button>
              </div>
            )}

            {/* Bloco "Chamada" — quando há call */}
            {hasCall && agent.call && (
              <div className="pt-3 border-t border-border">
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                  Chamada
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-mono text-foreground">
                    {agent.call.calleridnum ?? "—"}
                  </span>
                  <span className="text-sm font-mono tabular-nums text-muted-foreground">
                    {sec2time(agent.call.duration ?? 0)}
                  </span>
                </div>
              </div>
            )}

            {/* Bloco "Evento" — quando há pausa */}
            {hasEvent && agent.event && !hasCall && (
              <div className="pt-3 border-t border-border">
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                  Evento
                </p>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    {agent.event.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Iniciado: <LiveTimer startedAt={agent.event.start} /> atrás
                  </p>
                  {agent.event.eventLimit > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Limite: {Math.floor(agent.event.eventLimit / 60)}min
                      {agent.event.delay > 0 && (
                        <span className="text-red-600 dark:text-red-400 ml-2">
                          · Excedeu em {Math.floor(agent.event.delay / 60)}min
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Bloco "Status do Ramal" — quando não há call nem evento */}
            {!hasCall && !hasEvent && (
              <div className="pt-3 border-t border-border">
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                  Status do Ramal
                </p>
                <AgentStatusBadge status={agent.status} />
              </div>
            )}

            {/* Bloco "Tempo de Ociosidade" — só se status === ocioso */}
            {agent.status === "ocioso" &&
              typeof agent.idleSeconds === "number" && (
                <div className="pt-3 border-t border-border">
                  <div className="flex items-center gap-1.5 mb-1">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Tempo de ociosidade
                    </p>
                    <Tooltip
                      content={`Tempo desde a última atividade do agente (login, pausa ou chamada). Limite mínimo: ${agent.idleMinutes} minutos.`}
                    >
                      <Info className="w-3 h-3 text-muted-foreground cursor-help" />
                    </Tooltip>
                  </div>
                  <p className="text-lg font-semibold tabular-nums text-foreground">
                    {sec2time(agent.idleSeconds)}
                  </p>
                </div>
              )}
          </div>
        </div>
      </SlideOver>

      {pendingAction && (
        <Confirm
          open={true}
          onClose={() => setPendingAction(null)}
          onConfirm={handleConfirm}
          title={pendingAction.title}
          message={pendingAction.message}
          confirmText="Confirmar"
          cancelText="Cancelar"
          variant={pendingAction.variant ?? "danger"}
        />
      )}

      {agent?.agentId != null && (
        <UnlockModal
          open={unlockOpen}
          onOpenChange={setUnlockOpen}
          agentId={String(agent.agentId)}
          onUnlocked={() =>
            onActionApplied?.({ type: "unlock", ext: Number(agent.extension) })
          }
        />
      )}
    </>
  );
}

/**
 * Botão de ação icon-only com tooltip. Mantém o padrão visual do ez-call-front
 * (MiniButtonLoading) usando o `Button` catalogado do v2.
 */
function ActionIconButton({
  tooltip,
  icon,
  disabled,
  onClick,
}: {
  tooltip: string;
  icon: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  // Tooltip não dispara em elementos disabled — por isso o wrapper
  return (
    <Tooltip content={disabled ? `${tooltip} (indisponível)` : tooltip}>
      <span className={cn(disabled && "cursor-not-allowed")}>
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          disabled={disabled}
          onClick={onClick}
          aria-label={tooltip}
        >
          {icon}
        </Button>
      </span>
    </Tooltip>
  );
}

/**
 * Códigos de feature (ChanSpy) do Asterisk para supervisão de chamada.
 * Espelham o ez-call-front legado e acionam o softphone via URI `sip:`.
 */
const LISTEN_FEATURE_CODE = "*6848498"; // Escutar — espião silencioso
const WHISPER_FEATURE_CODE = "*8489485"; // Sussurro — fala só com o agente

/**
 * Botão de supervisão "Escutar / Sussurro" (split button).
 *
 * O botão principal escuta a chamada (ChanSpy silencioso); o chevron abre um
 * dropdown com "Sussurro" (ChanSpy que fala só com o agente). Ambos acionam o
 * softphone via `window.open("sip:<código><ramal>", "_self")` — `sip:` é
 * entregue ao handler de protocolo do SO, então a página não navega.
 */
function ListenButton({
  extension,
  disabled,
}: {
  extension: string;
  disabled?: boolean;
}) {
  const spy = (code: string) => {
    window.open(`sip:${code}${extension}`, "_self");
  };

  return (
    <div className="inline-flex">
      <Tooltip
        content={disabled ? "Escutar chamada (indisponível)" : "Escutar chamada"}
      >
        <span className={cn(disabled && "cursor-not-allowed")}>
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            disabled={disabled}
            onClick={() => spy(LISTEN_FEATURE_CODE)}
            aria-label="Escutar chamada"
            className="rounded-r-none border-r border-border"
          >
            <Headphones className="w-4 h-4" />
          </Button>
        </span>
      </Tooltip>
      <Dropdown
        align="end"
        trigger={
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            disabled={disabled}
            aria-label="Mais opções de escuta"
            className="rounded-l-none w-6 px-0"
          >
            <ChevronDown className="w-3 h-3" />
          </Button>
        }
        items={[
          {
            type: "item",
            icon: Ear,
            label: "Sussurro",
            onClick: () => spy(WHISPER_FEATURE_CODE),
          },
        ]}
      />
    </div>
  );
}
