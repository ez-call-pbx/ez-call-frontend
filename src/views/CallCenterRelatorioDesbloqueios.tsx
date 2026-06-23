/**
 * Call Center Relatório de Desbloqueios Page
 *
 * Relatório de desbloqueios de agentes/operadores realizados.
 *
 * Funcionalidades:
 * - Filtros por período e agente
 * - Tabela com paginação e ordenação
 * - Exportação para download
 *
 * @module views/CallCenterRelatorioDesbloqueios
 */

"use client";

import { useCcUnlocksReport } from "@/hooks/use-call-center";
import { CcUnlocksReportFilters } from "@/modules/call-center/reports/cc-unlocks-report-filters";
import { CcUnlocksTable } from "@/modules/call-center/reports/cc-unlocks-table";
import { PageHeader } from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { DateRangePicker } from "@/components/DateRangePicker";
import { BASE_URL } from "@/environments";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function CallCenterRelatorioDesbloqueios() {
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
  } = useCcUnlocksReport();

  const handleDownload = () => {
    if (blockDownloadInDemo()) return;
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        params.append(k, String(v));
      }
    });
    params.append("download", "true");
    window.open(
      `${BASE_URL}/callcenter/reports/unlocks/?${params.toString()}`,
      "_blank",
    );
  };

  return (
    <>
      <PageHeader
        title="Desbloqueios"
        actions={
          <ActionBar>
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
            <CcUnlocksReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />
      <CcUnlocksTable
        data={data ?? []}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
