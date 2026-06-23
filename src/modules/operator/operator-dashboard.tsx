/**
 * OperatorDashboard
 *
 * Painel principal do operador/agente — exibe jornada, pausas, últimas chamadas e eventos.
 *
 * @module modules/operator/operator-dashboard
 */

"use client";

import { useEffect, useRef, useState } from "react";
import {
  Phone,
  Clock,
  PauseCircle,
  BookOpen,
  LogOut,
  User,
  ChevronDown,
  Sun,
  Moon,
  Bell,
  BellOff,
} from "lucide-react";
import EzCallLogo from "@/components/EzCallLogo";
import { useAgentAuth } from "@/hooks/use-agent-auth";
import { useAgentSocket } from "@/hooks/use-agent-socket";
import { useBrowserNotifications } from "@/hooks/use-browser-notifications";
import { useBreakReminders } from "@/hooks/use-break-reminders";
import { useLastCalls } from "@/hooks/use-operator";
import { useLastEvents } from "@/hooks/use-operator";
import { usePendingTabulations } from "@/hooks/use-dialer-calls";
import { useTheme } from "@/providers/ThemeProvider";
import { useDarkAurora } from "@/providers/DarkAuroraProvider";
import { PauseSelector } from "./pause-selector";
import { LoginTimer } from "./login-timer";
import { DeviceStateBadge } from "./device-state-badge";
import { WsStatusIndicator } from "./ws-status-indicator";
import { ScheduleDisplay } from "./schedule-display";
import { WorkJourneyChart } from "./work-journey-chart";
import { DailySummary } from "./daily-summary";
import { LastEvents } from "./last-events";
import { PhoneListDialog } from "./phone-list-dialog";
import { PageLockModal } from "./page-lock-modal";
import { EventLockModal } from "./event-lock-modal";
import { ProfileModal } from "./profile-modal";
import { OperatorCallsRail } from "./operator-calls-rail";
import { TabulationModal } from "./tabulation-modal";
import type { TabulationSource } from "./tabulation-modal";
import { DialerIncomingCard } from "./dialer-incoming-card";
import { Card } from "@/components/Card";
import { HelpTrigger } from "@/help/help-trigger";
import { Confirm } from "@/components/Dialog";
import Loading from "@/components/Loading";
import type {
  DialerAgentCall,
  DialerAgentScheduledCall,
  PendingTabulation,
} from "@/types/dialer";
import { operatorApi } from "@/lib/api/operator";
import { sec2time } from "@/lib/formatters";
import { toast } from "@/lib/toast";
import { mutate as globalMutate } from "swr";

export function OperatorDashboard() {
  const { user, mutate, logout } = useAgentAuth();
  const socket = useAgentSocket();
  const { theme, toggleTheme } = useTheme();
  // Skin Dark Aurora força o tema escuro → esconde o toggle de tema.
  const { enabled: darkAuroraEnabled } = useDarkAurora();
  const browserNotif = useBrowserNotifications();
  const [phoneListOpen, setPhoneListOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [agentMenuOpen, setAgentMenuOpen] = useState(false);
  // Chamada selecionada para tabular — abre o `TabulationModal`.
  const [tabulating, setTabulating] = useState<DialerAgentCall | null>(null);
  // Agendamento (callback) selecionado para tabular — mesmo modal, fonte callback.
  const [tabulatingScheduled, setTabulatingScheduled] =
    useState<DialerAgentScheduledCall | null>(null);
  const agentMenuRef = useRef<HTMLDivElement>(null);
  const { stats: callStats, callSecondsByHour } = useLastCalls();
  const { data: events } = useLastEvents();
  // Tabulação pendente do discador trava o agente: só pode tabular (regra de
  // negócio "o trabalho é tabular e nada mais"). Gateia pausa/logout/agendadas.
  const { count: pendingCount } = usePendingTabulations();
  const hasPending = pendingCount > 0;
  // Pede permissão de notificações nativas logo que o user entra no
  // dashboard — o gesto do "Entrar" do login ainda é recente o suficiente
  // para o browser aceitar o `requestPermission()` programático sem ignorar.
  // Só pede UMA vez por sessão: se já é granted/denied, não pede de novo.
  // Caso negue, o user pode reabilitar via dropdown ("Notificações
  // bloqueadas" → instruções) ou settings do browser.
  // Deps específicas (não o objeto `browserNotif`) — esse objeto muda a
  // cada render do hook, o que causaria o `useEffect` re-rodar e cancelar
  // o setTimeout antes do dialog ser disparado. Capturamos `requestPermission`
  // num ref para invocar sem entrar nas deps.
  const requestPermissionRef = useRef(browserNotif.requestPermission);
  useEffect(() => {
    requestPermissionRef.current = browserNotif.requestPermission;
  }, [browserNotif.requestPermission]);

  const notifPromptedRef = useRef(false);
  useEffect(() => {
    if (notifPromptedRef.current) return;
    if (!browserNotif.isSupported) return;
    if (browserNotif.permission !== "default") return;
    notifPromptedRef.current = true;
    // Pequeno delay (300ms) para garantir que o React terminou de pintar
    // o dashboard antes do dialog do browser interromper. Mantém o gesto
    // do login válido dentro da janela do `user activation`.
    const id = window.setTimeout(() => {
      requestPermissionRef.current().then((result) => {
        if (result === "granted") {
          toast("Notificações ativadas", "success");
        }
        // Se negar/ignorar, NÃO mostra toast — evita poluir a tela logo
        // no login. User pode tentar via dropdown depois.
      });
    }, 300);
    return () => window.clearTimeout(id);
  }, [browserNotif.isSupported, browserNotif.permission]);

  // Outside-click para fechar o dropdown do avatar.
  useEffect(() => {
    if (!agentMenuOpen) return;
    function handler(e: MouseEvent) {
      if (
        agentMenuRef.current &&
        !agentMenuRef.current.contains(e.target as Node)
      ) {
        setAgentMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [agentMenuOpen]);

  // Toasts programados para "Hora do café", "Hora do almoço", etc.
  // Espelha o `CronAlert` do legado, baseado em `user.breaks`.
  useBreakReminders(user?.breaks);

  if (!user) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loading />
      </div>
    );
  }

  // Estado de pausa vivo via WS (`socket.eventStatus`), com fallback para
  // o snapshot HTTP (`user.event_status`) na primeira renderização antes
  // do `initialize` chegar.
  const eventStatus = socket.eventStatus || user.event_status;

  // Fonte do modal de tabulação: agendamento (callback) tem precedência sobre a
  // chamada do discador (attempt clicado OU atendido ao vivo). Só uma por vez.
  const attemptCall = tabulating ?? socket.dialerAnsweredCall;
  const tabulationSource: TabulationSource | null = tabulatingScheduled
    ? { kind: "callback", scheduled: tabulatingScheduled }
    : attemptCall
      ? { kind: "attempt", call: attemptCall }
      : null;
  // `PageLockModal` (CPF+senha do agente) — pausa improdutiva aberta/late.
  // `EventLockModal` (unlock-request ao supervisor) — qualquer evento LOCKED.
  const showPageLock = socket.pageLocked;
  const showEventLock = socket.eventLocked;

  // Handler do Confirm de DND. Espelha o legado: chama remove-dnd, toast
  // do resultado, e dismiss do alerta no socket state.
  // Quando o backend retorna 422 (ex.: tabulação pendente em campanha ativa),
  // `result.error` carrega a mensagem do backend como string — exibe-a diretamente.
  const handleDisableDnd = async () => {
    const result = await operatorApi.removeDND();
    if (result.error) {
      toast(result.error || "Não foi possível desativar o DND. Tente novamente.", "error");
    } else {
      toast("DND desativado com sucesso.", "success");
    }
    socket.dismissDndAlert();
  };

  // Overview KPIs. `totalCalls`/`talkTime` vêm do agregado de chamadas;
  // `pauseTime` soma duração de todos os eventos PAUSA do dia (sem distinguir
  // LATE — esse sinal não vem do endpoint, é responsabilidade do badge no
  // PauseSelector).
  const totalCalls = callStats.totalCalls;
  const talkTime = callStats.totalBillsec;
  const pauseTime = events
    .filter((e) => e.alias === "PAUSA")
    .reduce((acc, e) => acc + (e.duration ?? 0), 0);

  return (
    <div className="min-h-screen bg-background">
      {/* Header bar */}
      <header className="sticky top-0 z-40 border-b border-border bg-card shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
          {/* Esquerda: logo + Tempo Logado + Status do softphone + WS status */}
          <div className="flex items-center gap-4">
            <EzCallLogo className="h-6 w-auto text-foreground" />
            <div className="h-6 w-px bg-border" aria-hidden />
            <LoginTimer loginTime={user.logintime} />
            <div className="h-6 w-px bg-border" aria-hidden />
            <DeviceStateBadge state={socket.deviceState} />
            <WsStatusIndicator status={socket.connectionStatus} />
          </div>

          {/* Direita: Minhas chamadas, Pausa, Lista Tel., bloco do agente */}
          <div className="flex items-center gap-3 flex-wrap">
            <PauseSelector
              eventStatus={eventStatus}
              projectId={user.project_id ?? String(user.project?.id ?? "")}
              onMutate={mutate}
              blocked={hasPending}
            />

            <button
              type="button"
              onClick={() => setPhoneListOpen(true)}
              title="Lista Telefônica"
              aria-label="Lista Telefônica"
              className="flex items-center justify-center w-9 h-9 rounded-lg border border-border text-foreground hover:bg-secondary transition-colors"
            >
              <BookOpen size={16} />
            </button>

            <HelpTrigger
              buttonSize="icon-sm"
              iconSize={16}
              className="border border-border text-foreground hover:bg-secondary"
            />

            {/* Bloco do agente: nome+projeto à esquerda, avatar+chevron à direita.
                Dropdown enxuto (Perfil/Tema/Sair) — info do agente NÃO duplica
                dentro dele. */}
            <div
              className="relative flex items-center gap-2"
              ref={agentMenuRef}
            >
              <div className="text-right leading-tight hidden sm:block">
                <p className="text-sm font-semibold text-foreground">
                  {user.name}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Ramal {user.extension} &bull; {user.project.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAgentMenuOpen((v) => !v)}
                aria-label="Menu do agente"
                className="flex items-center gap-1 pl-1 pr-1.5 py-1 rounded-full border border-border hover:bg-secondary transition-colors"
              >
                <span className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <ChevronDown size={14} className="text-muted-foreground" />
              </button>
              {agentMenuOpen && (
                <div className="absolute right-0 top-full mt-1 w-48 bg-card border border-border rounded-xl shadow-xl z-50 py-1 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setAgentMenuOpen(false);
                      setProfileOpen(true);
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm text-foreground hover:bg-secondary transition-colors flex items-center gap-2"
                  >
                    <User size={14} />
                    Meu Perfil
                  </button>
                  {!darkAuroraEnabled && (
                    <button
                      type="button"
                      onClick={() => toggleTheme()}
                      className="w-full text-left px-4 py-2.5 text-sm text-foreground hover:bg-secondary transition-colors flex items-center gap-2"
                    >
                      {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
                      Alterar tema
                    </button>
                  )}
                  {/* Opt-in das notificações nativas do navegador. Só aparece
                      quando o browser suporta. Texto e ação variam pelo estado
                      atual da permissão (default / granted / denied). */}
                  {browserNotif.isSupported && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (browserNotif.permission === "default") {
                          const result = await browserNotif.requestPermission();
                          if (result === "granted") {
                            toast("Notificações ativadas", "success");
                          } else if (result === "denied") {
                            toast(
                              "Notificações bloqueadas. Habilite nas configurações do navegador.",
                              "error",
                            );
                          }
                        } else if (browserNotif.permission === "denied") {
                          toast(
                            "Notificações bloqueadas. Habilite nas configurações do navegador para este site.",
                            "info",
                          );
                        } else {
                          // granted — informar como desativar
                          toast(
                            "Notificações ativas. Para desativar, use as configurações do navegador.",
                            "info",
                          );
                        }
                        setAgentMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-foreground hover:bg-secondary transition-colors flex items-center gap-2"
                    >
                      {browserNotif.permission === "granted" ? (
                        <Bell size={14} />
                      ) : (
                        <BellOff size={14} />
                      )}
                      {browserNotif.permission === "granted"
                        ? "Notificações ativas"
                        : browserNotif.permission === "denied"
                          ? "Notificações bloqueadas"
                          : "Ativar notificações"}
                    </button>
                  )}
                  <div className="h-px bg-border my-1" />
                  <button
                    type="button"
                    disabled={hasPending}
                    title={
                      hasPending
                        ? "Tabule a chamada pendente para liberar"
                        : undefined
                    }
                    onClick={() => {
                      if (hasPending) return;
                      setAgentMenuOpen(false);
                      logout();
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  >
                    <LogOut size={14} />
                    Sair
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main content — grid 70/30: esquerda = dashboard atual; rail = agir agora */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-6">
          {/* Schedule */}
          <Card variant="default">
            <ScheduleDisplay user={user} />
          </Card>

          {/* Overview row — Ligações hoje (qtd) · Tempo em ligação · Tempo em pausa */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card variant="info">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/30 flex items-center justify-center flex-shrink-0">
                  <Phone
                    size={20}
                    className="text-blue-600 dark:text-blue-400"
                  />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold">
                    Ligações hoje
                  </p>
                  <p className="text-2xl font-bold text-foreground font-mono">
                    {totalCalls}
                  </p>
                </div>
              </div>
            </Card>

            <Card variant="success">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/30 flex items-center justify-center flex-shrink-0">
                  <Clock
                    size={20}
                    className="text-emerald-600 dark:text-emerald-400"
                  />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold">
                    Tempo em ligação
                  </p>
                  <p className="text-2xl font-bold text-foreground font-mono">
                    {sec2time(talkTime)}
                  </p>
                </div>
              </div>
            </Card>

            <Card variant="warning">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/30 flex items-center justify-center flex-shrink-0">
                  <PauseCircle
                    size={20}
                    className="text-amber-600 dark:text-amber-400"
                  />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold">
                    Tempo em pausa
                  </p>
                  <p className="text-2xl font-bold text-foreground font-mono">
                    {sec2time(pauseTime)}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Journey Chart */}
          <Card title="Jornada de Trabalho">
            <WorkJourneyChart
              events={events}
              entryTime={user.breaks?.entry_time ?? "08:00"}
              exitTime={user.breaks?.exit_time ?? "18:00"}
              callSecondsByHour={callSecondsByHour}
            />
          </Card>

          {/* Resumo do dia — abas Recebidas/Originadas; KPIs em linha + AreaChart 100% */}
          <DailySummary />

          {/* Last Events */}
          <Card title="Últimos Eventos">
            <LastEvents />
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
          <OperatorCallsRail
            blocked={hasPending}
            onTabulateScheduled={(scheduled) =>
              setTabulatingScheduled(scheduled)
            }
            onTabulatePending={(p: PendingTabulation) =>
              setTabulating({
                attempt_id: p.attempt_id,
                lead_name: null,
                phone: p.phone ?? "",
                campaign_name: p.campaign_name,
              } as DialerAgentCall)
            }
          />
        </aside>
      </main>

      {/* Modal de tabulação — fonte attempt (chamada do discador) OU callback
          (agendamento clicado em "Agendadas"). Ao salvar, revalida ambas as
          listas do operador via matcher de chave SWR. */}
      <TabulationModal
        source={tabulationSource}
        onClose={() => {
          setTabulating(null);
          setTabulatingScheduled(null);
          socket.clearDialerAnsweredCall();
        }}
        onSaved={() => {
          setTabulating(null);
          setTabulatingScheduled(null);
          socket.clearDialerAnsweredCall();
          globalMutate(
            (key) =>
              typeof key === "string" &&
              (key.startsWith("/painel-agentes/dialer/my-calls") ||
                key.startsWith("/painel-agentes/dialer/my-scheduled") ||
                key.startsWith("/painel-agentes/dialer/pending-tabulations") ||
                key.startsWith("/painel-agentes/calls/today")),
            undefined,
            { revalidate: true },
          );
        }}
      />
      {/* Card de chamada entrante do discador (Etapa 1 — toque). Fixo no canto;
          some no atendimento (vira modal) ou no cancelamento. Se outro `ringing`
          chegar com o modal aberto, o card fica sob o overlay do Dialog
          (z-50 < z-60) — fallback seguro. */}
      <DialerIncomingCard call={socket.dialerRingingCall} />

      {/* Phone list dialog */}
      <PhoneListDialog
        open={phoneListOpen}
        onClose={() => setPhoneListOpen(false)}
      />

      {/* Profile modal — trocar nome/senha. Espelha o legado FormProfile. */}
      <ProfileModal
        open={profileOpen}
        onOpenChange={setProfileOpen}
        currentName={user.name}
        onSaved={mutate}
      />

      {/* Lock modals — `eventLate` faz o PageLockModal trocar o visual
          para alerta laranja (espelha o legado). LOCKED não passa por aqui;
          vai pelo EventLockModal abaixo. */}
      {showPageLock && eventStatus && (
        <PageLockModal
          eventTime={eventStatus.eventTime}
          eventName={eventStatus.name}
          eventLate={socket.eventLate}
          // Limites só vêm pelo WS (`socket.eventStatus`). O fallback HTTP
          // (`user.event_status`) tem shape antigo sem esses campos — nesse
          // caso o modal renderiza sem o painel de countdowns (graceful).
          pauseLimit={
            socket.eventStatus ? socket.eventStatus.pauseLimit : undefined
          }
          totalLimit={
            socket.eventStatus ? socket.eventStatus.totalLimit : undefined
          }
          onUnlockSuccess={mutate}
        />
      )}

      {showEventLock && eventStatus && (
        <EventLockModal
          eventName={eventStatus.name}
          eventDelay={eventStatus.eventTime}
          onUnlockSuccess={mutate}
        />
      )}

      {/* Confirm de DND — disparado quando WS manda `dnd-call-hangup`.
          Operador estava com DND ativo e perdeu uma chamada. */}
      <Confirm
        open={socket.dndAlert}
        onClose={() => socket.dismissDndAlert()}
        onConfirm={handleDisableDnd}
        title="DND está ativo"
        message="Você está com a função DND ativa e não pode receber chamadas. Deseja desativar agora?"
        confirmText="Desativar DND"
        cancelText="Cancelar"
      />
    </div>
  );
}
