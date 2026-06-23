"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { WS_SERVER_URL } from "@/environments";
import { isPresentationActive } from "@/lib/presentation/gate";
import {
  createMockMonitoringPanel,
  createMockQueues,
} from "@/lib/presentation/monitoring-ws";
import { useReconnectingWebSocket } from "./use-reconnecting-ws";
import { DndReason } from "@/lib/monitoring/dnd-reasons";
import type { ConnectionStatus } from "./use-reconnecting-ws";
import type {
  AgentEventStatus,
  MonitoringWsMessage,
  WaitingEntry,
} from "@/types/monitoring";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { ConnectionStatus };

/**
 * Patch OTIMISTA aplicado pelo retorno 200 de uma ação do AgentProfileSheet,
 * antes do broadcast WS (que reconcilia depois). União discriminada por ação.
 */
export type ActionPatch =
  | { type: "dnd"; ext: number; dnd: boolean; reason: string | null }
  | { type: "unpause"; ext: number }
  | { type: "logout"; ext: number }
  | { type: "hangup"; ext: number }
  | { type: "unlock"; ext: number };

export type ActionPatcher = (patch: ActionPatch) => void;

export interface MonitoringPanelState {
  agents: Record<
    string,
    {
      name: string;
      extension: string;
      project_name?: string;
      project_id?: string;
      shift?: string;
    }
  >;
  loggedExtensions: number[];
  eventStatus: Record<number, AgentEventStatus>;
  idlesAgents: Record<string, number>;
  extensionsDnd: number[];
  /** Mapa ramal → tipo de DND (ex.: "DIALER-TABULATION", "LOGOUT-API"). */
  extensionsDndTypes: Record<number, string>;
  extensionsStatus: Record<string, string>;
  extensionsCalls: Record<string, unknown>;
  unlockedRequests: number[];
  connectionStatus: ConnectionStatus;
  lastUpdate: Date;
}

/**
 * Estado bruto do WS `/queues` — peças soltas que o painel monta em
 * `QueueMonitoringState` combinando com os members vindos por HTTP
 * (`/queues/{id}/members/list/`). Ver MONITORING_RULES seção "Filas".
 */
export interface QueuesMonitoringState {
  /** Mapa fila → ramal → estado SIP do member (1=disponível, 5=indisponível, etc). */
  queueExtensionStatus: Record<string, Record<string, number>>;
  /**
   * Chamadas aguardando atendimento, agrupadas por queueId.
   * Shape espelhando o WS: `entries: { queueId: [WaitingEntry, ...] }`.
   * Cada `<QueueCard>` lê `waitingByQueue[queueId] ?? []`.
   */
  waitingByQueue: Record<string, WaitingEntry[]>;
  /** Ramais de agentes ativos (mapa user_id → ramal achatado para array). */
  agentsExtensions: number[];
  /** Ramais em DND (broadcast do WS /queues) — só os que estão em fila. */
  extensionDnd: number[];
  /** Mapa ramal → tipo de DND para os ramais de fila. */
  extensionDndTypes: Record<number, string>;
  /** Ramais logados. */
  loggedExtensions: number[];
  /** Idle por ramal (segundos). */
  idlesAgents: Record<string, number>;
  /** Eventos (pausa) por ramal. */
  eventStatus: Record<number, AgentEventStatus>;
  /** Calls ativas dos members (ramal → call obj). */
  queueExtensionsCalls: Record<string, unknown>;
  /** Ramais com solicitação de desbloqueio pendente. */
  unlockedRequests: number[];
  connectionStatus: ConnectionStatus;
  /** Patch otimista de ação (escreve nas fatias do WS /queues). */
  applyActionPatch: ActionPatcher;
}

// ---------------------------------------------------------------------------
// Initialize payload shape from the server
// ---------------------------------------------------------------------------

interface InitializePayload {
  /** Mapa `{ramal: tipoDnd}` (era `number[]` no shape antigo). */
  dndExtensions?: unknown;
  idlesAgents?: Record<string, number>;
  loggedExtensions?: number[];
  eventStatus?: Record<string, AgentEventStatus>;
  extensionsStatus?: Record<string, string>;
  unlockedRequests?: number[];
}

/**
 * Shape do `initialize` do WS `/queues` (server real).
 * Note que NÃO traz `queues` prontas — o painel monta combinando com
 * /queues/{id}/members/list/ via HTTP. Ver MONITORING_RULES seção Filas.
 */
interface QueuesInitializePayload {
  queuesDndExtensions?: unknown;
  idlesAgents?: unknown;
  agentsExtensions?: unknown;
  loggedExtensions?: unknown;
  eventStatus?: unknown;
  unlockedRequests?: unknown;
  queuesInfo?: {
    extension_status?: Record<string, Record<string, number>>;
    entries?: WaitingEntry[];
  };
}

// ---------------------------------------------------------------------------
// Coercion helpers — backend (PHP) envia `false` para "nada para reportar"
// em campos que aqui são tipados como dict/array. Sem coerce, o estado vira
// `false` e quebra todo consumer que faz `Object.values`/`.map`/`.includes`.
// ---------------------------------------------------------------------------

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function asRecord<V = unknown>(v: unknown): Record<string, V> {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, V>;
  }
  return {};
}

/**
 * Normaliza o payload de DND. O server agora envia um mapa `{ramal: tipoDnd}`
 * (ex.: `{ "6666": "DIALER-TABULATION", "5555": "LOGOUT-API" }`) tanto no
 * `extensions-dnd`/`queues-extensions-dnd` quanto nos campos `dndExtensions`/
 * `queuesDndExtensions` do `initialize`.
 *
 * Devolve os dois shapes que a UI consome:
 *  - `list`: ramais em DND (`number[]`) — usado para o `Set` de pertinência.
 *  - `types`: mapa `ramal → tipoDnd` — usado para rotular o motivo do DND.
 *
 * Mantém compat com o shape antigo (`number[]` sem tipo) e com `false`/`null`
 * que o backend manda em estados intermediários.
 */
function parseDnd(v: unknown): { list: number[]; types: Record<number, string> } {
  const list: number[] = [];
  const types: Record<number, string> = {};

  if (Array.isArray(v)) {
    // Compat: shape antigo era uma lista plana de ramais, sem tipo.
    for (const e of v) {
      const n = parseInt(String(e), 10);
      if (!isNaN(n)) list.push(n);
    }
  } else if (v && typeof v === "object") {
    for (const [ext, type] of Object.entries(v as Record<string, unknown>)) {
      const n = parseInt(ext, 10);
      if (!isNaN(n)) {
        list.push(n);
        types[n] = String(type);
      }
    }
  }

  return { list, types };
}

/**
 * Normaliza o `queuesInfo.entries` do WS para `Record<queueId, WaitingEntry[]>`.
 *
 * O server pode entregar 3 shapes diferentes:
 *  1. `{ "101": [ {calleridnum, ...} ] }` (caso real, dict por queue)
 *  2. `[]` (array vazio) quando nenhuma fila tem chamadas aguardando
 *  3. `false`/`null` em estados intermediários
 *
 * Aceita também `entries[queueId]` que seja dict (legado) — converte
 * `Object.values(...)` para array.
 */
function normalizeWaitingByQueue(
  v: unknown,
): Record<string, import("@/types/monitoring").WaitingEntry[]> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<
    string,
    import("@/types/monitoring").WaitingEntry[]
  > = {};
  for (const [queueId, calls] of Object.entries(v as Record<string, unknown>)) {
    if (Array.isArray(calls)) {
      out[queueId] = calls as import("@/types/monitoring").WaitingEntry[];
    } else if (calls && typeof calls === "object") {
      // Shape antigo `{callId: WaitingEntry}` — achata em array.
      out[queueId] = Object.values(
        calls as Record<string, import("@/types/monitoring").WaitingEntry>,
      );
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// useMonitoringPanel — connects to /monitoring-panel (ou outro path opcional)
// ---------------------------------------------------------------------------

/**
 * Path do WS de monitoramento. Default: `/monitoring-panel` (genérico,
 * usado por Agentes/Filas/Ramais). Dashboard pode usar `/monitoring-dashboard`
 * para sinalizar ao backend que precisa apenas dos subjects relevantes para
 * KPIs agregados — espelha a convenção do v1 (`ez-call-front`). O servidor
 * v2 atual ainda não filtra por path; quando filtrar, o Dashboard recebe
 * tráfego reduzido sem mudar nada aqui.
 */
export type MonitoringPanelPath =
  | "/monitoring-panel"
  | "/monitoring-dashboard";

export function useMonitoringPanel(
  path: MonitoringPanelPath = "/monitoring-panel",
): MonitoringPanelState & { applyActionPatch: ActionPatcher } {
  const [loggedExtensions, setLoggedExtensions] = useState<number[]>([]);
  const [eventStatus, setEventStatus] = useState<Record<number, AgentEventStatus>>({});
  const [idlesAgents, setIdlesAgents] = useState<Record<string, number>>({});
  const [extensionsDnd, setExtensionsDnd] = useState<number[]>([]);
  const [extensionsDndTypes, setExtensionsDndTypes] = useState<
    Record<number, string>
  >({});
  const [extensionsStatus, setExtensionsStatus] = useState<Record<string, string>>({});
  const [extensionsCalls, setExtensionsCalls] = useState<Record<string, unknown>>({});
  const [unlockedRequests, setUnlockedRequests] = useState<number[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  const processPanelMessage = useCallback(
    (subject: string, _content: unknown) => {
      setLastUpdate(new Date());
      switch (subject) {
        case "initialize": {
          const payload = _content as InitializePayload;
          const dnd = parseDnd(payload.dndExtensions);
          setExtensionsDnd(dnd.list);
          setExtensionsDndTypes(dnd.types);
          setIdlesAgents(asRecord(payload.idlesAgents));
          setLoggedExtensions(asArray(payload.loggedExtensions));

          // Filter out isLogin events from eventStatus
          const rawEvents = asRecord(payload.eventStatus) as Record<
            string,
            AgentEventStatus
          >;
          const filteredEvents: Record<number, AgentEventStatus> = {};
          for (const [key, val] of Object.entries(rawEvents)) {
            if (val && !val.isLogin) {
              filteredEvents[parseInt(key)] = val;
            }
          }
          setEventStatus(filteredEvents);

          setExtensionsStatus(asRecord(payload.extensionsStatus));
          setUnlockedRequests(
            asArray(payload.unlockedRequests).map((r) =>
              typeof r === "number" ? r : parseInt(r as string),
            ),
          );
          break;
        }

        case "extensions-dnd": {
          const dnd = parseDnd(_content);
          setExtensionsDnd(dnd.list);
          setExtensionsDndTypes(dnd.types);
          break;
        }

        case "extensions-status":
          setExtensionsStatus(asRecord(_content) as Record<string, string>);
          break;

        case "extensions-calls":
          setExtensionsCalls(asRecord(_content));
          break;

        case "agents-idle":
          setIdlesAgents(asRecord(_content) as Record<string, number>);
          break;

        case "unlock-request": {
          const raw = _content;
          const ext =
            typeof raw === "number"
              ? raw
              : typeof raw === "string"
                ? parseInt(raw, 10)
                : NaN;
          if (!isNaN(ext)) {
            setUnlockedRequests((prev) => [...prev, ext]);
          }
          break;
        }

        case "agent-login": {
          const raw = _content;
          const ext =
            typeof raw === "number"
              ? raw
              : typeof raw === "string"
                ? parseInt(raw, 10)
                : NaN;
          if (!isNaN(ext)) {
            setLoggedExtensions((prev) =>
              prev.includes(ext) ? prev : [...prev, ext],
            );
          }
          break;
        }

        case "agent-logout": {
          const raw = _content;
          const ext =
            typeof raw === "number"
              ? raw
              : typeof raw === "string"
                ? parseInt(raw, 10)
                : NaN;
          if (!isNaN(ext)) {
            setLoggedExtensions((prev) => prev.filter((e) => e !== ext));
          }
          break;
        }

        case "agent-event-removed": {
          const ext = parseInt(_content as string);
          setEventStatus((prev) => {
            const next = { ...prev };
            delete next[ext];
            return next;
          });
          setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
          break;
        }

        case "agent-event-added":
        case "agent-event-update": {
          const ev = _content as AgentEventStatus;
          const extNum = parseInt(ev.extension);
          setEventStatus((prev) => ({
            ...prev,
            [extNum]: { ...(prev[extNum] ?? {}), ...ev },
          }));
          break;
        }

        case "device-state-change":
          // Not needed for UI
          break;

        case "error":
          console.error("[MonitoringPanel WS] error:", _content);
          break;

        default:
          break;
      }
    },
    [],
  );

  const applyActionPatch = useCallback<ActionPatcher>((patch) => {
    const { ext } = patch;
    if (Number.isNaN(ext)) return;
    const clearDnd = () => {
      setExtensionsDnd((prev) => prev.filter((e) => e !== ext));
      setExtensionsDndTypes((prev) => {
        const next = { ...prev };
        delete next[ext];
        return next;
      });
    };
    switch (patch.type) {
      case "dnd":
        setExtensionsDnd((prev) =>
          patch.dnd
            ? prev.includes(ext)
              ? prev
              : [...prev, ext]
            : prev.filter((e) => e !== ext),
        );
        setExtensionsDndTypes((prev) => {
          const next = { ...prev };
          if (patch.dnd && patch.reason) next[ext] = patch.reason;
          else delete next[ext];
          return next;
        });
        break;
      case "unpause":
        setEventStatus((prev) => {
          const next = { ...prev };
          delete next[ext];
          return next;
        });
        clearDnd();
        setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
        break;
      case "logout":
        setLoggedExtensions((prev) => prev.filter((e) => e !== ext));
        setEventStatus((prev) => {
          const next = { ...prev };
          delete next[ext];
          return next;
        });
        setExtensionsCalls((prev) => {
          const next = { ...prev };
          delete next[String(ext)];
          return next;
        });
        clearDnd();
        setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
        break;
      case "hangup":
        setExtensionsCalls((prev) => {
          const next = { ...prev };
          delete next[String(ext)];
          return next;
        });
        break;
      case "unlock":
        setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
        break;
    }
    setLastUpdate(new Date());
  }, []);

  // Pausa ⟹ DND: um ramal em pausa está, por construção, em DND no PBX
  // (backend doPauseIn → agentCallUnavailable). Derivamos o DND "efetivo" =
  // estado bruto do WS ∪ ramais com evento de pausa, para o indicador de DND
  // acompanhar a pausa de imediato (o broadcast `extensions-dnd` chega em outro
  // subject e pode atrasar). Quem já veio no DND do broadcast mantém o motivo
  // do broadcast; só completamos o gap dos pausados ainda ausentes. Quando a
  // pausa termina, o evento sai e o DND derivado some sozinho (sem flicker).
  const effectiveDnd = useMemo(() => {
    // Copy-on-write: só os ramais pausados ainda ausentes do broadcast entram
    // em objetos LOCAIS novos. Se nada for adicionado, devolvemos as MESMAS
    // refs do estado (sem flicker).
    const seen = new Set(extensionsDnd);
    const additions: number[] = [];
    const addedTypes: Record<number, string> = {};
    for (const [extKey, ev] of Object.entries(eventStatus)) {
      const n = Number(extKey);
      if (Number.isNaN(n) || seen.has(n)) continue;
      seen.add(n);
      additions.push(n);
      addedTypes[n] =
        ev.isProductive === true
          ? DndReason.PAUSE_PRODUCTIVE
          : ev.isProductive === false
            ? DndReason.PAUSE_UNPRODUCTIVE
            : DndReason.PAUSE;
    }
    if (additions.length === 0) {
      return { list: extensionsDnd, types: extensionsDndTypes };
    }
    return {
      list: [...extensionsDnd, ...additions],
      types: { ...extensionsDndTypes, ...addedTypes },
    };
  }, [extensionsDnd, extensionsDndTypes, eventStatus]);

  // Modo apresentação: usa mock in-process em vez de WebSocket real.
  // Quando ativo, desliga o useReconnectingWebSocket via `enabled=false` e
  // dispara o mock manualmente.
  const isMock = isPresentationActive();
  useEffect(() => {
    if (!isMock) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com sistema externo (mock WS)
    setConnectionStatus("connected");
    return createMockMonitoringPanel((msg) => {
      processPanelMessage(msg.subject, msg.content);
    });
  }, [isMock, processPanelMessage]);

  useReconnectingWebSocket({
    url: `${WS_SERVER_URL}${path}`,
    enabled: !isMock,
    logTag: path.replace(/^\//, ""),
    onStatusChange: setConnectionStatus,
    onMessage: (data) => {
      let msg: MonitoringWsMessage;
      try {
        msg = JSON.parse(data) as MonitoringWsMessage;
      } catch {
        return;
      }
      processPanelMessage(msg.subject, msg.content);
    },
  });

  return {
    agents: {},
    loggedExtensions,
    eventStatus,
    idlesAgents,
    extensionsDnd: effectiveDnd.list,
    extensionsDndTypes: effectiveDnd.types,
    extensionsStatus,
    extensionsCalls,
    unlockedRequests,
    connectionStatus,
    lastUpdate,
    applyActionPatch,
  };
}

// ---------------------------------------------------------------------------
// useQueuesMonitoring — connects to /queues
// ---------------------------------------------------------------------------

export function useQueuesMonitoring(): QueuesMonitoringState {
  const [queueExtensionStatus, setQueueExtensionStatus] = useState<
    Record<string, Record<string, number>>
  >({});
  const [waitingByQueue, setWaitingByQueue] = useState<
    Record<string, WaitingEntry[]>
  >({});
  const [agentsExtensions, setAgentsExtensions] = useState<number[]>([]);
  const [extensionDnd, setExtensionDnd] = useState<number[]>([]);
  const [extensionDndTypes, setExtensionDndTypes] = useState<
    Record<number, string>
  >({});
  const [loggedExtensions, setLoggedExtensions] = useState<number[]>([]);
  const [idlesAgents, setIdlesAgents] = useState<Record<string, number>>({});
  const [eventStatus, setEventStatus] = useState<
    Record<number, AgentEventStatus>
  >({});
  const [queueExtensionsCalls, setQueueExtensionsCalls] = useState<
    Record<string, unknown>
  >({});
  const [unlockedRequests, setUnlockedRequests] = useState<number[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");

  /**
   * `agentsExtensions` no WS vem como dict `{user_id: ramal}` ou array de
   * ramais. Achata para `number[]` (ramais) e normaliza com parseInt.
   * Espelha o que o ez-call-front legado faz.
   */
  const normalizeAgentsExtensions = (v: unknown): number[] => {
    if (Array.isArray(v)) {
      return v.map((e) => parseInt(String(e), 10)).filter((n) => !isNaN(n));
    }
    if (v && typeof v === "object") {
      return Object.values(v as Record<string, unknown>)
        .map((e) => parseInt(String(e), 10))
        .filter((n) => !isNaN(n));
    }
    return [];
  };

  /**
   * `eventStatus` do server vem como `Record<string, AgentEventStatus>` —
   * filtra eventos `isLogin` (não são pausas) e normaliza keys para number.
   * Espelha o tratamento do useMonitoringPanel.
   */
  const normalizeEventStatus = (
    v: unknown,
  ): Record<number, AgentEventStatus> => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<number, AgentEventStatus> = {};
    for (const [key, val] of Object.entries(v as Record<string, AgentEventStatus>)) {
      if (val && !val.isLogin) {
        const k = parseInt(key, 10);
        if (!isNaN(k)) out[k] = val;
      }
    }
    return out;
  };

  const processQueuesMessage = useCallback(
    (subject: string, _content: unknown) => {
      switch (subject) {
        case "initialize": {
          const p = _content as QueuesInitializePayload;
          const dnd = parseDnd(p.queuesDndExtensions);
          setExtensionDnd(dnd.list);
          setExtensionDndTypes(dnd.types);
          setIdlesAgents(asRecord<number>(p.idlesAgents));
          setAgentsExtensions(normalizeAgentsExtensions(p.agentsExtensions));
          setLoggedExtensions(asArray<number>(p.loggedExtensions));
          setEventStatus(normalizeEventStatus(p.eventStatus));
          setUnlockedRequests(
            asArray(p.unlockedRequests).map((r: unknown) =>
              typeof r === "number" ? r : parseInt(String(r), 10),
            ),
          );
          const info = p.queuesInfo;
          if (info && typeof info === "object") {
            setQueueExtensionStatus(
              asRecord<Record<string, number>>(info.extension_status),
            );
            setWaitingByQueue(normalizeWaitingByQueue(info.entries));
          }
          break;
        }

        case "queues-info": {
          // Update parcial — mesma estrutura do queuesInfo do initialize.
          const c = _content as {
            extension_status?: Record<string, Record<string, number>>;
            entries?: unknown;
          } | null;
          if (c && typeof c === "object") {
            setQueueExtensionStatus(
              asRecord<Record<string, number>>(c.extension_status),
            );
            setWaitingByQueue(normalizeWaitingByQueue(c.entries));
          }
          break;
        }

        case "queues-extensions-status":
          setQueueExtensionStatus(
            asRecord<Record<string, number>>(_content),
          );
          break;

        case "queues-extensions-calls": {
          // Backend envia nested por queue: `{queueId: {ext: callObj}}`.
          // Achata para `{ext: callObj}` — para a cascata de
          // deriveQueueMemberStatus, importa apenas se o ramal está em
          // alguma call (independente de qual fila). Em colisão entre
          // filas, último vence (mesmo ramal não está em call por 2
          // filas ao mesmo tempo na prática).
          const nested = asRecord(_content);
          const flat: Record<string, unknown> = {};
          for (const queueId of Object.keys(nested)) {
            const queueCalls = asRecord(nested[queueId]);
            for (const ext of Object.keys(queueCalls)) {
              flat[ext] = queueCalls[ext];
            }
          }
          setQueueExtensionsCalls(flat);
          break;
        }

        case "queues-extensions-dnd": {
          const dnd = parseDnd(_content);
          setExtensionDnd(dnd.list);
          setExtensionDndTypes(dnd.types);
          break;
        }

        case "agents-idle":
          setIdlesAgents(asRecord<number>(_content));
          break;

        case "agents-active-list":
          setAgentsExtensions(normalizeAgentsExtensions(_content));
          break;

        case "agents-event-status":
          setEventStatus(normalizeEventStatus(_content));
          break;

        case "agent-event-added":
        case "agent-event-update": {
          // Pausa individual (entrou/atualizou) — merge no eventStatus.
          // Mesmo tratamento do useMonitoringPanel: deduplica via spread.
          const ev = _content as AgentEventStatus;
          const extNum = parseInt(ev.extension, 10);
          if (!isNaN(extNum)) {
            setEventStatus((prev) => ({
              ...prev,
              [extNum]: { ...(prev[extNum] ?? {}), ...ev },
            }));
          }
          break;
        }

        case "agent-event-removed": {
          // Pausa removida — content é a extensão (string ou number).
          const raw = _content;
          const extNum =
            typeof raw === "number"
              ? raw
              : typeof raw === "string"
                ? parseInt(raw, 10)
                : NaN;
          if (!isNaN(extNum)) {
            setEventStatus((prev) => {
              const next = { ...prev };
              delete next[extNum];
              return next;
            });
            setUnlockedRequests((prev) => prev.filter((e) => e !== extNum));
          }
          break;
        }

        default:
          // Outros subjects ainda não suportados — silencioso.
          break;
      }
    },
    [],
  );

  const applyActionPatch = useCallback<ActionPatcher>((patch) => {
    const { ext } = patch;
    if (Number.isNaN(ext)) return;
    const clearDnd = () => {
      setExtensionDnd((prev) => prev.filter((e) => e !== ext));
      setExtensionDndTypes((prev) => {
        const next = { ...prev };
        delete next[ext];
        return next;
      });
    };
    switch (patch.type) {
      case "dnd":
        setExtensionDnd((prev) =>
          patch.dnd
            ? prev.includes(ext)
              ? prev
              : [...prev, ext]
            : prev.filter((e) => e !== ext),
        );
        setExtensionDndTypes((prev) => {
          const next = { ...prev };
          if (patch.dnd && patch.reason) next[ext] = patch.reason;
          else delete next[ext];
          return next;
        });
        break;
      case "unpause":
        setEventStatus((prev) => {
          const next = { ...prev };
          delete next[ext];
          return next;
        });
        clearDnd();
        setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
        break;
      case "logout":
        setLoggedExtensions((prev) => prev.filter((e) => e !== ext));
        setEventStatus((prev) => {
          const next = { ...prev };
          delete next[ext];
          return next;
        });
        setQueueExtensionsCalls((prev) => {
          const next = { ...prev };
          delete next[String(ext)];
          return next;
        });
        clearDnd();
        setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
        break;
      case "hangup":
        setQueueExtensionsCalls((prev) => {
          const next = { ...prev };
          delete next[String(ext)];
          return next;
        });
        break;
      case "unlock":
        setUnlockedRequests((prev) => prev.filter((e) => e !== ext));
        break;
    }
  }, []);

  // Pausa ⟹ DND (idem useMonitoringPanel): DND efetivo = bruto do WS /queues ∪
  // ramais com evento de pausa. Cobre o gap até o broadcast `queues-extensions-dnd`.
  const effectiveDnd = useMemo(() => {
    // Copy-on-write: só os ramais pausados ainda ausentes do broadcast entram
    // em objetos LOCAIS novos. Se nada for adicionado, devolvemos as MESMAS
    // refs do estado (sem flicker).
    const seen = new Set(extensionDnd);
    const additions: number[] = [];
    const addedTypes: Record<number, string> = {};
    for (const [extKey, ev] of Object.entries(eventStatus)) {
      const n = Number(extKey);
      if (Number.isNaN(n) || seen.has(n)) continue;
      seen.add(n);
      additions.push(n);
      addedTypes[n] =
        ev.isProductive === true
          ? DndReason.PAUSE_PRODUCTIVE
          : ev.isProductive === false
            ? DndReason.PAUSE_UNPRODUCTIVE
            : DndReason.PAUSE;
    }
    if (additions.length === 0) {
      return { list: extensionDnd, types: extensionDndTypes };
    }
    return {
      list: [...extensionDnd, ...additions],
      types: { ...extensionDndTypes, ...addedTypes },
    };
  }, [extensionDnd, extensionDndTypes, eventStatus]);

  const isMock = isPresentationActive();
  useEffect(() => {
    if (!isMock) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com sistema externo (mock WS)
    setConnectionStatus("connected");
    return createMockQueues((msg) => {
      processQueuesMessage(msg.subject, msg.content);
    });
  }, [isMock, processQueuesMessage]);

  useReconnectingWebSocket({
    url: `${WS_SERVER_URL}/queues`,
    enabled: !isMock,
    logTag: "queues",
    onStatusChange: setConnectionStatus,
    onMessage: (data) => {
      let msg: MonitoringWsMessage;
      try {
        msg = JSON.parse(data) as MonitoringWsMessage;
      } catch {
        return;
      }
      processQueuesMessage(msg.subject, msg.content);
    },
  });

  return {
    queueExtensionStatus,
    waitingByQueue,
    agentsExtensions,
    extensionDnd: effectiveDnd.list,
    extensionDndTypes: effectiveDnd.types,
    loggedExtensions,
    idlesAgents,
    eventStatus,
    queueExtensionsCalls,
    unlockedRequests,
    connectionStatus,
    applyActionPatch,
  };
}
