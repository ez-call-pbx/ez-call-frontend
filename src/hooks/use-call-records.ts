"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { callRecordsApi } from "@/lib/api/call-records";
import { useGenericData } from "./use-generic";
import { useDashboardMock } from "./use-dashboard-mock";
import type { CallRecord } from "@/types/call-records";

// Datas vêm do DateRangePicker (fora do FilterDrawer).
// hiddenFilterKeys: esconde do contador/chips de filtros ativos.
// preservedOnClearKeys: ao clicar "Limpar Filtros", mantém o range escolhido
//   pelo usuário (datas são "ambiente da página", não filtro do drawer).
const REPORT_DATE_FILTERS = ["start_date", "end_date"];

export function useIncomingCallRecords() {
  return useGenericData<CallRecord>({
    fetcher: (params) => callRecordsApi.listIncoming(params),
    cacheKeyPrefix: "call-records-incoming",
    defaultSortBy: "calldate",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_DATE_FILTERS,
    preservedOnClearKeys: REPORT_DATE_FILTERS,
  });
}

export function useOutgoingCallRecords() {
  return useGenericData<CallRecord>({
    fetcher: (params) => callRecordsApi.listOutgoing(params),
    cacheKeyPrefix: "call-records-outgoing",
    defaultSortBy: "calldate",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_DATE_FILTERS,
    preservedOnClearKeys: REPORT_DATE_FILTERS,
  });
}

export function useInternalCallRecords() {
  return useGenericData<CallRecord>({
    fetcher: (params) => callRecordsApi.listInternal(params),
    cacheKeyPrefix: "call-records-internal",
    defaultSortBy: "calldate",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_DATE_FILTERS,
    preservedOnClearKeys: REPORT_DATE_FILTERS,
  });
}

export function useCallRecordsDashboard() {
  return useSWR("/dashboards/call-records/", swrFetcher, {
    refreshInterval: 60_000,
  });
}

/**
 * Hook canônico do dashboard Call Records — consome
 * `callRecordsApi.getDashboardCanonical()`. Cache key sensível ao mock.
 */
export function useCallRecordsOverview() {
  const isMock = useDashboardMock();
  return useSWR(
    `call-records-overview:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await callRecordsApi.getDashboardCanonical();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}
