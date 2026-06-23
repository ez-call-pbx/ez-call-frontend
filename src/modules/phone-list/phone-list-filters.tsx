/**
 * PhoneListFilters
 *
 * Drawer de filtros para a listagem da lista telefônica.
 *
 * @module modules/phone-list/phone-list-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Label } from "@/components/Form/shared";
import { Input } from "@/components/Form/Fields/Input";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  search: "Busca",
};

interface PhoneListFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function PhoneListFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: PhoneListFiltersProps) {
  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      search: (filters.search as string) ?? "",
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
      search: tempFilters.search.trim() || undefined,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Lista Telefônica"
      description="Refine a lista por nome ou telefone."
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
      <div className="space-y-3">
        <Label htmlFor="search">Buscar</Label>
        <Input
          name="search"
          placeholder="Nome ou telefone..."
          value={tempFilters.search}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, search: e.target.value }))
          }
          icon={<Search className="w-4 h-4" />}
          iconPosition="start"
        />
        <p className="text-xs text-muted-foreground">
          Busca por nome ou número de telefone.
        </p>
      </div>
    </FilterDrawer>
  );
}
