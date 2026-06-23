/**
 * Contexto e hooks da Central de Ajuda.
 *
 * @module help/help-context
 */
"use client";

import { createContext, useContext } from "react";

export interface HelpActions {
  openHelp: () => void;
  closeHelp: () => void;
  /** Navega a ajuda para outra chave (ex.: um modal relacionado) ou volta (null). */
  setOverrideKey: (key: string | null) => void;
}

export const HelpActionsCtx = createContext<HelpActions | null>(null);

export function useHelp(): HelpActions {
  const ctx = useContext(HelpActionsCtx);
  if (!ctx) throw new Error("useHelp deve ser usado dentro de <HelpProvider>");
  return ctx;
}
