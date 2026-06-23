/**
 * DashboardOptionsSheet
 *
 * FilterDrawer (botão "Opções" com ícone de filtro + badge de contagem,
 * SlideOver com botões Aplicar/Limpar) para o Dashboard de Monitoramento.
 *
 * Estado é editado em `pending` no caller; só commita quando o user clica
 * "Aplicar" — alinhado ao padrão de Agentes/Filas/Ramais.
 *
 * @module modules/monitoring/dashboard/dashboard-options-sheet
 */

"use client";

import { Switch } from "@/components/Form/Fields/Switch";
import { MultiSelect } from "@/components/Form/Fields/MultiSelect";
import { FilterDrawer, Card, CardHeader, Separator } from "@/components";

export interface DashboardFilters {
  showProjects: boolean;
  showDepartments: boolean;
  selectedProjects: string[];
  selectedDepartments: string[];
}

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = {
  showProjects: true,
  showDepartments: true,
  selectedProjects: [],
  selectedDepartments: [],
};

interface FlatOption {
  value: string;
  label: string;
}

interface DashboardOptionsSheetProps {
  filters: DashboardFilters;
  onChange: (next: DashboardFilters) => void;
  onApply: () => void;
  onClear: () => void;
  projectOptions: FlatOption[];
  departmentOptions: FlatOption[];
  activeFiltersCount: number;
  /** Módulo `callcenter` ativo — gateia o card de Projetos. */
  callcenterEnabled: boolean;
  /** Módulo `pbx` ativo — gateia o card de Departamentos. */
  pbxEnabled: boolean;
}

export function DashboardOptionsSheet({
  filters,
  onChange,
  onApply,
  onClear,
  projectOptions,
  departmentOptions,
  activeFiltersCount,
  callcenterEnabled,
  pbxEnabled,
}: DashboardOptionsSheetProps) {
  const upd = <K extends keyof DashboardFilters>(
    key: K,
    value: DashboardFilters[K],
  ) => onChange({ ...filters, [key]: value });

  return (
    <FilterDrawer
      title="Opções do Monitoramento"
      description="Dashboard"
      filters={filters as unknown as Record<string, unknown>}
      onApplyFilters={onApply}
      onClearFilters={onClear}
      triggerButtonText=""
      activeFiltersCount={activeFiltersCount}
      width="md"
    >
      {callcenterEnabled && (
        <Card className="space-y-4 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Projetos
          </CardHeader>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="showProjects"
              className="text-sm text-foreground cursor-pointer"
            >
              Exibir section
            </label>
            <Switch
              name="showProjects"
              checked={filters.showProjects}
              onCheckedChange={(v) => upd("showProjects", v)}
              forceStandalone
              controlled
            />
          </div>
          <Separator />
          <MultiSelect
            name="dashboard-projects"
            label="Filtrar projetos"
            options={projectOptions}
            value={filters.selectedProjects}
            onChange={(v) => upd("selectedProjects", v)}
            placeholder={`${projectOptions.length} projetos…`}
            disabled={!filters.showProjects}
            modal={false}
          />
        </Card>
      )}

      {pbxEnabled && (
        <Card className="space-y-4 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Departamentos
          </CardHeader>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="showDepartments"
              className="text-sm text-foreground cursor-pointer"
            >
              Exibir section
            </label>
            <Switch
              name="showDepartments"
              checked={filters.showDepartments}
              onCheckedChange={(v) => upd("showDepartments", v)}
              forceStandalone
              controlled
            />
          </div>
          <Separator />
          <MultiSelect
            name="dashboard-departments"
            label="Filtrar departamentos"
            options={departmentOptions}
            value={filters.selectedDepartments}
            onChange={(v) => upd("selectedDepartments", v)}
            placeholder={`${departmentOptions.length} departamentos…`}
            disabled={!filters.showDepartments}
            modal={false}
          />
        </Card>
      )}

      {!callcenterEnabled && !pbxEnabled && (
        <p className="px-1 text-sm text-muted-foreground">
          Nenhum módulo de monitoramento (PABX/Call Center) está ativo. Não há
          nada para configurar.
        </p>
      )}
    </FilterDrawer>
  );
}
