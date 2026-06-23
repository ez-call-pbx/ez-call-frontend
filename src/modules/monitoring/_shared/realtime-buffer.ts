/**
 * useRealtimeBuffer
 *
 * Mantém buffer rolante de amostras tickadas a cada `interval` ms.
 * Replica a estratégia do ez-call-front (10 snapshots @ 1s) para alimentar
 * line charts sem séries históricas do servidor.
 *
 * @module modules/monitoring/_shared/realtime-buffer
 */

"use client";

import { useEffect, useRef, useState } from "react";

export interface BufferEntry<T> {
  t: string;
  sample: T;
}

function nowLabel(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function useRealtimeBuffer<T>(
  sampleFn: () => T,
  size = 10,
  interval = 1000,
): BufferEntry<T>[] {
  const [buffer, setBuffer] = useState<BufferEntry<T>[]>([]);
  const sampleRef = useRef(sampleFn);
  sampleRef.current = sampleFn;

  useEffect(() => {
    const tick = setInterval(() => {
      setBuffer((b) => {
        const next: BufferEntry<T> = { t: nowLabel(), sample: sampleRef.current() };
        const out = [...b, next];
        return out.length > size ? out.slice(-size) : out;
      });
    }, interval);
    return () => clearInterval(tick);
  }, [size, interval]);

  return buffer;
}
