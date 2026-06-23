/**
 * Monitoring header slots
 *
 * Context que distribui os nós DOM dos dois slots da barra unificada do
 * MonitoringShell (esquerda e direita). O PanelHeader, sendo descendente
 * do shell, lê esses nós e faz createPortal do seu conteúdo para dentro
 * deles — sem re-render do shell a cada tick do WS.
 *
 * Diferente de lib/slideover-portal-registry.ts (singleton DOM, usado
 * quando o consumidor é sibling do alvo): aqui o consumidor (PanelHeader)
 * é descendente do shell, então React Context é a escolha natural.
 *
 * @module modules/monitoring/_shared/monitoring-header-slot
 */

"use client";

import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

interface MonitoringHeaderSlotsValue {
  leftEl: HTMLElement | null;
  rightEl: HTMLElement | null;
  /** Callback ref para o `<div>` do slot esquerdo na barra. */
  registerLeft: (el: HTMLElement | null) => void;
  /** Callback ref para o `<div>` do slot direito na barra. */
  registerRight: (el: HTMLElement | null) => void;
}

const MonitoringHeaderSlotsContext = createContext<MonitoringHeaderSlotsValue>({
  leftEl: null,
  rightEl: null,
  registerLeft: () => {},
  registerRight: () => {},
});

export function MonitoringHeaderSlotsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [leftEl, setLeftEl] = useState<HTMLElement | null>(null);
  const [rightEl, setRightEl] = useState<HTMLElement | null>(null);
  return (
    <MonitoringHeaderSlotsContext.Provider
      value={{
        leftEl,
        rightEl,
        registerLeft: setLeftEl,
        registerRight: setRightEl,
      }}
    >
      {children}
    </MonitoringHeaderSlotsContext.Provider>
  );
}

export function useMonitoringHeaderSlots(): MonitoringHeaderSlotsValue {
  return useContext(MonitoringHeaderSlotsContext);
}
