/**
 * LeadFilters
 *
 * Drawer de filtros da listagem de leads. Search livre + multi-select de status.
 *
 * @module modules/dialer/leads/lead-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, MultiSelect, Select, Switch } from "@/components/Form";
import type { GenericFilterState } from "@/hooks/use-generic";

const FILTER_LABELS: Record<string, string> = {
  search: "Busca",
  status: "Status",
  list_id: "Mailing",
  recycle_id: "Reciclagem",
};

const STATUS_OPTIONS = [
  { value: "IMPORTED", label: "Importado" },
  { value: "READY", label: "Pronto" },
  { value: "DIALING", label: "Discando" },
  { value: "IN_ATTENDANCE", label: "Em atendimento" },
  { value: "SCHEDULED", label: "Agendado" },
  { value: "COMPLETED", label: "Concluído" },
  { value: "BLOCKED", label: "Bloqueado" },
  { value: "INVALID", label: "Esgotado" },
];

interface LeadFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
  mailingOptions: { value: string; label: string }[];
  recycleOptions: { value: string; label: string }[];
}

export function LeadFilters({
  filters,
  activeCount,
  onApply,
  onClear,
  mailingOptions,
  recycleOptions,
}: LeadFiltersProps) {
  // tempFilters é mantido com TODAS as chaves como string para casar com o
  // shape `Record<string, string>` que o FilterDrawer espera em
  // `activeFiltersListProps`. O status (multi-select) é serializado em CSV
  // aqui dentro (`"READY,COMPLETED"`) e expandido para array só no callback
  // do MultiSelect.
  const initial = useMemo<Record<string, string>>(() => {
    const statusRaw = filters.status;
    const statusCsv =
      typeof statusRaw === "string"
        ? statusRaw
        : Array.isArray(statusRaw)
          ? (statusRaw as string[]).join(",")
          : "";
    return {
      search: (filters.search as string) ?? "",
      status: statusCsv,
      list_id: (filters.list_id as string) ?? "",
      recycle_id: (filters.recycle_id as string) ?? "",
      hide_archived: (filters.hide_archived as string) ?? "",
    };
  }, [filters]);

  const [tempFilters, setTempFilters] = useState<Record<string, string>>(initial);
  const statusArray = tempFilters.status
    ? tempFilters.status.split(",").filter(Boolean)
    : [];

  const filtersKey = JSON.stringify(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync controlado com prop filters
    setTempFilters(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey]);

  const handleApply = () => {
    onApply({
      search: tempFilters.search.trim() || undefined,
      // Backend aceita CSV (`?status=READY,COMPLETED`) — `applyFilters` no PHP
      // detecta vírgula e faz `whereIn` automático.
      status: tempFilters.status || undefined,
      list_id:
        tempFilters.list_id && tempFilters.list_id !== "ALL"
          ? tempFilters.list_id
          : undefined,
      recycle_id:
        tempFilters.recycle_id && tempFilters.recycle_id !== "ALL"
          ? tempFilters.recycle_id
          : undefined,
      hide_archived: tempFilters.hide_archived === "1" ? "1" : undefined,
    });
  };

  return (
    <FilterDrawer
      title="Filtros de leads"
      description="Busque por nome/documento/email e refine por status."
      filters={filters}
      activeFiltersCount={activeCount}
      onApplyFilters={handleApply}
      onClearFilters={onClear}
      filterLabels={FILTER_LABELS}
      hiddenFilterKeys={["hide_archived"]}
      triggerButtonText=""
      activeFiltersListProps={{
        tempFilters,
        onUpdateTempFilters: setTempFilters,
      }}
    >
      <div className="space-y-4">
        <Input
          name="search"
          label="Busca"
          placeholder="Nome, documento ou e-mail..."
          value={tempFilters.search}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, search: e.target.value }))
          }
          icon={<Search className="w-4 h-4" />}
          iconPosition="start"
        />
        <MultiSelect
          name="status"
          label="Status"
          options={STATUS_OPTIONS}
          value={statusArray}
          onChange={(v: string[]) =>
            setTempFilters((p) => ({ ...p, status: v.join(",") }))
          }
          placeholder="Todos"
        />
        <Select
          name="list_id"
          label="Mailing"
          options={[
            { value: "ALL", label: "Todos" },
            ...mailingOptions,
          ]}
          value={tempFilters.list_id || "ALL"}
          onValueChange={(v) =>
            setTempFilters((p) => ({ ...p, list_id: v === "ALL" ? "" : v }))
          }
          placeholder="Todos"
        />
        <Select
          name="recycle_id"
          label="Reciclagem"
          options={[
            { value: "ALL", label: "Todas" },
            ...recycleOptions,
          ]}
          value={tempFilters.recycle_id || "ALL"}
          onValueChange={(v) =>
            setTempFilters((p) => ({ ...p, recycle_id: v === "ALL" ? "" : v }))
          }
          placeholder="Todas"
        />
        <Switch
          name="hide_archived"
          label="Ocultar mailings arquivados"
          checked={tempFilters.hide_archived === "1"}
          onCheckedChange={(checked: boolean) =>
            setTempFilters((p) => ({ ...p, hide_archived: checked ? "1" : "" }))
          }
        />
      </div>
    </FilterDrawer>
  );
}
