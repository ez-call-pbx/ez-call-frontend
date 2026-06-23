/**
 * CallRecordsFilters
 *
 * Drawer de filtros para as listagens de registros de chamadas (received/made/internas).
 * Filtros: protocolo, ramal, número, fila, status. Datas via DateRangePicker (separado).
 *
 * O filtro de Fila aparece SOMENTE em chamadas received (`variant="incoming"`).
 * Em made e internas, fila não faz sentido (chamadas vão direto ramal→destino).
 *
 * @module modules/call-records/call-records-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select, MultiSelectCustom } from "@/components/Form";
import { queueFilterOptions } from "@/modules/common";
import { useQueueOptions } from "@/hooks/use-queues";
import type { GenericFilterState } from "@/hooks/use-generic";

const DISPOSITION_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "ANSWERED", label: "Atendida" },
  { value: "NO ANSWER", label: "Não atendida" },
];

const FILTER_LABELS: Record<string, string> = {
  protocol: "Protocolo",
  extension: "Ramal",
  number: "Número",
  queue: "Filas",
  disposition: "Status",
};

interface CallRecordsFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
  /** Define quais filtros são visíveis. `incoming` mostra Fila; demais escondem. */
  variant?: "incoming" | "outgoing" | "internal";
}

export function CallRecordsFilters({
  filters,
  activeCount,
  onApply,
  onClear,
  variant = "incoming",
}: CallRecordsFiltersProps) {
  const showQueue = variant === "incoming";
  const { data: queueOptions = [] } = useQueueOptions();

  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      protocol: (filters.protocol as string) ?? "",
      extension: (filters.extension as string) ?? "",
      number: (filters.number as string) ?? "",
      // queue multi (MultiSelect padrão): CSV de tokens. Vazio = todas;
      // "NONE" = sem fila (diretas + URA); ids = essas filas; combinável ("NONE,5").
      queue: (filters.queue as string) ?? "",
      disposition: (filters.disposition as string) ?? "ALL",
    }),
    [filters],
  );
  const [tempFilters, setTempFilters] = useState(initialFilters);

  const filtersKey = JSON.stringify(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync controlado com prop filters
    setTempFilters(initialFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- usa filtersKey serializado para evitar loop por referência
  }, [filtersKey]);

  const handleApply = () => {
    onApply({
      protocol: tempFilters.protocol.trim() || undefined,
      extension: tempFilters.extension.trim() || undefined,
      number: tempFilters.number.trim() || undefined,
      // queue só vai para o BE em incoming (escondido em outgoing/internal).
      // Vazio = todas (não envia); senão CSV de "NONE"/ids.
      queue: !showQueue || !tempFilters.queue ? undefined : tempFilters.queue,
      disposition:
        tempFilters.disposition === "ALL"
          ? undefined
          : tempFilters.disposition,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Registros"
      description={
        showQueue
          ? "Refine por protocolo, ramal, número, fila e status."
          : "Refine por protocolo, ramal, número e status."
      }
      filters={filters}
      activeFiltersCount={activeCount}
      onApplyFilters={handleApply}
      onClearFilters={onClear}
      filterLabels={FILTER_LABELS}
      triggerButtonText=""
      activeFiltersListProps={{
        tempFilters,
        onUpdateTempFilters: setTempFilters,
      }}
    >
      <div className="space-y-4">
        <Input
          name="protocol"
          label="Protocolo"
          placeholder="Protocolo (ex.: 26062212345)"
          value={tempFilters.protocol}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, protocol: e.target.value }))
          }
        />
        <Input
          name="extension"
          label="Ramal"
          placeholder="Número do ramal..."
          value={tempFilters.extension}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, extension: e.target.value }))
          }
        />
        <Input
          name="number"
          label="Número"
          placeholder="Número discado..."
          value={tempFilters.number}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, number: e.target.value }))
          }
        />
        {showQueue && (
          <MultiSelectCustom
            name="queue"
            label="Filas"
            placeholder="Todas as filas"
            value={
              tempFilters.queue
                ? tempFilters.queue.split(",").filter(Boolean)
                : []
            }
            onChange={(value: string[]) =>
              setTempFilters((p) => ({ ...p, queue: value.join(",") }))
            }
            options={[
              {
                value: "NONE",
                searchValue: "Sem fila",
                render: "Sem fila",
                badgeLabel: "Sem fila",
              },
              ...queueFilterOptions(queueOptions),
            ]}
          />
        )}
        <Select
          name="disposition"
          label="Status"
          value={tempFilters.disposition}
          onValueChange={(v: string) =>
            setTempFilters((p) => ({ ...p, disposition: v }))
          }
          options={DISPOSITION_OPTIONS}
        />
      </div>
    </FilterDrawer>
  );
}
