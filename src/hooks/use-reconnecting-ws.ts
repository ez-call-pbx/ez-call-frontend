/**
 * useReconnectingWebSocket
 *
 * Helper compartilhado para WebSockets do monitoramento. Encapsula:
 *  - Exponential backoff com cap em 30s (`min(1000 * 2^attempt, 30000)`)
 *  - Jitter de ±25% para evitar thundering herd quando o server volta
 *  - Reconnect imediato ao detectar evento `online` do navegador
 *  - Stale-message timer (60s sem msg → força reconnect; servidor atual
 *    não suporta ping/pong de aplicação, então usamos esse proxy)
 *  - Toast "Conexão restabelecida" só se o downtime > 10s
 *  - Log estruturado do `close.code/reason/wasClean` (única observabilidade
 *    útil do WebSocket API — `onerror` entrega evento vazio por design)
 *
 * Pattern de re-execução: incrementa `reconnectKey` e o `useEffect` re-roda,
 * criando nova instância de `WebSocket`. Cleanup do effect anterior fecha
 * a conexão velha. Sem ref imperativo.
 *
 * @module hooks/use-reconnecting-ws
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;
const JITTER_RATIO = 0.25; // ±25%
const STALE_MS = 60_000;
const RECONNECT_TOAST_THRESHOLD_MS = 10_000;

function backoffDelay(attempt: number): number {
  const base = Math.min(INITIAL_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS);
  const jitter = base * JITTER_RATIO * (Math.random() * 2 - 1);
  return Math.max(0, base + jitter);
}

export interface ReconnectingWsOptions {
  /** URL do WebSocket. Se mudar, fecha conexão atual e abre nova. */
  url: string;
  /** Handler para cada mensagem (`event.data` cru). */
  onMessage: (data: string) => void;
  /** Callback de mudança de status (`connecting` / `connected` / `disconnected`). */
  onStatusChange: (status: ConnectionStatus) => void;
  /**
   * Quando `false`, o helper não abre WebSocket (usado pelo modo
   * apresentação, que usa mock in-process). Default `true`.
   */
  enabled?: boolean;
  /**
   * Tag para identificar logs do close code (ex. "monitoring-panel").
   * Default extrai do final do path da URL.
   */
  logTag?: string;
  /**
   * Desliga o stale-message timer client-side. Útil quando o servidor já
   * mantém keepalive via PING frame nativo do protocolo WebSocket (o browser
   * responde PONG automaticamente, sem disparar `onmessage` — então o
   * stale-timer derrubaria a conexão indevidamente). Default `false`
   * (timer ativo).
   *
   * Exemplo: `ez-call-agent-ws` envia PING a cada 15s. Para esse hook,
   * passar `disableStaleTimer: true`.
   */
  disableStaleTimer?: boolean;
}

export function useReconnectingWebSocket(opts: ReconnectingWsOptions): void {
  const {
    url,
    onMessage,
    onStatusChange,
    enabled = true,
    logTag,
    disableStaleTimer = false,
  } = opts;

  const [reconnectKey, setReconnectKey] = useState(0);
  const attemptRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const staleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disconnectedAtRef = useRef<number | null>(null);
  const onMessageRef = useRef(onMessage);
  const onStatusRef = useRef(onStatusChange);

  // Mantém refs atualizados sem invalidar o effect que mantém o WS aberto —
  // se as callbacks entrassem nas deps, qualquer re-render do consumidor
  // recriaria a conexão.
  useEffect(() => {
    onMessageRef.current = onMessage;
    onStatusRef.current = onStatusChange;
  }, [onMessage, onStatusChange]);

  useEffect(() => {
    if (!enabled) return;

    const tag = logTag ?? url.split("/").pop() ?? "ws";

    function scheduleReconnect(reason: string) {
      const delay = backoffDelay(attemptRef.current);
      attemptRef.current += 1;
      reconnectTimeoutRef.current = setTimeout(() => {
         
        console.info(
          `[ws/${tag}] attempting reconnect (attempt=${attemptRef.current}, reason=${reason})`,
        );
        setReconnectKey((k) => k + 1);
      }, delay);
    }

    function armStaleTimer() {
      // No-op quando o servidor mantém keepalive próprio (ex. PING frame
      // nativo do WS). Browser responde PONG automaticamente sem disparar
      // `onmessage`, então o stale-timer derrubaria a conexão indevidamente.
      if (disableStaleTimer) return;
      if (staleTimerRef.current) clearTimeout(staleTimerRef.current);
      staleTimerRef.current = setTimeout(() => {
         
        console.warn(
          `[ws/${tag}] no message received in ${STALE_MS}ms — assuming zombie connection`,
        );
        try {
          ws.close(4000, "stale");
        } catch {
          // close failure is non-fatal; onclose handler will still fire
        }
      }, STALE_MS);
    }

    onStatusRef.current("connecting");
    const ws = new WebSocket(url);

    ws.onopen = () => {
      const downtime = disconnectedAtRef.current
        ? Date.now() - disconnectedAtRef.current
        : 0;
      attemptRef.current = 0;
      disconnectedAtRef.current = null;
      onStatusRef.current("connected");
      armStaleTimer();
      if (downtime > RECONNECT_TOAST_THRESHOLD_MS) {
        toast("Conexão restabelecida", "success");
      }
    };

    ws.onclose = (e) => {
       
      console.warn(
        `[ws/${tag}] closed code=${e.code} reason="${e.reason}" clean=${e.wasClean}`,
      );
      if (staleTimerRef.current) clearTimeout(staleTimerRef.current);
      if (disconnectedAtRef.current == null) {
        disconnectedAtRef.current = Date.now();
      }
      onStatusRef.current("disconnected");
      scheduleReconnect(`close-${e.code}`);
    };

    ws.onerror = () => {
      // WebSocket API entrega evento vazio em onerror por segurança do browser.
      // Não disparamos reconnect aqui — `onclose` sempre dispara em seguida.
       
      console.warn(`[ws/${tag}] error event (onclose will follow)`);
    };

    ws.onmessage = (event: MessageEvent) => {
      armStaleTimer();
      onMessageRef.current(event.data as string);
    };

    function handleOnline() {
      // Browser detectou retorno de rede — se ainda estamos desconectados,
      // antecipa o reconnect (cancela timer e dispara agora).
      if (ws.readyState === WebSocket.OPEN) return;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
       
      console.info(`[ws/${tag}] online event — forcing immediate reconnect`);
      setReconnectKey((k) => k + 1);
    }
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("online", handleOnline);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (staleTimerRef.current) {
        clearTimeout(staleTimerRef.current);
        staleTimerRef.current = null;
      }
      // Suprime onclose para não disparar reconnect quando o cleanup
      // for por unmount / mudança de URL (em vez de queda real).
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      try {
        ws.close(1000, "client-cleanup");
      } catch {
        // ignore
      }
    };
  }, [url, enabled, logTag, reconnectKey, disableStaleTimer]);
}
