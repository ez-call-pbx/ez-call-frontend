/**
 * SlaFilters
 *
 * Drawer de filtros do relatório de SLA das filas.
 * Filtros: fila (multi, máx 5). Datas via DateRangePicker (separado).
 *
 * @module modules/queues/sla/sla-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { MultiSelectCustom } from "@/components/Form";
import { queueFilterOptions } from "@/modules/common";
import { useQueueOptions } from "@/hooks/use-queues";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  queue: "Filas",
};

interface SlaFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function SlaFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: SlaFiltersProps) {
  const { data: queueOptions = [] } = useQueueOptions();

  // queue é CSV no contrato HTTP — converte para array no temp state.
  const queueArray = useMemo(() => {
    const raw = (filters.queue as string) ?? "";
    return raw ? raw.split(",").filter(Boolean) : [];
  }, [filters.queue]);

  const initialFilters = useMemo(
    () => ({ queue: queueArray }),
    [queueArray],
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
      queue:
        tempFilters.queue.length > 0 ? tempFilters.queue.join(",") : undefined,
    });
  };

  return (
    <FilterDrawer
      title="Filtros — SLA"
      description="Refine por fila (até 5 selecionadas)."
      filters={filters}
      activeFiltersCount={activeCount}
      onApplyFilters={handleApply}
      onClearFilters={onClear}
      filterLabels={FILTER_LABELS}
      triggerButtonText=""
    >
      <div className="space-y-4">
        <MultiSelectCustom
          name="queue"
          label="Filas"
          value={tempFilters.queue}
          onChange={(value: string[]) =>
            setTempFilters((prev) => ({ ...prev, queue: value }))
          }
          options={queueFilterOptions(queueOptions)}
          max={5}
        />
      </div>
    </FilterDrawer>
  );
}
