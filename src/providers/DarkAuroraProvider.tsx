"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { applyDarkAurora, isDarkAuroraEnabled } from "@/lib/dark-aurora";

interface DarkAuroraContextType {
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  toggle: () => void;
}

const DarkAuroraContext = createContext<DarkAuroraContextType | undefined>(
  undefined,
);

export const useDarkAurora = (): DarkAuroraContextType => {
  const ctx = useContext(DarkAuroraContext);
  if (!ctx) {
    if (typeof window === "undefined") {
      // SSR fallback
      return { enabled: false, setEnabled: () => {}, toggle: () => {} };
    }
    throw new Error("useDarkAurora must be used within DarkAuroraProvider");
  }
  return ctx;
};

/**
 * Provider da skin Dark Aurora. Espelha `localStorage["ezcall_skin"]`, aplica
 * `data-skin`/`.dark` via `applyDarkAurora`, e — enquanto ligada — re-afirma
 * `.dark` com um MutationObserver (o ThemeProvider remove `.dark` quando o
 * tema base é claro / no toggle do header). Assim a skin "ignora o header"
 * sem editar o ThemeProvider.
 */
export const DarkAuroraProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [enabled, setEnabledState] = useState<boolean>(() =>
    isDarkAuroraEnabled(),
  );
  const observerRef = useRef<MutationObserver | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    applyDarkAurora(enabled);

    observerRef.current?.disconnect();
    observerRef.current = null;

    if (enabled) {
      const root = document.documentElement;
      const obs = new MutationObserver(() => {
        // Re-adiciona se removido. Se já presente, é no-op (não dispara loop).
        if (!root.classList.contains("dark")) root.classList.add("dark");
      });
      obs.observe(root, { attributes: true, attributeFilter: ["class"] });
      observerRef.current = obs;
    }

    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, [enabled]);

  const setEnabled = useCallback((on: boolean) => setEnabledState(on), []);
  const toggle = useCallback(() => setEnabledState((v) => !v), []);

  return (
    <DarkAuroraContext.Provider value={{ enabled, setEnabled, toggle }}>
      {children}
    </DarkAuroraContext.Provider>
  );
};
