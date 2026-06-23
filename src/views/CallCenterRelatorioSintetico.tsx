/**
 * Call Center Relatório Sintético Page
 *
 * Relatório sintético (consolidado) das chamadas do Call Center.
 *
 * Funcionalidades:
 * - Filtros por período e dimensões de agrupamento
 * - Tabela consolidada com paginação e ordenação
 * - Exportação para download
 *
 * @module views/CallCenterRelatorioSintetico
 */

"use client";

import { useCcSyntheticReport } from "@/hooks/use-call-center";
import { CcReportFilters } from "@/modules/call-center/reports/cc-report-filters";
import { CcSyntheticTable } from "@/modules/call-center/reports/cc-synthetic-table";
import { PageHeader } from "@/components/PageHeader";
import { ActionBar } from "@/components/ActionBar";
import Pagination from "@/components/Pagination";
import { Button } from "@/components/Button";
import { DateRangePicker } from "@/components/DateRangePicker";
import { BASE_URL } from "@/environments";
import { SyntheticRankingButton } from "@/modules/common/synthetic-ranking";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function CallCenterRelatorioSintetico() {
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
  } = useCcSyntheticReport();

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
      `${BASE_URL}/callcenter/reports/synthetic/?${params.toString()}`,
      "_blank",
    );
  };

  return (
    <>
      <PageHeader
        title="Relatório Sintético"
        actions={
          <ActionBar>
            <DateRangePicker
              value={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
              onValueChange={(range) => applyFilters(range)}
            />
            <SyntheticRankingButton
              reportType="cc"
              range={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
            />
            <Button variant="outline" size="md" onClick={handleDownload}>
              Baixar
            </Button>
            <CcReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="synthetic"
            />
          </ActionBar>
        }
      />
      <CcSyntheticTable
        data={data ?? []}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
