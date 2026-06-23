/**
 * UserFilters
 *
 * Drawer de filtros para a listagem de usuários do sistema.
 *
 * @module modules/users/user-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select } from "@/components/Form";
import type { GenericFilterState } from "@/hooks/use-generic";

const STATUS_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "true", label: "Ativo" },
  { value: "false", label: "Inativo" },
];

const FILTER_LABELS: Record<string, string> = {
  search: "Busca",
  active: "Status",
};

interface UserFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function UserFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: UserFiltersProps) {
  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      search: (filters.search as string) ?? "",
      active: (filters.active as string) ?? "ALL",
    }),
    [filters],
  );
  const [tempFilters, setTempFilters] = useState(initialFilters);

  // Reset quando filters mudar externamente (ex: clear pelo pai / URL change)
  const filtersKey = JSON.stringify(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync controlado com prop filters
    setTempFilters(initialFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- usa filtersKey serializado para evitar loop por referência
  }, [filtersKey]);

  const handleApply = () => {
    onApply({
      search: tempFilters.search.trim() || undefined,
      active:
        tempFilters.active === "ALL" ? undefined : tempFilters.active,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Usuários"
      description="Refine a lista de usuários."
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
      <Input
        name="search"
        label="Buscar"
        placeholder="Nome, e-mail ou usuário..."
        value={tempFilters.search}
        onChange={(e) =>
          setTempFilters((prev) => ({ ...prev, search: e.target.value }))
        }
        icon={<Search className="w-4 h-4" />}
        iconPosition="start"
      />

      <Select
        name="active"
        label="Status"
        value={tempFilters.active}
        onValueChange={(value: string) =>
          setTempFilters((prev) => ({ ...prev, active: value }))
        }
        options={STATUS_OPTIONS}
        placeholder="Todos"
      />
    </FilterDrawer>
  );
}
