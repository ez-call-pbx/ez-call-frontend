/**
 * Status utilities — mapeia AgentStatusAlias para classes de cor (tokens
 * do design system) e labels PT-BR. Espelha o `statusInfo` do ez-call-front
 * com tokens do v2.
 *
 * @module modules/monitoring/_shared/status-utils
 */

import type { AgentStatusAlias } from "@/types/monitoring";

export interface StatusInfo {
  label: string;
  bg: string;
  text: string;
  border: string;
}

export const STATUS_INFO: Record<AgentStatusAlias, StatusInfo> = {
  disponivel: {
    label: "Disponível",
    bg: "bg-green-50 dark:bg-green-900/30",
    text: "text-green-700 dark:text-green-400",
    border: "border-green-200 dark:border-green-800",
  },
  ocioso: {
    label: "Ocioso",
    bg: "bg-cyan-50 dark:bg-cyan-900/30",
    text: "text-cyan-700 dark:text-cyan-400",
    border: "border-cyan-200 dark:border-cyan-800",
  },
  indisponivel: {
    label: "Indisponível",
    bg: "bg-gray-100 dark:bg-gray-800",
    text: "text-gray-600 dark:text-gray-400",
    border: "border-gray-300 dark:border-gray-700",
  },
  ocupado: {
    label: "Ocupado",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  originando: {
    label: "Originando chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  recebendo: {
    label: "Recebendo chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  emuso: {
    label: "Em chamada",
    bg: "bg-blue-50 dark:bg-blue-900/30",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-200 dark:border-blue-800",
  },
  pausa_produtiva: {
    label: "Pausa produtiva",
    bg: "bg-amber-50 dark:bg-amber-900/30",
    text: "text-amber-700 dark:text-amber-400",
    border: "border-amber-200 dark:border-amber-800",
  },
  pausa_improdutiva: {
    label: "Pausa improdutiva",
    bg: "bg-orange-50 dark:bg-orange-900/30",
    text: "text-orange-700 dark:text-orange-400",
    border: "border-orange-200 dark:border-orange-800",
  },
  atraso: {
    label: "Atrasado",
    bg: "bg-red-50 dark:bg-red-900/30",
    text: "text-red-700 dark:text-red-400",
    border: "border-red-200 dark:border-red-800",
  },
  bloqueado: {
    label: "Bloqueado",
    bg: "bg-red-100 dark:bg-red-900/50",
    text: "text-red-800 dark:text-red-300",
    border: "border-red-300 dark:border-red-700",
  },
  offline: {
    label: "Deslogado",
    bg: "bg-gray-50 dark:bg-gray-900/50",
    text: "text-gray-500 dark:text-gray-500",
    border: "border-gray-200 dark:border-gray-800",
  },
};

export function statusInfo(alias: AgentStatusAlias | undefined): StatusInfo {
  return STATUS_INFO[alias ?? "offline"];
}

export function eventStatusOverride(
  eventStatus: "ABERTO" | "LATE" | "LOCKED" | undefined,
): StatusInfo | null {
  if (eventStatus === "LATE") {
    return {
      label: "Atrasado",
      bg: "bg-red-50 dark:bg-red-900/30",
      text: "text-red-700 dark:text-red-400",
      border: "border-red-200 dark:border-red-800",
    };
  }
  if (eventStatus === "LOCKED") {
    return {
      label: "Bloqueado",
      bg: "bg-red-100 dark:bg-red-900/50",
      text: "text-red-800 dark:text-red-300",
      border: "border-red-300 dark:border-red-700",
    };
  }
  return null;
}
