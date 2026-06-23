/**
 * AgentFilters
 *
 * Drawer de filtros para a listagem de operadores do Call Center.
 * Filtros: ramal, nome, projeto (multi), turno, status.
 *
 * @module modules/call-center/agents/agent-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select, MultiSelect } from "@/components/Form";
import { useProjectOptions } from "@/hooks/use-call-center";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  extension: "Ramal",
  name: "Nome",
  project_id: "Projeto",
  shift: "Turno",
  status: "Status",
};

const SHIFT_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "INTEGRAL", label: "Integral" },
  { value: "MANHA", label: "Manhã" },
  { value: "TARDE", label: "Tarde" },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "ATIVO", label: "Ativo" },
  { value: "INATIVO", label: "Inativo" },
];

interface AgentFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function AgentFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: AgentFiltersProps) {
  const { data: projectOptions = [] } = useProjectOptions();

  // project_id é multi (CSV no contrato HTTP); guardamos como array no temp.
  const projectIdsArray = useMemo(() => {
    const raw = (filters.project_id as string) ?? "";
    return raw ? raw.split(",").filter(Boolean) : [];
  }, [filters.project_id]);

  const initialFilters = useMemo(
    () => ({
      extension: (filters.extension as string) ?? "",
      name: (filters.name as string) ?? "",
      project_id: projectIdsArray,
      shift: (filters.shift as string) ?? "ALL",
      status: (filters.status as string) ?? "ALL",
    }),
    [filters, projectIdsArray],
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
      extension: tempFilters.extension.trim() || undefined,
      name: tempFilters.name.trim() || undefined,
      project_id:
        tempFilters.project_id.length > 0
          ? tempFilters.project_id.join(",")
          : undefined,
      shift: tempFilters.shift === "ALL" ? undefined : tempFilters.shift,
      status: tempFilters.status === "ALL" ? undefined : tempFilters.status,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Operadores"
      description="Refine por ramal, nome, projeto, turno e status."
      filters={filters}
      activeFiltersCount={activeCount}
      onApplyFilters={handleApply}
      onClearFilters={onClear}
      filterLabels={FILTER_LABELS}
      triggerButtonText=""
    >
      <div className="space-y-4">
        <Input
          name="extension"
          label="Ramal"
          placeholder="Número do ramal..."
          value={tempFilters.extension}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, extension: e.target.value }))
          }
        />
        <Input
          name="name"
          label="Nome"
          placeholder="Nome do operador..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, name: e.target.value }))
          }
          icon={<Search className="w-4 h-4" />}
          iconPosition="start"
        />
        <MultiSelect
          name="project_id"
          label="Projeto"
          value={tempFilters.project_id}
          onChange={(value: string[]) =>
            setTempFilters((prev) => ({ ...prev, project_id: value }))
          }
          options={projectOptions}
        />
        <Select
          name="shift"
          label="Turno"
          value={tempFilters.shift}
          onValueChange={(value: string) =>
            setTempFilters((prev) => ({ ...prev, shift: value }))
          }
          options={SHIFT_OPTIONS}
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
