/**
 * LiveTickContext
 *
 * Um único setInterval(1000) compartilhado para todos os LiveTimer da
 * página. Cada componente consumidor lê `tick` (timestamp atual) e
 * calcula tempo decorrido localmente.
 *
 * @module modules/monitoring/_shared/live-timer-context
 */

"use client";

import { createContext, useContext, useEffect, useState } from "react";

const LiveTickContext = createContext<number>(Date.now());

export function LiveTickProvider({ children }: { children: React.ReactNode }) {
  const [tick, setTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <LiveTickContext.Provider value={tick}>
      {children}
    </LiveTickContext.Provider>
  );
}

export function useLiveTick(): number {
  return useContext(LiveTickContext);
}
