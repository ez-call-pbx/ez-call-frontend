/**
 * Chamadas Realizadas Page
 *
 * Listagem de registros de chamadas realizadas (saída).
 *
 * Funcionalidades:
 * - Tabela paginada de chamadas originadas (sem coluna Fila)
 * - Navegação por abas entre Entrada / Saída / Interna (CallRecordsTabs)
 * - Filtros por período, número, ramal etc.
 * - Ordenação por colunas
 *
 * @module views/CallRecordsOutgoing
 */

"use client";

import { useMemo } from "react";
import { useOutgoingCallRecords } from "@/hooks/use-call-records";
import { CallRecordTable } from "@/modules/call-records/call-record-table";
import { CallRecordsFilters } from "@/modules/call-records/call-records-filters";
import Pagination from "@/components/Pagination";
import { PageHeader } from "@/components/PageHeader";
import { ActionBar } from "@/components/ActionBar";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Button } from "@/components/Button";
import { CallRecordsTabs } from "@/modules/call-records/call-records-tabs";
import { callRecordsDownloadUrl } from "@/lib/api/call-records";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";

export default function CallRecordsOutgoing() {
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
  } = useOutgoingCallRecords();

  const records = useMemo(() => data ?? [], [data]);

  const handleDownload = () => {
    if (blockDownloadInDemo()) return;
    window.open(callRecordsDownloadUrl("outgoing", filters), "_blank");
  };

  return (
    <>
      <PageHeader
        title="Chamadas"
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
            <CallRecordsFilters
              variant="outgoing"
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      <CallRecordsTabs />

      <CallRecordTable
        variant="outgoing"
        records={records}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />

      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
