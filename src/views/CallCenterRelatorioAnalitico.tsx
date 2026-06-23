/**
 * Call Center Relatório Analítico Page
 *
 * Relatório analítico (detalhado) das chamadas do Call Center.
 *
 * Funcionalidades:
 * - Filtros por período, projeto, agente etc.
 * - Tabela detalhada com paginação e ordenação
 * - Exportação para download
 *
 * @module views/CallCenterRelatorioAnalitico
 */

"use client";

import { useCcAnalyticReport } from "@/hooks/use-call-center";
import { CcReportFilters } from "@/modules/call-center/reports/cc-report-filters";
import { CcAnalyticTable } from "@/modules/call-center/reports/cc-analytic-table";
import { PageHeader } from "@/components/PageHeader";
import { ActionBar } from "@/components/ActionBar";
import Pagination from "@/components/Pagination";
import { Button } from "@/components/Button";
import { DateRangePicker } from "@/components/DateRangePicker";
import { BASE_URL } from "@/environments";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function CallCenterRelatorioAnalitico() {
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
  } = useCcAnalyticReport();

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
      `${BASE_URL}/callcenter/reports/analytic/?${params.toString()}`,
      "_blank",
    );
  };

  return (
    <>
      <PageHeader
        title="Relatório Analítico"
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
            <CcReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="analytic"
            />
          </ActionBar>
        }
      />
      <CcAnalyticTable
        data={data ?? []}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
