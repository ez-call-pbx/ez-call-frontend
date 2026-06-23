/**
 * LiveTimer
 *
 * Mostra tempo decorrido desde `startedAt` em formato HH:MM:SS ou MM:SS.
 * Atualiza por segundo via LiveTickContext (1 interval global).
 *
 * @module modules/monitoring/_shared/live-timer
 */

"use client";

import { useLiveTick } from "./live-timer-context";

interface LiveTimerProps {
  /** ISO string, Date ou timestamp em ms. */
  startedAt: string | Date | number;
  /** Offset em segundos (somado ao elapsed calculado). */
  offsetSeconds?: number;
  className?: string;
}

function format(seconds: number): string {
  if (seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function LiveTimer({
  startedAt,
  offsetSeconds = 0,
  className,
}: LiveTimerProps) {
  const tick = useLiveTick();
  const startMs =
    typeof startedAt === "number"
      ? startedAt
      : startedAt instanceof Date
        ? startedAt.getTime()
        : new Date(startedAt).getTime();
  const elapsed = Math.floor((tick - startMs) / 1000) + offsetSeconds;
  return <span className={className}>{format(elapsed)}</span>;
}
