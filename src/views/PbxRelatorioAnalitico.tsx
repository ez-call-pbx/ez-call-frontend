/**
 * PBX Relatório Analítico Page
 *
 * Relatório analítico (detalhado) de chamadas do PABX.
 *
 * Funcionalidades:
 * - Filtros por período, ramal, departamento etc.
 * - Tabela detalhada com paginação e ordenação
 * - Exportação para download
 *
 * @module views/PbxRelatorioAnalitico
 */

"use client";

import { usePbxAnalyticReport } from "@/hooks/use-pbx";
import { PbxReportFilters } from "@/modules/pbx/reports/pbx-report-filters";
import { PbxAnalyticTable } from "@/modules/pbx/reports/pbx-analytic-table";
import Pagination from "@/components/Pagination";
import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { DateRangePicker } from "@/components/DateRangePicker";
import { BASE_URL } from "@/environments";
import { ActionBar } from "@/components/ActionBar";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function PbxRelatorioAnalitico() {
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
  } = usePbxAnalyticReport();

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
      `${BASE_URL}/pbx/reports/analytic/?${params.toString()}`,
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
            <PbxReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="analytic"
            />
          </ActionBar>
        }
      />
      <PbxAnalyticTable
        data={data ?? []}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
