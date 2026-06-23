/**
 * ExtensionOptionsSheet
 *
 * FilterDrawer de opções do painel de Ramais. Organizado por domínio
 * (Projetos / Departamentos) espelhando o padrão do DashboardOptionsSheet:
 * cada domínio tem seu MultiSelect + switch "Agrupar por".
 *
 * Estado pendente é commitado via "Aplicar" (FilterDrawer cuida disso).
 *
 * @module modules/monitoring/extensions/extension-options-sheet
 */

"use client";

import { Switch } from "@/components/Form/Fields/Switch";
import { MultiSelect } from "@/components/Form/Fields/MultiSelect";
import { Select } from "@/components/Form/Fields/Select";
import { FilterDrawer, Separator, Card, CardHeader } from "@/components";
import { IdleFilterControl } from "../_shared/idle-filter-control";

export type ExtensionSortBy = "extension" | "name" | "status";

export interface ExtensionFilters {
  showOffline: boolean;
  groupByDepartment: boolean;
  groupByProject: boolean;
  projectIds: string[];
  departmentIds: string[];
  idleEnabled: boolean;
  idleMinutes: number;
  sortBy: ExtensionSortBy;
}

export const DEFAULT_EXTENSION_FILTERS: ExtensionFilters = {
  showOffline: false,
  groupByDepartment: false,
  groupByProject: false,
  projectIds: [],
  departmentIds: [],
  idleEnabled: false,
  idleMinutes: 3,
  sortBy: "extension",
};

const SORT_OPTIONS = [
  { value: "extension", label: "Ramal (numérico)" },
  { value: "name", label: "Nome" },
  { value: "status", label: "Status" },
];

interface ExtensionOptionsSheetProps {
  filters: ExtensionFilters;
  onChange: (next: ExtensionFilters) => void;
  onApply: () => void;
  onClear: () => void;
  activeFiltersCount: number;
  projects: { value: string; label: string }[];
  departments: { value: string; label: string }[];
}

export function ExtensionOptionsSheet({
  filters,
  onChange,
  onApply,
  onClear,
  activeFiltersCount,
  projects,
  departments,
}: ExtensionOptionsSheetProps) {
  const upd = <K extends keyof ExtensionFilters>(
    key: K,
    value: ExtensionFilters[K],
  ) => onChange({ ...filters, [key]: value });

  return (
    <FilterDrawer
      title="Opções do Monitoramento"
      description="Ramais"
      filters={filters as unknown as Record<string, unknown>}
      onApplyFilters={onApply}
      onClearFilters={onClear}
      triggerButtonText=""
      activeFiltersCount={activeFiltersCount}
      width="md"
    >
      <div className="space-y-6">
        <Card className="p-4">
          <SwitchRow
            name="showOffline"
            label="Exibir indisponíveis / Offline"
            checked={filters.showOffline}
            onChange={(v) => upd("showOffline", v)}
          />
        </Card>

        <Card className="p-4">
          <Select
            name="ext-sortBy"
            label="Ordenar por"
            value={filters.sortBy}
            onValueChange={(v) => upd("sortBy", v as ExtensionSortBy)}
            options={SORT_OPTIONS}
          />
        </Card>

        {/* Projetos: MultiSelect + switch "Agrupar por projeto" no mesmo card.
            "Agrupar por" é mutuamente exclusivo entre os dois domínios — ligar
            um desliga o outro automaticamente. */}
        <Card className="space-y-4 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Projetos
          </CardHeader>
          <MultiSelect
            name="ext-projectIds"
            label="Filtrar projetos"
            options={projects}
            value={filters.projectIds}
            onChange={(v) => upd("projectIds", v)}
            placeholder="Todos os projetos"
            modal={false}
          />
          <Separator />
          <SwitchRow
            name="groupByProject"
            label="Agrupar ramais por projeto"
            checked={filters.groupByProject}
            onChange={(v) =>
              onChange({
                ...filters,
                groupByProject: v,
                groupByDepartment: v ? false : filters.groupByDepartment,
              })
            }
          />
        </Card>

        <Card className="space-y-4 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Departamentos
          </CardHeader>
          <MultiSelect
            name="ext-departmentIds"
            label="Filtrar departamentos"
            options={departments}
            value={filters.departmentIds}
            onChange={(v) => upd("departmentIds", v)}
            placeholder="Todos os departamentos"
            modal={false}
          />
          <Separator />
          <SwitchRow
            name="groupByDepartment"
            label="Agrupar ramais por departamento"
            checked={filters.groupByDepartment}
            onChange={(v) =>
              onChange({
                ...filters,
                groupByDepartment: v,
                groupByProject: v ? false : filters.groupByProject,
              })
            }
          />
        </Card>

        <Card className="space-y-3 p-4">
          <IdleFilterControl
            enabled={filters.idleEnabled}
            minutes={filters.idleMinutes}
            onEnabledChange={(v) => upd("idleEnabled", v)}
            onMinutesChange={(v) => upd("idleMinutes", v)}
            switchName="ext-idleEnabled"
            inputName="ext-idleMinutes"
          />
        </Card>
      </div>
    </FilterDrawer>
  );
}

function SwitchRow({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={name} className="text-sm text-foreground cursor-pointer">
        {label}
      </label>
      <Switch
        name={name}
        checked={checked}
        onCheckedChange={onChange}
        forceStandalone
        controlled
      />
    </div>
  );
}
