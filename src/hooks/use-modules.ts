/**
 * Hooks de módulos habilitados (feature flags globais: pbx / callcenter / dialer).
 *
 * Lê os módulos ATIVOS direto da fonte global (`Setting::getModules()` no
 * backend) por um canal próprio e VIVO — SWR com poll + revalidate-on-focus.
 * Desacoplado do snapshot de sessão (montado no login), então um toggle de
 * módulo em Configurações reflete no sidebar (admin) e na rail (operador) sem
 * exigir relogin.
 *
 * - `useEnabledModules()` → sessão ADMIN (`/auth/modules/`, admin token).
 * - `useAgentEnabledModules()` → sessão OPERADOR (`/painel-agentes/modules/`,
 *   agent token). O roteamento de token é feito pelo `swrFetcher` via prefixo
 *   da URL (`/painel-agentes/*` → agent token).
 *
 * @module hooks/use-modules
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";

interface ModulesResponse {
  modules: string[];
}

/** Intervalo de re-checagem dos módulos (ms). O foco da aba também revalida. */
const MODULES_REFRESH_MS = 30000;

export interface EnabledModules {
  /** Lista de módulos habilitados, ou `undefined` enquanto não resolve. */
  modules: string[] | undefined;
  isLoading: boolean;
  /**
   * `true` se o módulo está habilitado. Enquanto a lista não resolve, devolve
   * `fallback` (default `false`) — passe `true` para superfícies que devem
   * aparecer por padrão e só somem quando o módulo é positivamente desligado.
   */
  hasModule: (module: string, fallback?: boolean) => boolean;
}

function useModules(endpoint: string): EnabledModules {
  const { data, isLoading } = useSWR<ModulesResponse>(endpoint, swrFetcher, {
    refreshInterval: MODULES_REFRESH_MS,
    revalidateOnFocus: true,
  });
  const modules = data?.modules;
  return {
    modules,
    isLoading,
    hasModule: (module: string, fallback = false) =>
      modules ? modules.includes(module) : fallback,
  };
}

/** Módulos habilitados — sessão ADMIN. */
export function useEnabledModules(): EnabledModules {
  return useModules("/auth/modules/");
}

/** Módulos habilitados — sessão OPERADOR. */
export function useAgentEnabledModules(): EnabledModules {
  return useModules("/painel-agentes/modules/");
}
