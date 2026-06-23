/**
 * CcPausesReportFilters
 *
 * Drawer de filtros do relatório de Pausas (Call Center).
 * Filtros: ramal, nome agente (texto), pausa, tipo, status, projeto.
 * Datas via DateRangePicker (separado).
 *
 * @module modules/call-center/reports/cc-pauses-report-filters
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
  type: "Tipo",
  status: "Status",
  project_id: "Projeto",
};

const TYPE_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "PRODUTIVO", label: "Produtivo" },
  { value: "IMPRODUTIVO", label: "Improdutivo" },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "ABERTO", label: "Aberto" },
  { value: "FECHADO", label: "Fechado" },
];

interface CcPausesReportFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function CcPausesReportFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: CcPausesReportFiltersProps) {
  const { data: pauseOptions = [] } = usePauseOptions();
  const { data: projectOptions = [] } = useProjectOptions();

  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      extension: (filters.extension as string) ?? "",
      name: (filters.name as string) ?? "",
      pause_id: (filters.pause_id as string) ?? "ALL",
      type: (filters.type as string) ?? "ALL",
      status: (filters.status as string) ?? "ALL",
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
      type: tempFilters.type === "ALL" ? undefined : tempFilters.type,
      status: tempFilters.status === "ALL" ? undefined : tempFilters.status,
      project_id:
        tempFilters.project_id === "ALL" ? undefined : tempFilters.project_id,
    });
  };

  return (
    <FilterDrawer
      title="Filtros — Relatório de Pausas"
      description="Refine por ramal, nome do agente, pausa, tipo, status e projeto."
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
          name="type"
          label="Tipo"
          value={tempFilters.type}
          onValueChange={(v: string) =>
            setTempFilters((p) => ({ ...p, type: v }))
          }
          options={TYPE_OPTIONS}
        />
        <Select
          name="status"
          label="Status"
          value={tempFilters.status}
          onValueChange={(v: string) =>
            setTempFilters((p) => ({ ...p, status: v }))
          }
          options={STATUS_OPTIONS}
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
