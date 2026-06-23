/**
 * PBX Relatório Sintético Page
 *
 * Relatório sintético (consolidado) de chamadas do PABX.
 *
 * Funcionalidades:
 * - Filtros por período e dimensões de agrupamento
 * - Tabela consolidada com paginação e ordenação
 * - Exportação para download
 *
 * @module views/PbxRelatorioSintetico
 */

"use client";

import { usePbxSyntheticReport } from "@/hooks/use-pbx";
import { PbxReportFilters } from "@/modules/pbx/reports/pbx-report-filters";
import { PbxSyntheticTable } from "@/modules/pbx/reports/pbx-synthetic-table";
import Pagination from "@/components/Pagination";
import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { DateRangePicker } from "@/components/DateRangePicker";
import { BASE_URL } from "@/environments";
import { ActionBar } from "@/components/ActionBar";
import { SyntheticRankingButton } from "@/modules/common/synthetic-ranking";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function PbxRelatorioSintetico() {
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
  } = usePbxSyntheticReport();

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
      `${BASE_URL}/pbx/reports/synthetic/?${params.toString()}`,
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
              reportType="pbx"
              range={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
            />
            <Button variant="outline" size="md" onClick={handleDownload}>
              Baixar
            </Button>
            <PbxReportFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
              variant="synthetic"
            />
          </ActionBar>
        }
      />
      <PbxSyntheticTable
        data={data ?? []}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
