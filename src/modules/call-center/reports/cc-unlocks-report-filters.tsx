/**
 * CcUnlocksReportFilters
 *
 * Drawer de filtros do relatório de Desbloqueios (Call Center).
 * Filtros: ramal, nome agente (texto), pausa (evento), projeto.
 * Datas via DateRangePicker (separado).
 *
 * @module modules/call-center/reports/cc-unlocks-report-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select } from "@/components/Form";
import {
  usePauseOptions,
  useProjectOptions,
} from "@/hooks/use-call-center";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  extension: "Ramal",
  name: "Nome agente",
  pause_id: "Pausa",
  project_id: "Projeto",
};

interface CcUnlocksReportFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function CcUnlocksReportFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: CcUnlocksReportFiltersProps) {
  // blockable=true: só pausas que podem ser bloqueadas (improdutivas + LOGIN).
  // Produtivas nunca bloqueiam → não fazem sentido neste relatório.
  const { data: pauseOptions = [] } = usePauseOptions(true);
  const { data: projectOptions = [] } = useProjectOptions();

  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      extension: (filters.extension as string) ?? "",
      name: (filters.name as string) ?? "",
      pause_id: (filters.pause_id as string) ?? "ALL",
      project_id: (filters.project_id as string) ?? "ALL",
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
      extension: tempFilters.extension.trim() || undefined,
      name: tempFilters.name.trim() || undefined,
      pause_id: tempFilters.pause_id === "ALL" ? undefined : tempFilters.pause_id,
      project_id:
        tempFilters.project_id === "ALL" ? undefined : tempFilters.project_id,
    });
  };

  return (
    <FilterDrawer
      title="Filtros — Desbloqueios"
      description="Refine por ramal, nome do agente, pausa e projeto."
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
          name="extension"
          label="Ramal"
          placeholder="Número do ramal..."
          value={tempFilters.extension}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, extension: e.target.value }))
          }
        />
        <Input
          name="name"
          label="Nome agente"
          placeholder="Nome do agente..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, name: e.target.value }))
          }
        />
        <Select
          name="pause_id"
          label="Pausa"
          value={tempFilters.pause_id}
          onValueChange={(v: string) =>
            setTempFilters((p) => ({ ...p, pause_id: v }))
          }
          options={[{ value: "ALL", label: "Todas" }, ...pauseOptions]}
        />
        <Select
          name="project_id"
          label="Projeto"
          value={tempFilters.project_id}
          onValueChange={(v: string) =>
            setTempFilters((p) => ({ ...p, project_id: v }))
          }
          options={[{ value: "ALL", label: "Todos" }, ...projectOptions]}
        />
      </div>
    </FilterDrawer>
  );
}
