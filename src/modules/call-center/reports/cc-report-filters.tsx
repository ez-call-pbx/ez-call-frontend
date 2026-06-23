/**
 * CcReportFilters
 *
 * Drawer de filtros usado nos relatórios do Call Center (analítico + sintético).
 * Filtros analítico: tipo, ramal, nome agente, projetos (multi), filas (multi), status.
 * Filtros sintético: ramal, nome agente, Select "Modo de exibição"
 *   (total = só TOTAL | completo = todos os tipos + TOTAL | por tipo = MultiSelect, sem TOTAL).
 * Datas via DateRangePicker (separado).
 *
 * Nota: o backend de cada relatório aplica apenas os filtros que conhece (whitelist).
 *
 * @module modules/call-center/reports/cc-report-filters
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { FilterDrawer } from "@/components/FilterDrawer";
import { Input, Select, MultiSelect, MultiSelectCustom } from "@/components/Form";
import { queueFilterOptions } from "@/modules/common";
import { useProjectOptions } from "@/hooks/use-call-center";
import { useQueueOptions } from "@/hooks/use-queues";
import type { GenericFilterState } from "@/hooks/use-generic";
import { callTypeLabel } from "@/lib/call-labels";

const FILTER_LABELS: Record<string, string> = {
  type: "Tipo",
  extension: "Ramal",
  name: "Nome agente",
  project_id: "Projetos",
  queue: "Filas",
  disposition: "Status",
  only_total: "Apenas total",
};

// Tipos do analítico CC = os que realmente entram (operadas por um agente).
// Labels da fonte única (callTypeLabel) = idênticas à coluna Tipo da tabela.
// SEM "Abandonada em fila": abandono não tem agente → nunca entra (era fantasma).
const TYPE_OPTIONS_ANALYTIC = [
  { value: "ALL", label: "Todos" },
  { value: "INCOMING", label: callTypeLabel("INCOMING") },
  { value: "OUTGOING", label: callTypeLabel("OUTGOING") },
  { value: "ANSWEREDINQUEUE", label: callTypeLabel("ANSWEREDINQUEUE") },
  { value: "INTERNALIN", label: callTypeLabel("INTERNALIN") },
  { value: "INTERNALOUT", label: callTypeLabel("INTERNALOUT") },
];

// Modos de exibição do sintético (Select que substitui o antigo switch "apenas total").
const SYNTHETIC_MODE_OPTIONS = [
  { value: "total", label: "Exibir apenas total" },
  { value: "full", label: "Relatório completo" },
  { value: "type", label: "Filtrar por tipo" },
];

// Tipos reais presentes no report_synthetic_cc (sem TOTAL — esse é o modo "total").
// Visível só no modo "Filtrar por tipo". Labels vêm da FONTE ÚNICA (callTypeLabel),
// idênticas às que aparecem na coluna Tipo da tabela (ex.: ANSWEREDINQUEUE → "Entrada (Fila)").
const TYPE_OPTIONS_SYNTHETIC = [
  { value: "OUTGOING", label: callTypeLabel("OUTGOING") },
  { value: "ANSWEREDINQUEUE", label: callTypeLabel("ANSWEREDINQUEUE") },
  { value: "INTERNALIN", label: callTypeLabel("INTERNALIN") },
  { value: "INTERNALOUT", label: callTypeLabel("INTERNALOUT") },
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
  project_id: string[];
  queue: string[];
  disposition: string;
}

interface CcReportFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
  /** Define o conjunto de filtros visíveis. operational = só ramal + agente. */
  variant?: "analytic" | "synthetic" | "operational";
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

export function CcReportFilters({
  filters,
  activeCount,
  onApply,
  onClear,
  variant = "analytic",
}: CcReportFiltersProps) {
  const { data: projectOptions = [] } = useProjectOptions();
  const { data: queueOptions = [] } = useQueueOptions();

  const initialFilters = useMemo<TempState>(
    () => ({
      type: (filters.type as string) ?? "ALL",
      typeMulti: parseCsv(filters.type),
      // Sintético: modo de exibição (total default). Lê do filtro vindo da URL.
      mode: deriveSyntheticMode(filters),
      extension: (filters.extension as string) ?? "",
      name: (filters.name as string) ?? "",
      project_id: parseCsv(filters.project_id),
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
      // Filtros que só existem no analítico.
      project_id:
        !isAnalytic || tempFilters.project_id.length === 0
          ? undefined
          : tempFilters.project_id.join(","),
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
          : "Refine por tipo, ramal, nome do agente e outros critérios."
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
          label="Nome agente"
          placeholder="Nome do agente..."
          value={tempFilters.name}
          onChange={(e) =>
            setTempFilters((p) => ({ ...p, name: e.target.value }))
          }
        />
        {variant === "analytic" && (
          <>
            <MultiSelect
              name="project_id"
              label="Projetos"
              value={tempFilters.project_id}
              onChange={(v: string[]) =>
                setTempFilters((p) => ({ ...p, project_id: v }))
              }
              options={projectOptions}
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
