/**
 * StatusBadge / CallTypeBadge
 *
 * Pílulas semânticas para status (disposition) e tipo de chamada. Rótulo e tom
 * vêm dos mapas centralizados em `@/lib/call-labels` (fonte única) — mudar uma
 * cor lá reflete em Registros de Chamadas e nos relatórios analíticos de uma vez.
 *
 * @module modules/common/status-badge
 */

"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  type BadgeTone,
  callTypeLabel,
  callTypeTone,
  dispositionLabel,
  dispositionTone,
} from "@/lib/call-labels";

/** Tom semântico → classes Tailwind (alto contraste, claro + escuro). */
const TONE_CLASSES: Record<BadgeTone, string> = {
  success:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  warning:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  caution:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  attention:
    "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400",
  danger: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  inbound: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  outbound: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
  internal:
    "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400",
  neutral: "bg-muted text-muted-foreground",
};

const PILL_BASE =
  "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap";

/** Pílula genérica por tom. Use os wrappers `StatusBadge`/`CallTypeBadge`/`LiveStatusBadge`. */
export function TonePill({
  tone,
  children,
}: {
  tone: BadgeTone;
  children: ReactNode;
}) {
  return <span className={cn(PILL_BASE, TONE_CLASSES[tone])}>{children}</span>;
}

/** Badge de status da chamada (disposition): Atendida, Falha, Abandonada… */
export function StatusBadge({ value }: { value: string }) {
  return <TonePill tone={dispositionTone(value)}>{dispositionLabel(value)}</TonePill>;
}

/** Badge de tipo da chamada: Entrada, Saída, Interna, Abandonada… */
export function CallTypeBadge({ value }: { value: string }) {
  return <TonePill tone={callTypeTone(value)}>{callTypeLabel(value)}</TonePill>;
}
