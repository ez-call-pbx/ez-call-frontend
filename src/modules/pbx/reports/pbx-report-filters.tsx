/**
 * PbxReportFilters
 *
 * Drawer de filtros usado nos relatórios do PABX (analítico + sintético).
 * Filtros analítico: tipo, ramal, nome, departamentos (multi), filas (multi), status.
 * Filtros sintético: ramal, nome, Select "Modo de exibição"
 *   (total = só TOTAL | completo = todos os tipos + TOTAL | por tipo = MultiSelect, sem TOTAL).
 * Datas via DateRangePicker (separado).
 *
 * @module modules/pbx/reports/pbx-report-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select, MultiSelect, MultiSelectCustom } from "@/components/Form";
import { queueFilterOptions } from "@/modules/common";
import { useDepartmentOptions } from "@/hooks/use-pbx";
import { useQueueOptions } from "@/hooks/use-queues";
import type { GenericFilterState } from "@/hooks/use-generic";
import { callTypeLabel } from "@/lib/call-labels";

const FILTER_LABELS: Record<string, string> = {
  type: "Tipo",
  extension: "Ramal",
  name: "Nome",
  department_id: "Departamentos",
  queue: "Filas",
  disposition: "Status",
  only_total: "Apenas total",
};

// "INTERNAL" é valor sintético do front — backend expande para [INTERNALIN, INTERNALOUT].
// UX unificada: usuário escolhe "Interna" e não pensa na perspectiva do CDR.
// Labels da fonte única (callTypeLabel) = idênticas à coluna Tipo da tabela.
const TYPE_OPTIONS_ANALYTIC = [
  { value: "ALL", label: "Todos" },
  { value: "INCOMING", label: callTypeLabel("INCOMING") },
  { value: "OUTGOING", label: callTypeLabel("OUTGOING") },
  { value: "ANSWEREDINQUEUE", label: callTypeLabel("ANSWEREDINQUEUE") },
  { value: "INTERNAL", label: "Interna" },
];

// Modos de exibição do sintético (Select que substitui o antigo switch "apenas total").
const SYNTHETIC_MODE_OPTIONS = [
  { value: "total", label: "Exibir apenas total" },
  { value: "full", label: "Relatório completo" },
  { value: "type", label: "Filtrar por tipo" },
];

// Tipos reais presentes no report_synthetic (sem TOTAL — esse é o modo "total").
// Labels da FONTE ÚNICA (callTypeLabel), idênticas à coluna Tipo da tabela.
// 'INTERNAL' é agregado só-do-front (o backend expande p/ [INTERNALIN, INTERNALOUT]).
// Visível só no modo "Filtrar por tipo".
const TYPE_OPTIONS_SYNTHETIC = [
  { value: "OUTGOING", label: callTypeLabel("OUTGOING") },
  { value: "ANSWEREDINQUEUE", label: callTypeLabel("ANSWEREDINQUEUE") },
  { value: "INTERNAL", label: "Interna" },
  { value: "INCOMING", label: callTypeLabel("INCOMING") },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Todos" },
  { value: "ANSWERED", label: "Atendida" },
  { value: "NO ANSWER", label: "Não atendida" },
];

interface TempState {
  type: string;            // analítico: scalar Select
  typeMulti: string[];     // sintético (modo "type"): multi-select
  mode: string;            // sintético: total | full | type (default total)
  extension: string;
  name: string;
  department_id: string[];
  queue: string[];
  disposition: string;
}

interface PbxReportFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
  /** Define o conjunto de filtros visíveis. */
  variant?: "analytic" | "synthetic";
}

function parseCsv(value: unknown): string[] {
  if (typeof value !== "string" || value === "") return [];
  return value.split(",").filter(Boolean);
}

// Deriva o modo de exibição do sintético a partir dos filtros da URL,
// com compat para o legado (only_total / ?type=CSV antigos).
function deriveSyntheticMode(filters: GenericFilterState): string {
  const m = filters.mode;
  if (m === "total" || m === "full" || m === "type") return m;
  const t = filters.type;
  if (typeof t === "string" && t !== "" && t !== "true" && t !== "false") return "type";
  if (filters.only_total === "false" || filters.only_total === false) return "full";
  return "total";
}

export function PbxReportFilters({
  filters,
  activeCount,
  onApply,
  onClear,
  variant = "analytic",
}: PbxReportFiltersProps) {
  const { data: departmentOptions = [] } = useDepartmentOptions();
  const { data: queueOptions = [] } = useQueueOptions();

  const initialFilters = useMemo<TempState>(
    () => ({
      type: (filters.type as string) ?? "ALL",
      typeMulti: parseCsv(filters.type),
      // Sintético: modo de exibição (total default). Lê do filtro vindo da URL.
      mode: deriveSyntheticMode(filters),
      extension: (filters.extension as string) ?? "",
      name: (filters.name as string) ?? "",
      department_id: parseCsv(filters.department_id),
      queue: parseCsv(filters.queue),
      disposition: (filters.disposition as string) ?? "ALL",
    }),
    [filters],
  );
  const [tempFilters, setTempFilters] = useState<TempState>(initialFilters);

  const filtersKey = JSON.stringify(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync controlado com prop filters
    setTempFilters(initialFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- usa filtersKey serializado para evitar loop por referência
  }, [filtersKey]);

  const handleApply = () => {
    const isAnalytic = variant === "analytic";
    onApply({
      // Analítico: Select escalar. Sintético: tipos só no modo "type".
      type: isAnalytic
        ? tempFilters.type === "ALL"
          ? undefined
          : tempFilters.type
        : tempFilters.mode === "type" && tempFilters.typeMulti.length > 0
          ? tempFilters.typeMulti.join(",")
          : undefined,
      // Sintético: modo de exibição (total = default → não envia). Limpa only_total legado.
      mode: isAnalytic ? undefined : tempFilters.mode === "total" ? undefined : tempFilters.mode,
      only_total: undefined,
      extension: tempFilters.extension.trim() || undefined,
      name: tempFilters.name.trim() || undefined,
      department_id:
        !isAnalytic || tempFilters.department_id.length === 0
          ? undefined
          : tempFilters.department_id.join(","),
      queue:
        !isAnalytic || tempFilters.queue.length === 0
          ? undefined
          : tempFilters.queue.join(","),
      disposition:
        !isAnalytic || tempFilters.disposition === "ALL"
          ? undefined
          : tempFilters.disposition,
    });
  };

  return (
    <FilterDrawer
      title="Filtros do Relatório"
      description={
        variant === "synthetic"
          ? "Modo de exibição: apenas total, relatório completo (tipos + total) ou filtrar por tipo."
          : "Refine por tipo, ramal, nome e outros critérios."
      }
      filters={filters}
      activeFiltersCount={activeCount}
      onApplyFilters={handleApply}
      onClearFilters={onClear}
      filterLabels={FILTER_LABELS}
      triggerButtonText=""
    >
      <div className="space-y-4">
        {variant === "synthetic" && (
          <>
            <Select
              name="mode"
              label="Modo de exibição"
              value={tempFilters.mode}
              onValueChange={(v: string) =>
                setTempFilters((p) => ({ ...p, mode: v }))
              }
              options={SYNTHETIC_MODE_OPTIONS}
            />
            {tempFilters.mode === "type" && (
              <MultiSelect
                name="type"
                label="Tipos"
                value={tempFilters.typeMulti}
                onChange={(v: string[]) =>
                  setTempFilters((p) => ({ ...p, typeMulti: v }))
                }
                options={TYPE_OPTIONS_SYNTHETIC}
              />
            )}
          </>
        )}
        {variant === "analytic" && (
          <Select
            name="type"
            label="Tipo"
            value={tempFilters.type}
            onValueChange={(v: string) =>
              setTempFilters((p) => ({ ...p, type: v }))
            }
            options={TYPE_OPTIONS_ANALYTIC}
          />
        )}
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
          label="Nome"
          placeholder="Nome..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, name: e.target.value }))
          }
        />
        {variant === "analytic" && (
          <>
            <MultiSelect
              name="department_id"
              label="Departamentos"
              value={tempFilters.department_id}
              onChange={(v: string[]) =>
                setTempFilters((p) => ({ ...p, department_id: v }))
              }
              options={departmentOptions}
            />
            <MultiSelectCustom
              name="queue"
              label="Filas"
              value={tempFilters.queue}
              onChange={(v: string[]) =>
                setTempFilters((p) => ({ ...p, queue: v }))
              }
              options={queueFilterOptions(queueOptions)}
            />
            <Select
              name="disposition"
              label="Status"
              value={tempFilters.disposition}
              onValueChange={(v: string) =>
                setTempFilters((p) => ({ ...p, disposition: v }))
              }
              options={STATUS_OPTIONS}
            />
          </>
        )}
      </div>
    </FilterDrawer>
  );
}
