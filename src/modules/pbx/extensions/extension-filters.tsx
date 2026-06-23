/**
 * ExtensionFilters
 *
 * Drawer de filtros para a listagem de ramais do PABX.
 * Filtros: nome, ramal (extension), departamento.
 *
 * @module modules/pbx/extensions/extension-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select } from "@/components/Form";
import { useDepartmentOptions } from "@/hooks/use-pbx";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  name: "Nome",
  extension: "Ramal",
  department_id: "Departamento",
};

interface ExtensionFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function ExtensionFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: ExtensionFiltersProps) {
  const { data: departmentOptions = [] } = useDepartmentOptions();

  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      name: (filters.name as string) ?? "",
      extension: (filters.extension as string) ?? "",
      department_id: (filters.department_id as string) ?? "ALL",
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
      extension: tempFilters.extension.trim() || undefined,
      department_id:
        tempFilters.department_id === "ALL"
          ? undefined
          : tempFilters.department_id,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Ramais"
      description="Refine a lista por nome, ramal ou departamento."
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
          placeholder="Nome..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, name: e.target.value }))
          }
          icon={<Search className="w-4 h-4" />}
          iconPosition="start"
        />
        <Input
          name="extension"
          label="Ramal"
          placeholder="Número do ramal..."
          value={tempFilters.extension}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, extension: e.target.value }))
          }
        />
        <Select
          name="department_id"
          label="Departamento"
          value={tempFilters.department_id}
          onValueChange={(value: string) =>
            setTempFilters((prev) => ({ ...prev, department_id: value }))
          }
          options={[
            { value: "ALL", label: "Todos" },
            ...departmentOptions,
          ]}
        />
      </div>
    </FilterDrawer>
  );
}
