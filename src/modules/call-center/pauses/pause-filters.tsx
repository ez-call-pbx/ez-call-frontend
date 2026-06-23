/**
 * PauseFilters
 *
 * Drawer de filtros para a listagem de pausas do Call Center.
 * Filtros: nome, tipo, status.
 *
 * @module modules/call-center/pauses/pause-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select } from "@/components/Form";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  name: "Nome",
  type: "Tipo",
  status: "Status",
};

const TYPE_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "PRODUTIVO", label: "Produtivo" },
  { value: "IMPRODUTIVO", label: "Improdutivo" },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "ATIVO", label: "Ativo" },
  { value: "INATIVO", label: "Inativo" },
];

interface PauseFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function PauseFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: PauseFiltersProps) {
  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      name: (filters.name as string) ?? "",
      type: (filters.type as string) ?? "ALL",
      status: (filters.status as string) ?? "ALL",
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
      name: tempFilters.name.trim() || undefined,
      type: tempFilters.type === "ALL" ? undefined : tempFilters.type,
      status: tempFilters.status === "ALL" ? undefined : tempFilters.status,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Pausas"
      description="Refine a lista por nome, tipo e status."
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
          name="name"
          label="Nome"
          placeholder="Nome da pausa..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, name: e.target.value }))
          }
          icon={<Search className="w-4 h-4" />}
          iconPosition="start"
        />
        <Select
          name="type"
          label="Tipo"
          value={tempFilters.type}
          onValueChange={(value: string) =>
            setTempFilters((prev) => ({ ...prev, type: value }))
          }
          options={TYPE_OPTIONS}
        />
        <Select
          name="status"
          label="Status"
          value={tempFilters.status}
          onValueChange={(value: string) =>
            setTempFilters((prev) => ({ ...prev, status: value }))
          }
          options={STATUS_OPTIONS}
        />
      </div>
    </FilterDrawer>
  );
}
