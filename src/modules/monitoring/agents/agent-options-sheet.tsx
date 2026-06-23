/**
 * AgentOptionsSheet
 *
 * FilterDrawer para o painel de Agentes.
 *
 * @module modules/monitoring/agents/agent-options-sheet
 */

"use client";

import { Input } from "@/components/Form/Fields/Input";
import { Select } from "@/components/Form/Fields/Select";
import { Switch } from "@/components/Form/Fields/Switch";
import { MultiSelect } from "@/components/Form/Fields/MultiSelect";
import { FilterDrawer, Separator, Card } from "@/components";
import { IdleFilterControl } from "../_shared/idle-filter-control";

export interface AgentFilters {
  search: string;
  shift: string;
  projectIds: string[];
  statuses: string[];
  idleEnabled: boolean;
  idleMinutes: number;
  showOffline: boolean;
}

export const DEFAULT_AGENT_FILTERS: AgentFilters = {
  search: "",
  shift: "ALL",
  projectIds: [],
  statuses: [],
  idleEnabled: false,
  idleMinutes: 3,
  showOffline: false,
};

interface AgentOptionsSheetProps {
  filters: AgentFilters;
  onChange: (next: AgentFilters) => void;
  onApply: () => void;
  onClear: () => void;
  projects: { value: string; label: string }[];
  activeFiltersCount: number;
}

const SHIFT_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "INTEGRAL", label: "Integral" },
  { value: "MANHA", label: "Manhã" },
  { value: "TARDE", label: "Tarde" },
];

/**
 * Slugs canônicos do `AgentStatusAlias`. "ocioso" NÃO aparece — é controlado
 * pelo switch dedicado abaixo, com regra de threshold (idleMinutes).
 */
const STATUS_OPTIONS = [
  { value: "disponivel", label: "Disponível" },
  { value: "originando", label: "Originando" },
  { value: "recebendo", label: "Recebendo" },
  { value: "emuso", label: "Em Ligação" },
  { value: "pausa_produtiva", label: "Pausa produtiva" },
  { value: "pausa_improdutiva", label: "Pausa improdutiva" },
  { value: "atraso", label: "Atraso" },
  { value: "bloqueado", label: "Bloqueado" },
  { value: "indisponivel", label: "Indisponível" },
];

export function AgentOptionsSheet({
  filters,
  onChange,
  onApply,
  onClear,
  projects,
  activeFiltersCount,
}: AgentOptionsSheetProps) {
  const upd = <K extends keyof AgentFilters>(key: K, value: AgentFilters[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <FilterDrawer
      title="Opções do Monitoramento"
      description="Agentes"
      filters={filters as unknown as Record<string, unknown>}
      onApplyFilters={onApply}
      onClearFilters={onClear}
      triggerButtonText=""
      activeFiltersCount={activeFiltersCount}
      width="md"
    >
      <Card className="space-y-4 p-4">
        {/* Input uses onChange with HTML event (standalone mode) */}
        <Input
          name="search"
          label="Nome ou Ramal"
          value={filters.search}
          onChange={(e) => upd("search", e.target.value)}
          placeholder="Buscar…"
        />

        {/* Select uses onValueChange (value-only callback) */}
        <Select
          name="shift"
          label="Turno"
          value={filters.shift}
          onValueChange={(v) => upd("shift", v)}
          options={SHIFT_OPTIONS}
        />

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">
            Projetos
          </label>
          <MultiSelect
            name="projectIds"
            options={projects}
            value={filters.projectIds}
            onChange={(v) => upd("projectIds", v)}
            placeholder="Todos os projetos"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Status</label>
          <MultiSelect
            name="statuses"
            options={STATUS_OPTIONS}
            value={filters.statuses}
            onChange={(v) => upd("statuses", v)}
            placeholder="Todos os status"
          />
        </div>
      </Card>
      <Card className="space-y-3 p-4">
        <IdleFilterControl
          enabled={filters.idleEnabled}
          minutes={filters.idleMinutes}
          onEnabledChange={(v) => upd("idleEnabled", v)}
          onMinutesChange={(v) => upd("idleMinutes", v)}
          switchName="idleEnabled"
          inputName="idleMinutes"
        />
        <Separator />
        <div className="flex items-center justify-between">
          <span className="text-sm text-foreground">Mostrar Deslogados</span>
          <Switch
            name="showOffline"
            checked={filters.showOffline}
            onCheckedChange={(v) => upd("showOffline", v)}
            forceStandalone
          />
        </div>
      </Card>
    </FilterDrawer>
  );
}
