/**
 * DialerQueueBadge
 *
 * Marca discreta (ícone megaphone, o mesmo das campanhas do discador) que
 * sinaliza uma fila/chamada de discador. Sem texto visível — o rótulo
 * ("Discador", + nome da campanha quando houver) fica no tooltip de hover.
 *
 * @module modules/common/dialer-queue-badge
 */

"use client";

import { Megaphone } from "lucide-react";
import { Tooltip } from "@/components";

interface DialerQueueBadgeProps {
  /** Nome da campanha dona da fila — anexado ao tooltip quando presente. */
  campaignName?: string | null;
}

export function DialerQueueBadge({ campaignName }: DialerQueueBadgeProps) {
  const label = campaignName ? `Discador · ${campaignName}` : "Discador";

  return (
    <Tooltip content={label}>
      <span
        className="inline-flex items-center text-muted-foreground shrink-0"
        aria-label={label}
      >
        <Megaphone size={14} aria-hidden />
      </span>
    </Tooltip>
  );
}
