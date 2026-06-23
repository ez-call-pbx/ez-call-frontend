"use client";

import { useEffect, useMemo, useState } from "react";
import { Phone, AlertTriangle, Coffee } from "lucide-react";
import { SkeletonBar } from "./skeleton";

/**
 * WaitingCallsSection
 *
 * Bloco "Aguardando agora" de uma fila — espelha a ESTRUTURA do painel de
 * Monitoramento de Filas: header com badge de contagem (vermelho se há espera)
 * + lista compacta de chamadas com posição, chamador e timer ao vivo (alerta
 * vermelho em espera longa).
 *
 * Componente de apresentação puro e AUTOSSUFICIENTE: roda o próprio tick de 1s
 * (a página do Resumo não tem o `LiveTickProvider` do módulo de monitoramento),
 * então o "aguardando há" sobe suavemente entre os refreshes da API (~10s) — dá
 * sensação de tempo real sem WebSocket. O dado-âncora (`waitSeconds`) vem do
 * backend a cada refresh; o cliente conta a partir dele.
 *
 * @module modules/common/waiting-calls-section
 */

export interface WaitingCallEntry {
  position: number;
  /** Nome ou número do chamador (já resolvido pelo consumidor). */
  callerId: string;
  /** Segundos aguardando no instante do dado (âncora do timer). */
  waitSeconds: number;
}

interface Props {
  entries: WaitingCallEntry[];
  title?: string;
  isLoading?: boolean;
  /** Limiar (s) p/ destacar espera longa em vermelho. Default 60. */
  longWaitSeconds?: number;
}

/** Formata segundos em MM:SS ou HH:MM:SS. */
function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function WaitingCallsSection({
  entries,
  title = "Aguardando agora",
  isLoading = false,
  longWaitSeconds = 60,
}: Props) {
  // Tick próprio (1s) — a página do Resumo não tem LiveTickProvider.
  const [tick, setTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Âncora estável por refresh de dados: recomputa SÓ quando `entries` muda.
  // (Recompor startMs a cada tick congelaria o elapsed.)
  const anchored = useMemo(
    () =>
      entries.map((e, i) => ({
        key: `${e.position}-${i}`,
        position: e.position,
        callerId: e.callerId,
        startMs: Date.now() - e.waitSeconds * 1000,
      })),
    [entries],
  );

  const count = entries.length;

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-semibold text-foreground">{title}</h3>
        <span
          className={
            count > 0
              ? "inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-red-500 text-white text-xs font-semibold shrink-0 dark:bg-red-600"
              : "inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-muted text-muted-foreground text-xs font-semibold shrink-0"
          }
        >
          {count}
        </span>
      </div>

      {isLoading ? (
        <SkeletonBar className="h-24 w-full" />
      ) : count === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground/60">
          <Coffee className="h-6 w-6" strokeWidth={1.5} aria-hidden />
          <p className="text-xs">Nenhuma chamada aguardando</p>
        </div>
      ) : (
        <div className="space-y-1">
          {anchored.map((c) => {
            const elapsed = Math.max(0, Math.floor((tick - c.startMs) / 1000));
            const isLong = elapsed >= longWaitSeconds;
            return (
              <div
                key={c.key}
                className={`flex items-center gap-2 px-2 py-1.5 rounded ${
                  isLong ? "bg-red-50 dark:bg-red-900/30" : "bg-muted/30"
                }`}
              >
                {isLong ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                ) : (
                  <Phone className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                )}
                <span className="text-xs font-mono text-muted-foreground">#{c.position}</span>
                <span className="text-sm text-foreground font-mono flex-1 truncate">
                  {c.callerId}
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isLong
                      ? "text-red-700 dark:text-red-300 font-semibold"
                      : "text-muted-foreground"
                  }`}
                >
                  {formatElapsed(elapsed)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
