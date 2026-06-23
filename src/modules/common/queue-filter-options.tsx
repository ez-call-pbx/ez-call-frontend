/**
 * queueFilterOptions
 *
 * Converte as opções de fila (`useQueueOptions` → `/queues/list/`) em opções
 * do `MultiSelectCustom`, exibindo SÓ o nome da fila + o ícone "Discador"
 * (megafone) nas filas de campanha — padrão único dos filtros de fila
 * (monitoramento, call-records, SLA, relatórios analítico/sintético).
 *
 * @module modules/common/queue-filter-options
 */

import type { MultiSelectCustomOption } from "@/components/Form/Fields/MultiSelect";
import { DialerQueueBadge } from "./dialer-queue-badge";

interface QueueFilterOption {
  value: string;
  /** Nome da fila (label de `/queues/list/`). */
  label: string;
  is_dialer?: boolean;
  campaign_name?: string | null;
}

/** Mapeia filas → opções do MultiSelectCustom (nome + badge de discador). */
export function queueFilterOptions(
  queues: QueueFilterOption[],
): MultiSelectCustomOption[] {
  return queues.map((q) => {
    const display = (
      <span className="inline-flex items-center gap-1.5">
        {q.label}
        {q.is_dialer && <DialerQueueBadge campaignName={q.campaign_name} />}
      </span>
    );
    return {
      value: String(q.value),
      searchValue: q.label,
      render: display,
      badgeLabel: display,
    };
  });
}
