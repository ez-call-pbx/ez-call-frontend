"use client";

import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { pbxApi } from "@/lib/api/pbx";
import { useDashboardMock } from "./use-dashboard-mock";
import { useGenericData } from "./use-generic";
import {
  invalidateAllForPrefix,
  invalidateItemForPrefix,
} from "./use-generic-cache";
import { revalidateReloadStatus } from "./use-reload-status";
import type { Department, Extension } from "@/types/pbx";
import type { PbxAnalyticRow, PbxSyntheticRow } from "@/types/reports";

// ─── Departments ────────────────────────────────────────────

function usePbxDepartmentsList() {
  return useGenericData<Department>({
    fetcher: (params) => pbxApi.listDepartments(params),
    cacheKeyPrefix: "pbx-departments",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

function usePbxDepartmentActions() {
  const useDepartment = (id: string | null) =>
    useSWR(id ? `/pbx/departments/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Department>) => {
    const result = await pbxApi.createDepartment(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-departments");
    return result.data;
  };

  const updateAction = async (id: string, data: Partial<Department>) => {
    const result = await pbxApi.updateDepartment(id, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-departments");
    // useDepartment(id) usa a chave CRUA `/pbx/departments/${id}` (fora do prefixo)
    // → invalidateAllForPrefix não a alcança e o modal reabria stale. Revalida o detalhe.
    await mutate(`/pbx/departments/${id}`);
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await pbxApi.deleteDepartment(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("pbx-departments", id);
  };

  return { useDepartment, createAction, updateAction, deleteAction };
}

export function usePbxDepartments() {
  return { ...usePbxDepartmentsList(), ...usePbxDepartmentActions() };
}

// ─── Extensions ─────────────────────────────────────────────

function usePbxExtensionsList() {
  return useGenericData<Extension>({
    fetcher: (params) => pbxApi.listExtensions(params),
    cacheKeyPrefix: "pbx-extensions",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
  });
}

function usePbxExtensionActions() {
  const useExtension = (ext: string | null) =>
    useSWR(ext ? `/pbx/extensions/${ext}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Extension>) => {
    const result = await pbxApi.createExtension(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-extensions");
    await revalidateReloadStatus();
    return result.data;
  };

  const updateAction = async (ext: string, data: Partial<Extension>) => {
    const result = await pbxApi.updateExtension(ext, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-extensions");
    // useExtension(ext) usa a chave CRUA `/pbx/extensions/${ext}` (fora do prefixo)
    // → invalidateAllForPrefix não a alcança e o modal reabria stale. Revalida o detalhe.
    await mutate(`/pbx/extensions/${ext}`);
    await revalidateReloadStatus();
    return result.data;
  };

  const deleteAction = async (ext: string) => {
    const result = await pbxApi.deleteExtension(ext);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("pbx-extensions", ext);
    await revalidateReloadStatus();
  };

  return { useExtension, createAction, updateAction, deleteAction };
}

export function usePbxExtensions() {
  return { ...usePbxExtensionsList(), ...usePbxExtensionActions() };
}

// ─── Dashboard ──────────────────────────────────────────────

export function usePbxDashboard() {
  return useSWR(
    "pbx-dashboard",
    async () => {
      const result = await pbxApi.getDashboard();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: 60_000,
    },
  );
}

/**
 * Hook canônico do dashboard PBX — consome `ModuleDashboard` via
 * `pbxApi.getDashboardCanonical()`. Cache key sensível ao mock pra
 * alternar `?mock=1` na URL forçar refetch sem F5.
 */
export function usePbxOverview() {
  const isMock = useDashboardMock();
  return useSWR(
    `pbx-overview:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await pbxApi.getDashboardCanonical();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}

// ─── Reports ────────────────────────────────────────────────

// Datas vêm do DateRangePicker (fora do FilterDrawer). Ficam ocultas do
// contador/lista do drawer mas continuam sendo enviadas ao backend.
const REPORT_HIDDEN_DATE_FILTERS = ["start_date", "end_date"];
// Sintético: o modo de exibição (mode/only_total) não é "filtro" — não conta no badge.
const REPORT_HIDDEN_SYNTHETIC = [...REPORT_HIDDEN_DATE_FILTERS, "mode", "only_total"];

export function usePbxAnalyticReport() {
  return useGenericData<PbxAnalyticRow>({
    fetcher: (params) => pbxApi.getAnalytic(params),
    cacheKeyPrefix: "pbx-analytic",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
    hiddenFilterKeys: REPORT_HIDDEN_DATE_FILTERS,
    preservedOnClearKeys: REPORT_HIDDEN_DATE_FILTERS,
  });
}

export function usePbxSyntheticReport() {
  return useGenericData<PbxSyntheticRow>({
    fetcher: (params) => pbxApi.getSynthetic(params),
    cacheKeyPrefix: "pbx-synthetic",
    defaultSortBy: "date",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_HIDDEN_SYNTHETIC,
    preservedOnClearKeys: REPORT_HIDDEN_DATE_FILTERS,
  });
}

// ─── Flat lists for selects ─────────────────────────────────

export function useDepartmentOptions() {
  return useSWR("/pbx/departments/list", swrFetcher);
}
