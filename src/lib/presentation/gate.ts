/**
 * Presentation Mode — Gate
 *
 * Fonte única de verdade para "estamos em modo apresentação?".
 * - isPresentationActive(): leitura síncrona (chamada dentro de *Api.ts)
 * - usePresentationMode(): hook React com toggle/reset/sync entre tabs
 *
 * @module lib/presentation/gate
 */

"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "ezcall_presentation_mode";

export function isDemoBuild(): boolean {
  // Constante de build (NEXT_PUBLIC_*): inlined no bundle, igual em SSR e cliente.
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1";
}

export function isPresentationActive(): boolean {
  if (isDemoBuild()) return true;
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

export function setPresentationActive(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (enabled) {
    window.localStorage.setItem(STORAGE_KEY, "1");
    console.info("[EzCall] 🎭 Modo apresentação ATIVADO. Dados sintéticos em uso.");
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
    console.info("[EzCall] Modo apresentação DESATIVADO.");
  }
  // O `storage` event nativo só dispara em OUTRAS tabs/janelas — o navegador
  // não notifica a tab que escreveu. Dispatch manual aqui faz a própria tab
  // também reagir (consumidores de usePresentationMode no mesmo documento).
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: STORAGE_KEY,
      newValue: enabled ? "1" : null,
    }),
  );
}

export type UsePresentationModeReturn = {
  enabled: boolean;
  toggle: () => void;
  reset: () => Promise<void>;
};

export function usePresentationMode(): UsePresentationModeReturn {
  // isDemoBuild() é constante de build (NEXT_PUBLIC_*) — segura em SSR e CSR.
  // No build estático, sempre true (sem hydration mismatch).
  // No build normal, inicia false e o useEffect sincroniza com localStorage.
  const [enabled, setEnabled] = useState<boolean>(isDemoBuild());

  useEffect(() => {
    // Sincroniza estado pós-hidratação com localStorage atual.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hidratação SSR→CSR a partir de localStorage
    setEnabled(isPresentationActive());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setEnabled(e.newValue === "1");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback(() => {
    setPresentationActive(!isPresentationActive());
  }, []);

  const reset = useCallback(async () => {
    try {
      const mod = await import("./storage");
      await mod.clearAllDatasets();
    } catch {
      // no-op on import/execution error
    }
  }, []);

  return { enabled, toggle, reset };
}
