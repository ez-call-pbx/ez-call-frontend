/**
 * useDashboardMock — DEPRECATED ALIAS
 *
 * Mantido apenas para evitar quebrar imports antigos. Use
 * `usePresentationMode()` / `isPresentationActive()` em código novo.
 *
 * Será removido na Fase 5 do plano de Modo Apresentação.
 *
 * @module hooks/use-dashboard-mock
 */

"use client";

import {
  isPresentationActive,
  usePresentationMode,
} from "@/lib/presentation/gate";

export function useDashboardMock(): boolean {
  return usePresentationMode().enabled;
}

export function isDashboardMockActive(): boolean {
  return isPresentationActive();
}
