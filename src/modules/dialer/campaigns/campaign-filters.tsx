/**
 * CampaignFilters
 *
 * Drawer de filtros da listagem de campanhas do Discador.
 * Filtros: nome (contém), status, projeto.
 *
 * Por default a lista oculta `ARCHIVED` (memória do plano de UI). O filtro
 * "Status" oferece a opção "Arquivadas" explicitamente para o admin que quer
 * vê-las — implementado no consumer (`Discador.tsx`) injetando `status` quando
 * o usuário não filtra nada.
 *
 * @module modules/dialer/campaigns/campaign-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select } from "@/components/Form";
import { useProjectOptions } from "@/hooks/use-call-center";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  name: "Nome",
  status: "Status",
  project_id: "Projeto",
};

const STATUS_OPTIONS = [
  { value: "ALL", label: "Todos (exceto arquivadas)" },
  { value: "DRAFT", label: "Rascunho" },
  { value: "ACTIVE", label: "Ativa" },
  { value: "PAUSED", label: "Pausada" },
  { value: "FINISHED", label: "Finalizada" },
  { value: "ARCHIVED", label: "Arquivada" },
];

interface CampaignFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function CampaignFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: CampaignFiltersProps) {
  // Project options (espelha pattern do pause-filters)
  const { data: projectsRaw } = useProjectOptions();
  const projectOptions = useMemo(
    () => [
      { value: "ALL", label: "Todos" },
      ...((projectsRaw ?? []) as Array<{ value: number | string; label: string }>).map(
        (p) => ({ value: String(p.value), label: p.label }),
      ),
    ],
    [projectsRaw],
  );

  const initialFilters = useMemo<Record<string, string>>(
    () => ({
      name: (filters.name as string) ?? "",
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- usa filtersKey serializado
  }, [filtersKey]);

  const handleApply = () => {
    onApply({
      name: tempFilters.name.trim() || undefined,
      status: tempFilters.status === "ALL" ? undefined : tempFilters.status,
      project_id:
        tempFilters.project_id === "ALL" ? undefined : tempFilters.project_id,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de Campanhas"
      description="Refine a lista por nome, status e projeto."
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
          placeholder="Nome da campanha..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((prev) => ({ ...prev, name: e.target.value }))
          }
          icon={<Search className="w-4 h-4" />}
          iconPosition="start"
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
        <Select
          name="project_id"
          label="Projeto"
          value={tempFilters.project_id}
          onValueChange={(value: string) =>
            setTempFilters((prev) => ({ ...prev, project_id: value }))
          }
          options={projectOptions}
        />
      </div>
    </FilterDrawer>
  );
}
