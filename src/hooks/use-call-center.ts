"use client";

import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { callCenterApi } from "@/lib/api/call-center";
import { useDashboardMock } from "./use-dashboard-mock";
import { useGenericData } from "./use-generic";
import {
  invalidateAllForPrefix,
  invalidateItemForPrefix,
} from "./use-generic-cache";
import { revalidateReloadStatus } from "./use-reload-status";
import type { Project, Pause, Agent } from "@/types/call-center";
import type {
  CcAnalyticRow,
  CcSyntheticRow,
  CcOperationalRow,
  PauseReportRow,
  UnlockReportRow,
} from "@/types/reports";

// ─── Projects ───────────────────────────────────────────────

function useCcProjectsList() {
  return useGenericData<Project>({
    fetcher: (params) => callCenterApi.listProjects(params),
    cacheKeyPrefix: "cc-projects",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

function useCcProjectActions() {
  const useProject = (id: string | null) =>
    useSWR(id ? `/callcenter/projects/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Project>) => {
    const result = await callCenterApi.createProject(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("cc-projects");
    return result.data;
  };

  const updateAction = async (id: string, data: Partial<Project>) => {
    const result = await callCenterApi.updateProject(id, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("cc-projects");
    // Revalida a chave CRUA do detalhe (useProject) — invalidateAllForPrefix só pega a lista.
    await mutate(`/callcenter/projects/${id}`);
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await callCenterApi.deleteProject(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("cc-projects", id);
  };

  return { useProject, createAction, updateAction, deleteAction };
}

export function useCcProjects() {
  return { ...useCcProjectsList(), ...useCcProjectActions() };
}

// ─── Pauses ─────────────────────────────────────────────────

function useCcPausesList() {
  return useGenericData<Pause>({
    fetcher: (params) => callCenterApi.listPauses(params),
    cacheKeyPrefix: "cc-pauses",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

function useCcPauseActions() {
  const usePause = (id: string | null) =>
    useSWR(id ? `/callcenter/pauses/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Pause>) => {
    const result = await callCenterApi.createPause(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("cc-pauses");
    return result.data;
  };

  const updateAction = async (id: string, data: Partial<Pause>) => {
    const result = await callCenterApi.updatePause(id, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("cc-pauses");
    // Revalida a chave CRUA do detalhe (usePause) — invalidateAllForPrefix só pega a lista.
    await mutate(`/callcenter/pauses/${id}`);
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await callCenterApi.deletePause(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("cc-pauses", id);
  };

  return { usePause, createAction, updateAction, deleteAction };
}

export function useCcPauses() {
  return { ...useCcPausesList(), ...useCcPauseActions() };
}

// ─── Agents ─────────────────────────────────────────────────

function useCcAgentsList() {
  return useGenericData<Agent>({
    fetcher: (params) => callCenterApi.listAgents(params),
    cacheKeyPrefix: "cc-agents",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

function useCcAgentActions() {
  const useAgent = (id: string | null) =>
    useSWR(id ? `/callcenter/agents/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Agent>) => {
    const result = await callCenterApi.createAgent(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("cc-agents");
    await revalidateReloadStatus();
    return result.data;
  };

  const updateAction = async (id: string, data: Partial<Agent>) => {
    const result = await callCenterApi.updateAgent(id, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("cc-agents");
    // useAgent(id) usa a chave CRUA `/callcenter/agents/${id}` (fora do prefixo
    // cc-agents) → invalidateAllForPrefix não a alcança e o modal reabria com o
    // detalhe stale. Revalida a chave do detalhe explicitamente.
    await mutate(`/callcenter/agents/${id}`);
    await revalidateReloadStatus();
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await callCenterApi.deleteAgent(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("cc-agents", id);
    await revalidateReloadStatus();
  };

  return { useAgent, createAction, updateAction, deleteAction };
}

export function useCcAgents() {
  return { ...useCcAgentsList(), ...useCcAgentActions() };
}

// ─── Reports ────────────────────────────────────────────────

// Datas vêm do DateRangePicker (fora do FilterDrawer). Ficam ocultas do
// contador/lista do drawer mas continuam sendo enviadas ao backend.
const REPORT_HIDDEN_DATE_FILTERS = ["start_date", "end_date"];
// Sintético: o modo de exibição (mode/only_total) não é "filtro" — não conta no badge.
const REPORT_HIDDEN_SYNTHETIC = [...REPORT_HIDDEN_DATE_FILTERS, "mode", "only_total"];

export function useCcAnalyticReport() {
  return useGenericData<CcAnalyticRow>({
    fetcher: (params) => callCenterApi.getAnalytic(params),
    cacheKeyPrefix: "cc-analytic",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
    hiddenFilterKeys: REPORT_HIDDEN_DATE_FILTERS,
    preservedOnClearKeys: REPORT_HIDDEN_DATE_FILTERS,
  });
}

export function useCcSyntheticReport() {
  return useGenericData<CcSyntheticRow>({
    fetcher: (params) => callCenterApi.getSynthetic(params),
    cacheKeyPrefix: "cc-synthetic",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
    hiddenFilterKeys: REPORT_HIDDEN_SYNTHETIC,
    preservedOnClearKeys: REPORT_HIDDEN_DATE_FILTERS,
  });
}

// Operacional: o modo (grain) não é "filtro" — não conta no badge e sobrevive ao Limpar.
const REPORT_HIDDEN_OPERATIONAL = [...REPORT_HIDDEN_DATE_FILTERS, "grain"];

export function useCcOperationalReport() {
  return useGenericData<CcOperationalRow>({
    fetcher: (params) => callCenterApi.getOperationalReport(params),
    cacheKeyPrefix: "cc-operational-report",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
    hiddenFilterKeys: REPORT_HIDDEN_OPERATIONAL,
    preservedOnClearKeys: REPORT_HIDDEN_OPERATIONAL,
  });
}

export function useCcPausesReport() {
  return useGenericData<PauseReportRow>({
    fetcher: (params) => callCenterApi.getPausesReport(params),
    cacheKeyPrefix: "cc-pauses-report",
    defaultSortBy: "start",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_HIDDEN_DATE_FILTERS,
    preservedOnClearKeys: REPORT_HIDDEN_DATE_FILTERS,
  });
}

export function useCcUnlocksReport() {
  return useGenericData<UnlockReportRow>({
    fetcher: (params) => callCenterApi.getUnlocksReport(params),
    cacheKeyPrefix: "cc-unlocks-report",
    defaultSortBy: "unlock_time",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_HIDDEN_DATE_FILTERS,
    preservedOnClearKeys: REPORT_HIDDEN_DATE_FILTERS,
  });
}

// ─── Dashboard ──────────────────────────────────────────────

export function useCcDashboard() {
  return useSWR("/dashboards/callcenter/", swrFetcher, {
    refreshInterval: 60_000,
  });
}

/**
 * Hook canônico do dashboard Call Center — espelho de `usePbxOverview()`.
 * Cache key sensível ao mock para refetch ao alternar `?mock=1`.
 */
export function useCallCenterOverview() {
  const isMock = useDashboardMock();
  return useSWR(
    `call-center-overview:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await callCenterApi.getDashboardCanonical();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}

// ─── Flat lists for selects ─────────────────────────────────

export function useProjectOptions() {
  return useSWR("/callcenter/projects/list", swrFetcher);
}

export function usePauseOptions(blockable = false) {
  // blockable=true: só pausas que podem gerar bloqueio (improdutivas + LOGIN),
  // usado pelo filtro do relatório de Desbloqueios. Default = todas as pausas
  // não-LOGIN (produtivas + improdutivas), para cadastro/projetos.
  return useSWR(
    blockable ? "/callcenter/pauses/list?blockable=1" : "/callcenter/pauses/list",
    swrFetcher,
  );
}
