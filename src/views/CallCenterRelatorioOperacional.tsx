/**
 * Call Center Relatório Operacional Page
 *
 * Relatório operacional (jornada) do Call Center — tempo logado, pausas e índices
 * de ocupação por agente. Centrado em eventos, não em chamadas; inclui o agente
 * logado-ocioso (sem chamada) que o Sintético omite.
 *
 * Funcionalidades:
 * - Seletor de modo (pill): Consolidado (1 linha/agente) | Por período (linha/agente/dia + subtotal)
 * - Filtros por período + ramal/agente, paginação e ordenação
 * - Exportação para download (XLSX)
 *
 * @module views/CallCenterRelatorioOperacional
 */

"use client";

import { useEffect } from "react";
import { useCcOperationalReport } from "@/hooks/use-call-center";
import { CcReportFilters } from "@/modules/call-center/reports/cc-report-filters";
import { CcOperationalTable } from "@/modules/call-center/reports/cc-operational-table";
import { PageHeader } from "@/components/PageHeader";
import { ActionBar } from "@/components/ActionBar";
import Pagination from "@/components/Pagination";
import { Button } from "@/components/Button";
import { Tabs } from "@/components/Tabs";
import { DateRangePicker } from "@/components/DateRangePicker";
import { usePreference } from "@/lib/preferences";
import { BASE_URL } from "@/environments";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function CallCenterRelatorioOperacional() {
  const {
    data,
    isLoading,
    pagination,
    goToPage,
    filters,
    activeFiltersCount,
    applyFilters,
    clearFilters,
    sorts,
    applySort,
  } = useCcOperationalReport();

  // Modo persistido por usuário; o valor efetivo vem do filtro (URL) com fallback na preferência.
  const [grainPref, setGrainPref] = usePreference<string>(
    "call-center.operational.grain",
    "consolidated",
  );
  const grain: "consolidated" | "daily" =
    (filters.grain as string) === "daily" ||
    (filters.grain === undefined && grainPref === "daily")
      ? "daily"
      : "consolidated";

  // Sincroniza a preferência salva no filtro (1x no mount) p/ o backend receber o grão certo.
  useEffect(() => {
    if (filters.grain === undefined && grainPref !== "consolidated") {
      applyFilters({ grain: grainPref });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync único no mount
  }, []);

  const handleGrainChange = (v: string) => {
    const g = v === "daily" ? "daily" : "consolidated";
    setGrainPref(g);
    applyFilters({ grain: g });
  };

  const handleDownload = () => {
    if (blockDownloadInDemo()) return;
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        params.append(k, String(v));
      }
    });
    if (!params.has("grain")) params.append("grain", grain);
    params.append("download", "true");
    window.open(
      `${BASE_URL}/callcenter/reports/operational/?${params.toString()}`,
      "_blank",
    );
  };

  return (
    <>
      <PageHeader
        title="Relatório Operacional"
        actions={
          <ActionBar>
            <Tabs
              value={grain}
              onValueChange={handleGrainChange}
              variant="pill"
            >
              <Tabs.List className="p-0">
                <Tabs.Trigger value="consolidated">Consolidado</Tabs.Trigger>
                <Tabs.Trigger value="daily">Por período</Tabs.Trigger>
              </Tabs.List>
            </Tabs>
            <DateRangePicker
              value={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
              onValueChange={(range) => applyFilters(range)}
            />
            <Button variant="outline" size="md" onClick={handleDownload}>
              Baixar
            </Button>
            <CcReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="operational"
            />
          </ActionBar>
        }
      />
      <CcOperationalTable
        data={data ?? []}
        grain={grain}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
