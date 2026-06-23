/**
 * useAgentSocket
 *
 * Hook do painel do operador — conecta no `${WS_AGENT_URL}/` (container
 * `ez-call-agent-ws`) e expõe estado vivo do agente (deviceState, pausa
 * atual, locks). Espelha o `AgentLayout/index.js` do legado, reaproveitando
 * o `useReconnectingWebSocket` (backoff + jitter + reconnect-on-online +
 * toast de reconexão).
 *
 * Auth: o handshake usa o cookie HTTP `EZCALL` (sessão Redis no backend).
 * Como o WS roda no mesmo domínio que o browser, o cookie viaja automático
 * no upgrade — não precisamos de Bearer.
 *
 * Subjects tratados:
 *   initialize, event-status, pause-start, pause-end,
 *   agent-login-locked, agent-login-unlocked,
 *   agent-pause-locked, agent-pause-unlocked,
 *   agent-logout, device-state-change,
 *   notification, notification-call, dialer-call, dnd-call-hangup,
 *   duplicate-login, reload, error
 *
 * @module hooks/use-agent-socket
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { WS_AGENT_URL } from "@/environments";
import { toast, toastCallNotification, dismissToast } from "@/lib/toast";
import { useAgentAuth } from "./use-agent-auth";
import { useBrowserNotifications } from "./use-browser-notifications";
import { useReconnectingWebSocket } from "./use-reconnecting-ws";
import type { ConnectionStatus } from "./use-reconnecting-ws";
import { isPresentationActive } from "@/lib/presentation/gate";
import type {
  DialerAgentCall,
  DialerCallContent,
  DialerRingingCall,
} from "@/types/dialer";

export type AgentDeviceState =
  | "NOT_INUSE"
  | "INUSE"
  | "BUSY"
  | "RINGING"
  | "UNAVAILABLE"
  | "ONHOLD"
  | "INVALID";

export interface AgentSocketEventStatus {
  name: string;
  status: "ABERTO" | "LATE" | "LOCKED" | "PRODUTIVO";
  eventTime: number;
  delay?: number;
  isLogin: boolean;
  /**
   * `true` quando a pausa é classificada como produtiva (Reunião, Treinamento,
   * etc) — operador continua trabalhando, nenhum modal trava a tela.
   * Vem do backend em `event-status`. Espelha a regra do legado.
   */
  isProductive?: boolean;
  /**
   * Tempo (em segundos) ANTES do evento virar LATE — i.e. `pause.limit * 60`.
   * Backend envia esse valor no campo `eventLate` (nome confuso do contrato).
   * Usado para "Restante até atraso" no countdown.
   */
  pauseLimit?: number;
  /**
   * Tempo TOTAL (em segundos) ANTES do evento virar LOCKED — i.e.
   * `(pause.limit + pause.tolerance) * 60`. Backend envia em `eventLimit`.
   * Usado para "Restante até bloqueio".
   */
  totalLimit?: number;
}

export interface AgentSocketState {
  connectionStatus: ConnectionStatus;
  deviceState: AgentDeviceState;
  /** `false` quando não há pausa ativa (igual ao legado). */
  eventStatus: AgentSocketEventStatus | false;
  /**
   * `true` quando o backend manda `dnd-call-hangup` — operador estava com
   * DND ativo e perdeu uma chamada. Consumidor deve mostrar Confirm pra
   * desativar e chamar `dismissDndAlert()` após resolver.
   */
  dndAlert: boolean;
  /** Função para dispensar o `dndAlert` (chamada após confirm/cancelar). */
  dismissDndAlert: () => void;
  /**
   * Tela bloqueada — pausa improdutiva ABERTA/LATE (qualquer tempo). Modal
   * exige CPF+senha do próprio agente. Espelha a regra do legado:
   * `eventStatus && !isLogin && !isProductive && status !== "LOCKED"`.
   *
   * Pausa produtiva NUNCA dispara isso (operador continua trabalhando).
   */
  pageLocked: boolean;
  /**
   * Evento LOCKED (estourou tolerance). Operador não consegue mais sair
   * sozinho — precisa de unlock-request ao supervisor. Vale para qualquer
   * tipo de evento (pausa improdutiva ou login).
   */
  eventLocked: boolean;
  /** Pausa que estourou o limite (LATE) mas ainda não LOCKED. */
  eventLate: boolean;
  /**
   * Chamada do discador TOCANDO no ramal (fase `ringing`). Alimenta o
   * `DialerIncomingCard`. `null` quando não há toque ativo. Informativo —
   * NÃO trava a tela.
   */
  dialerRingingCall: DialerRingingCall | null;
  /**
   * Chamada do discador ATENDIDA (fase `answered`) — dispara a abertura
   * automática do `TabulationModal`. `null` quando não há.
   */
  dialerAnsweredCall: DialerAgentCall | null;
  /** Limpa `dialerAnsweredCall` (chamado ao fechar/salvar o modal). */
  clearDialerAnsweredCall: () => void;
}

interface IncomingMessage {
  subject: string;
  content: unknown;
}

// Decoder mínimo de HTML entities — o legado usa `html-entities` mas o uso
// aqui é apenas o body de `notification-call`, que costuma ter só os 5
// caracteres clássicos. Evita instalar dep externa.
function decodeEntitiesMinimal(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function readEventStatus(content: unknown): AgentSocketEventStatus | null {
  if (!content || typeof content !== "object") return null;
  const c = content as Record<string, unknown>;
  if (typeof c.name !== "string" || typeof c.status !== "string") return null;
  return {
    name: c.name,
    status: c.status as AgentSocketEventStatus["status"],
    eventTime: typeof c.eventTime === "number" ? c.eventTime : 0,
    delay: typeof c.delay === "number" ? c.delay : undefined,
    isLogin: !!c.isLogin,
    isProductive:
      typeof c.isProductive === "boolean" ? c.isProductive : undefined,
    // Mapeamento ↔ nomes do contrato WS são confusos:
    //   wire.eventLate  = pauseLimit  (segundos até virar LATE)
    //   wire.eventLimit = totalLimit  (segundos até virar LOCKED, JÁ inclui tolerance)
    // Confirmado em ez-call-agent-events/src/controllers/EventController.js:188-189
    // e ez-call-api/App/Model/EzCall/Event.php:249-250.
    pauseLimit: typeof c.eventLate === "number" ? c.eventLate : undefined,
    totalLimit: typeof c.eventLimit === "number" ? c.eventLimit : undefined,
  };
}

export function useAgentSocket(): AgentSocketState {
  const { user, logout } = useAgentAuth();

  // Modo apresentação: estado vivo sintético fixo, SEM abrir WebSocket.
  // O early-return fica DEPOIS de todos os Hooks (Regra dos Hooks): o WS é
  // desligado via `enabled: !presentation` e o objeto sintético é devolvido
  // no fim do hook. `isPresentationActive()` é estável durante a sessão.
  const presentation = isPresentationActive();

  // Notificações nativas do browser — só disparam se a aba estiver hidden
  // (evita duplicar com o toast in-app que o operador já vê). Permission é
  // gerenciada via opt-in no header do painel; aqui apenas consumimos o
  // `notify()` que respeita o estado atual.
  const browserNotif = useBrowserNotifications();
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    user ? "connecting" : "disconnected",
  );
  const [deviceState, setDeviceState] = useState<AgentDeviceState>("NOT_INUSE");
  const [eventStatus, setEventStatus] = useState<
    AgentSocketEventStatus | false
  >(false);
  const [dndAlert, setDndAlert] = useState(false);
  const [dialerRingingCall, setDialerRingingCall] =
    useState<DialerRingingCall | null>(null);
  const [dialerAnsweredCall, setDialerAnsweredCall] =
    useState<DialerAgentCall | null>(null);

  // Id do toast `notification-call` ativo (se houver). Quando o device sair
  // do estado RINGING (atendeu = INUSE, ou desligou = NOT_INUSE/UNAVAILABLE),
  // fechamos automaticamente o popup. Ref ao invés de state pq não precisa
  // re-render — só dismiss imperativo.
  const activeCallToastIdRef = useRef<string | number | null>(null);
  // `true` enquanto há um toque/chamada do discador ativo (entre o `ringing` e o
  // `answered`/`cancelled` do canal `dialer-call`). Usado para SUPRIMIR o toast genérico
  // `notification-call` (que mostraria o marcador inútil "DISC_<id>") — o card do discador
  // já cobre essa chamada. Ref (não state): leitura imperativa no handler, sem re-render.
  const dialerRingActiveRef = useRef(false);
  const prevDeviceStateRef = useRef<AgentDeviceState>("NOT_INUSE");

  // Auto-fecha o popup de chamada recebida quando o softphone deixa de
  // estar tocando. Cobre três cenários:
  //   - operador ATENDE          → RINGING → INUSE
  //   - operador RECUSA/DESLIGA  → RINGING → NOT_INUSE
  //   - softphone CAI            → RINGING → UNAVAILABLE
  // Em todos os casos a notificação visual deixa de ser útil.
  useEffect(() => {
    const prev = prevDeviceStateRef.current;
    if (
      prev === "RINGING" &&
      deviceState !== "RINGING" &&
      activeCallToastIdRef.current !== null
    ) {
      dismissToast(activeCallToastIdRef.current);
      activeCallToastIdRef.current = null;
    }
    prevDeviceStateRef.current = deviceState;
  }, [deviceState]);

  // Refs para callbacks externos — evita re-conectar o WS toda vez que o
  // logout/router re-renderiza (logout é uma função recriada por render).
  const logoutRef = useRef(logout);
  useEffect(() => {
    logoutRef.current = logout;
  }, [logout]);

  // Mesma estratégia para o `notify` — o hook recria essa função quando
  // `permission` muda. Ref evita reconectar o WS a cada mudança.
  const notifyRef = useRef(browserNotif.notify);
  useEffect(() => {
    notifyRef.current = browserNotif.notify;
  }, [browserNotif.notify]);

  useReconnectingWebSocket({
    url: `${WS_AGENT_URL}/`,
    enabled: !!user && !presentation,
    logTag: "agent",
    // Server `ez-call-agent-ws` mantém keepalive via WebSocket PING frame
    // (15s). Browser responde PONG automaticamente sem disparar `onmessage`,
    // então o stale-timer client-side derruba a conexão indevidamente.
    disableStaleTimer: true,
    onStatusChange: setConnectionStatus,
    onMessage: (data) => {
      let msg: IncomingMessage;
      try {
        msg = JSON.parse(data) as IncomingMessage;
      } catch {
        return;
      }
      const { subject, content } = msg;
      switch (subject) {
        case "initialize": {
          if (content && typeof content === "object") {
            const c = content as Record<string, unknown>;
            if (typeof c.deviceState === "string") {
              setDeviceState(c.deviceState as AgentDeviceState);
            }
          }
          break;
        }
        case "event-status":
        case "pause-start": {
          const ev = readEventStatus(content);
          if (ev) setEventStatus(ev);
          break;
        }
        case "pause-end": {
          setEventStatus(false);
          toast("Pausa removida com sucesso", "success");
          notifyRef.current(
            "Pausa removida",
            "Você voltou para o atendimento.",
          );
          break;
        }
        case "agent-login-unlocked":
        case "agent-pause-unlocked": {
          setEventStatus(false);
          notifyRef.current(
            "Desbloqueado pelo supervisor",
            "Você pode voltar ao atendimento.",
          );
          break;
        }
        case "agent-login-locked":
        case "agent-pause-locked": {
          const ev = readEventStatus(content);
          if (ev) setEventStatus(ev);
          notifyRef.current(
            "Operador bloqueado",
            ev?.name
              ? `Você foi bloqueado em "${ev.name}". Solicite desbloqueio ao supervisor.`
              : "Você foi bloqueado. Solicite desbloqueio ao supervisor.",
          );
          break;
        }
        case "agent-logout": {
          logoutRef.current();
          break;
        }
        case "device-state-change": {
          if (typeof content === "string") {
            setDeviceState(content as AgentDeviceState);
          }
          break;
        }
        case "notification": {
          if (content && typeof content === "object") {
            const c = content as { type?: string; body?: string };
            const type =
              c.type === "error" || c.type === "warning" || c.type === "info"
                ? c.type
                : "success";
            toast(c.body ?? "", type);
            // Notificação nativa quando supervisor manda mensagem direta.
            notifyRef.current("Mensagem do supervisor", c.body ?? "");
          }
          break;
        }
        case "notification-call": {
          // Chamada do discador já é coberta pelo card dedicado (`dialer-call`) → não duplica
          // com o toast genérico. NÃO altera o comportamento p/ chamadas reais (inbound).
          if (dialerRingActiveRef.current) break;
          // Popup dedicado de chamada recebida — persistente (Infinity)
          // até o operador fechar OU o device sair de RINGING.
          // Espelha o legado `Toast.callNotification`.
          if (content && typeof content === "object") {
            const c = content as { phoneNumber?: string; body?: string };
            const body = c.body ? decodeEntitiesMinimal(c.body) : "";
            // Dispensa popup anterior antes de abrir um novo (caso 2 chamadas
            // cheguem em sequência, evita acumular toasts órfãos).
            if (activeCallToastIdRef.current !== null) {
              dismissToast(activeCallToastIdRef.current);
            }
            activeCallToastIdRef.current = toastCallNotification(
              c.phoneNumber ?? "Chamada recebida",
              body,
            );
            // Notificação nativa — crítica, operador perde chamada se ignorar.
            // Tag "incoming-call" garante que reutiliza a mesma slot do SO
            // (chamadas em sequência substituem em vez de empilhar).
            notifyRef.current(
              c.phoneNumber ?? "Chamada recebida",
              body || "Atenda no painel do operador.",
              { tag: "incoming-call" },
            );
          }
          break;
        }
        case "dialer-call": {
          // Canal EXCLUSIVO do discador (≠ `notification-call` genérico, intocado).
          // Máquina de estados por `attemptId`: ringing → card, answered → modal,
          // cancelled → fecha card. NÃO trava a tela (a trava é server-side, no atendimento).
          if (!content || typeof content !== "object") break;
          const c = content as Partial<DialerCallContent>;
          if (typeof c.attemptId !== "number") break;
          const attemptId = c.attemptId;
          if (c.phase === "ringing") {
            // Suprime o toast genérico desta chamada: marca ativo + dispensa um toast que já
            // tenha aparecido (caso o `notification-call` tenha chegado antes do `ringing`).
            dialerRingActiveRef.current = true;
            if (activeCallToastIdRef.current !== null) {
              dismissToast(activeCallToastIdRef.current);
              activeCallToastIdRef.current = null;
            }
            setDialerRingingCall({
              attemptId,
              phoneNumber: c.phoneNumber ?? "",
              campaignName: c.campaignName ?? null,
              displayFields: Array.isArray(c.displayFields) ? c.displayFields : [],
            });
            // Notificação nativa (aba oculta) — usa o `notify` já existente, sem
            // tocar no toast homologado `notification-call`.
            notifyRef.current(
              c.lead?.name || c.phoneNumber || "Chamada do discador",
              c.campaignName ? `Campanha: ${c.campaignName}` : "Chamada do discador.",
              { tag: "dialer-incoming" },
            );
          } else if (c.phase === "answered") {
            dialerRingActiveRef.current = false;
            setDialerRingingCall((prev) =>
              prev && prev.attemptId === attemptId ? null : prev,
            );
            setDialerAnsweredCall({
              attempt_id: attemptId,
              campaign_id: c.campaignId ?? 0, // 0 = sentinela; o modal navega por attempt_id
              campaign_name: c.campaignName ?? null,
              lead_id: c.leadId ?? 0, // 0 = sentinela; o modal navega por attempt_id
              lead_name: c.lead?.name ?? null,
              external_reference: c.lead?.externalReference ?? null,
              phone: c.phoneNumber ?? "",
              status: "ANSWERED",
              answered_at: null,
              talk_seconds: 0,
              needs_tabulation: true,
              disposition_name: null,
            });
          } else if (c.phase === "cancelled") {
            dialerRingActiveRef.current = false;
            setDialerRingingCall((prev) =>
              prev && prev.attemptId === attemptId ? null : prev,
            );
          }
          break;
        }
        case "dnd-call-hangup": {
          // Operador perdeu chamada por estar com DND ativo. UI consumidora
          // mostra Confirm "Desativar DND?" — espelha o legado AgentLayout.
          setDndAlert(true);
          notifyRef.current(
            "Chamada perdida",
            "Você perdeu uma chamada porque está com DND ativo.",
            { tag: "dnd-missed-call" },
          );
          break;
        }
        case "duplicate-login": {
          const c = (content ?? {}) as { message?: string };
          toast(
            c.message ?? "Seu login foi encerrado por outro agente.",
            "error",
          );
          logoutRef.current();
          break;
        }
        case "reload": {
          if (typeof window !== "undefined") window.location.reload();
          break;
        }
        case "error": {
          const c = (content ?? {}) as { message?: string; redirect?: string };
          toast(c.message ?? "Erro de conexão", "error");
          if (c.redirect && typeof window !== "undefined") {
            const target = c.redirect;
            setTimeout(() => {
              window.location.href = target;
            }, 5000);
          }
          break;
        }
        default:
          break;
      }
    },
  });

  // Espelha exatamente a regra do legado em AgentLayout/index.js:262-270:
  // `eventStatus && !isLogin && !isProductive && status !== LOCKED`
  // → tela bloqueada com modal de CPF+senha do agente. Aplicável a pausa
  // improdutiva ABERTA ou LATE (qualquer tempo). Pausa produtiva nunca
  // aparece porque isProductive=true.
  const pageLocked =
    eventStatus !== false &&
    !eventStatus.isLogin &&
    !eventStatus.isProductive &&
    eventStatus.status !== "LOCKED";

  // Quando estoura tolerance e vira LOCKED, o operador não pode mais sair
  // sozinho — só via unlock-request ao supervisor. Espelha o legado em
  // AgentLayout/index.js:254 (`isReady && pageLocked` no legado, onde
  // pageLocked era derived `status === LOCKED`).
  const eventLocked = eventStatus !== false && eventStatus.status === "LOCKED";

  const eventLate = eventStatus !== false && eventStatus.status === "LATE";

  // Modo apresentação: devolve estado sintético fixo (WS já está desligado via
  // `enabled` acima). Fica aqui, depois de todos os Hooks, para não violar a
  // Regra dos Hooks.
  if (presentation) {
    return {
      connectionStatus: "connected" as ConnectionStatus,
      deviceState: "NOT_INUSE" as AgentDeviceState,
      eventStatus: false as const,
      pageLocked: false,
      eventLocked: false,
      eventLate: false,
      dndAlert: false,
      dismissDndAlert: () => {},
      dialerRingingCall: null,
      dialerAnsweredCall: null,
      clearDialerAnsweredCall: () => {},
    };
  }

  return {
    connectionStatus,
    deviceState,
    eventStatus,
    pageLocked,
    eventLocked,
    eventLate,
    dndAlert,
    dismissDndAlert: () => setDndAlert(false),
    dialerRingingCall,
    dialerAnsweredCall,
    clearDialerAnsweredCall: () => setDialerAnsweredCall(null),
  };
}
