/**
 * Provedor da Central de Ajuda: estado aberto/fechado, navegação interna
 * (override para "modais relacionados", com volta) e a chave da rota atual.
 * Renderiza o HelpSlideOver.
 *
 * A aba (`?tab=`) é lida de `window.location.search` num `useMemo` (com guard
 * `typeof window`) — evita `useSearchParams` (que forçaria boundary de Suspense
 * no layout raiz). Em SSR cai em `""`, sem efeito colateral visível (o
 * SlideOver renderiza fechado por padrão).
 *
 * NOTA: o `routeKey` recompõe só quando `pathname` muda. Nenhuma chave
 * tab-scoped (`.../[id]?tab=x`) está registrada hoje. Ao registrar a primeira,
 * trocar para reagir também à query (ex.: `useSearchParams()` envolto em
 * Suspense) — senão a resolução de aba fica stale ao trocar de aba sem navegar.
 *
 * @module help/help-provider
 */
"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { helpRegistry } from "./index";
import { matchRouteKey } from "./resolve";
import { HelpSlideOver } from "./help-slideover";
import { HelpActionsCtx, type HelpActions } from "./help-context";

const REGISTRY_KEYS = Object.keys(helpRegistry);

export function HelpProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [overrideKey, setOverrideKey] = useState<string | null>(null);

  const routeKey = useMemo(() => {
    const search =
      typeof window !== "undefined" ? window.location.search : "";
    return matchRouteKey(pathname, search, REGISTRY_KEYS);
  }, [pathname]);

  // Reseta a navegação interna (override) quando o pathname muda.
  const prevPathname = useRef(pathname);
  if (prevPathname.current !== pathname) {
    prevPathname.current = pathname;
    if (overrideKey !== null) setOverrideKey(null);
  }

  const openHelp = useCallback(() => setIsOpen(true), []);
  const closeHelp = useCallback(() => {
    setIsOpen(false);
    setOverrideKey(null);
  }, []);

  const actions = useMemo<HelpActions>(
    () => ({ openHelp, closeHelp, setOverrideKey }),
    [openHelp, closeHelp],
  );

  const activeKey = overrideKey ?? routeKey;
  const entry = activeKey ? (helpRegistry[activeKey] ?? null) : null;
  const routeEntry = routeKey ? (helpRegistry[routeKey] ?? null) : null;

  return (
    <HelpActionsCtx.Provider value={actions}>
      {children}
      <HelpSlideOver
        isOpen={isOpen}
        entry={entry}
        onClose={closeHelp}
        onNavigate={setOverrideKey}
        canGoBack={overrideKey !== null}
        onBack={() => setOverrideKey(null)}
        backLabel={routeEntry?.title}
      />
    </HelpActionsCtx.Provider>
  );
}

export { useHelp } from "./help-context";
