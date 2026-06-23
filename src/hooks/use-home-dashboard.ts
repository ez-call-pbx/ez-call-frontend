/**
 * useHomeDashboard — hooks SWR para Home dashboards.
 *
 * Wrappers em torno de `homeApi.getDepartmentsWithCounts()` e
 * `homeApi.getProjectsWithCounts()`. Cache key inclui flag `mock` para
 * que alternar `?mock=1` na URL force revalidação sem F5.
 *
 * @module hooks/use-home-dashboard
 */

"use client";

import useSWR from "swr";
import { homeApi } from "@/lib/api/home";
import { useDashboardMock } from "./use-dashboard-mock";

export function useHomeDepartmentsDashboard() {
  const isMock = useDashboardMock();
  return useSWR(
    `home-departments-dashboard:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await homeApi.getDepartmentsWithCounts();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}

export function useHomeOverview() {
  const isMock = useDashboardMock();
  return useSWR(
    `home-overview:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await homeApi.getOverview();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}

export function useHomeProjectsDashboard() {
  const isMock = useDashboardMock();
  return useSWR(
    `home-projects-dashboard:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await homeApi.getProjectsWithCounts();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}
