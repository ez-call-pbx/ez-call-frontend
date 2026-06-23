"use client";

import useSWR, { mutate as globalMutate } from "swr";
import { queuesApi } from "@/lib/api/queues";
import { callCenterApi } from "@/lib/api/call-center";
import { pbxApi } from "@/lib/api/pbx";
import { useGenericData } from "./use-generic";
import { invalidateAllForPrefix } from "./use-generic-cache";
import { revalidateReloadStatus } from "./use-reload-status";
import { useDashboardMock } from "./use-dashboard-mock";
import type {
  Queue,
  SlaReport,
  QueueMember,
  SlaTimeseriesBucket,
  SlaTimeseriesResponse,
} from "@/types/queues";
import type { Agent } from "@/types/call-center";
import type { Extension } from "@/types/pbx";

export function useQueues() {
  return useGenericData<Queue>({
    fetcher: (params) => queuesApi.list(params),
    cacheKeyPrefix: "queues",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
  });
}

/**
 * Série temporal de SLA de UMA fila no range. Tudo vem da URL — params
 * imutáveis na página, por isso SWR direto (não `useGenericData`).
 *
 * Retorna `undefined` enquanto carrega; consumidor deve verificar com `isLoading`.
 */
export function useSlaTimeseries(
  queueId: string | null,
  startDate: string | null,
  endDate: string | null,
  bucket?: SlaTimeseriesBucket,
) {
  const key =
    queueId && startDate && endDate
      ? `sla-timeseries:${queueId}:${startDate}:${endDate}:${bucket ?? "auto"}`
      : null;

  return useSWR<SlaTimeseriesResponse | undefined>(
    key,
    async () => {
      if (!queueId || !startDate || !endDate) return undefined;
      const res = await queuesApi.slaTimeseries({
        queueId,
        startDate,
        endDate,
        bucket,
      });
      if (res.error || !res.data) {
        throw new Error(res.error ?? "Falha ao carregar evolução do SLA.");
      }
      return res.data;
    },
    { revalidateOnFocus: false },
  );
}

export function useSlaReport() {
  // Datas vêm do DateRangePicker (fora do FilterDrawer).
  // hiddenFilterKeys: esconde do contador/chips.
  // preservedOnClearKeys: "Limpar Filtros" não destrói o range escolhido.
  const REPORT_DATE_FILTERS = ["start_date", "end_date"];
  return useGenericData<SlaReport>({
    fetcher: (params) => queuesApi.listSla(params),
    cacheKeyPrefix: "queues-sla",
    defaultSortBy: "queue_name",
    defaultSortOrder: "ASC",
    hiddenFilterKeys: REPORT_DATE_FILTERS,
    preservedOnClearKeys: REPORT_DATE_FILTERS,
  });
}

/** Carrega 1 fila com config + members + settings (form de edição). */
export function useQueue(extension: string | null) {
  return useSWR(
    extension ? `queue-show-${extension}` : null,
    () => (extension ? queuesApi.getQueue(extension) : null),
    { revalidateOnFocus: false },
  );
}

export function useQueueMembers(extension: string | null) {
  return useSWR(
    extension ? `queues-members-${extension}` : null,
    () => (extension ? queuesApi.getMembers(extension) : null),
    {
      revalidateOnFocus: false,
    },
  );
}

/**
 * Ações de mutação dos membros de uma fila. As actions lançam Error em
 * falha (consumidor faz try/catch + toast — vide padrão `useCcAgents`).
 * `mutateMembers()` revalida a lista do dialog após qualquer mudança.
 */
export function useQueueMemberActions(queueExtension: string | null) {
  const mutateMembers = () =>
    queueExtension
      ? Promise.all([
          // lista de membros do dialog (chave própria)
          globalMutate(`queues-members-${queueExtension}`),
          // listagem de Gestão de Filas — atualiza a coluna `members_count`
          invalidateAllForPrefix("queues"),
        ])
      : Promise.resolve();

  const addMember = async (extension: string) => {
    if (!queueExtension) throw new Error("Queue not selected");
    const result = await queuesApi.addMember(queueExtension, extension);
    if (result.error) throw new Error(result.error);
    await mutateMembers();
    await revalidateReloadStatus();
    return result.data;
  };

  const removeMember = async (extension: string) => {
    if (!queueExtension) throw new Error("Queue not selected");
    const result = await queuesApi.removeMember(queueExtension, extension);
    if (result.error) throw new Error(result.error);
    await mutateMembers();
    await revalidateReloadStatus();
    return result.data;
  };

  const replaceMembers = async (extensions: string[]) => {
    if (!queueExtension) throw new Error("Queue not selected");
    const result = await queuesApi.replaceMembers(queueExtension, extensions);
    if (result.error) throw new Error(result.error);
    await mutateMembers();
    await revalidateReloadStatus();
    return result.data;
  };

  return { addMember, removeMember, replaceMembers, mutateMembers };
}

export interface EligibleMemberOption {
  value: string;
  label: string;
  /** Projeto (agentes) ou Departamento (extensions). */
  group: string;
}

export interface EligibleMembers {
  agents: EligibleMemberOption[];
  extensions: EligibleMemberOption[];
}

/**
 * Lista ramais elegíveis para adicionar à fila, agrupados em Agentes (callcenter)
 * e Ramais PABX. Já exclui os ramais que JÁ são membros da fila atual.
 *
 * Cada fonte é buscada apenas se o módulo correspondente estiver habilitado
 * (`callcenter` para agentes, `pbx` para extensions). Sem isso, faríamos
 * GETs desnecessários para tenants que só usam um dos módulos.
 *
 * Faz GET paginado com `limit=9999` (não há `/list/` que devolva
 * project_name/department_name por enquanto — esses só vêm do paginado).
 */
export function useEligibleQueueMembers(
  currentMembers: QueueMember[] | null,
  enabled: boolean,
  modules: { callcenter: boolean; pbx: boolean },
) {
  const swrKey =
    enabled && (modules.callcenter || modules.pbx)
      ? `queues-eligible-members:${modules.callcenter ? "1" : "0"}:${modules.pbx ? "1" : "0"}`
      : null;

  const swr = useSWR<EligibleMembers>(
    swrKey,
    async () => {
      const [agentsRes, extensionsRes] = await Promise.all([
        modules.callcenter
          ? callCenterApi.listAgents("limit=9999&page=1")
          : Promise.resolve({ data: undefined, error: undefined }),
        modules.pbx
          ? pbxApi.listExtensions("limit=9999&page=1")
          : Promise.resolve({ data: undefined, error: undefined }),
      ]);

      const agentRows: Agent[] = agentsRes.data?.data ?? [];
      const extensionRows: Extension[] = extensionsRes.data?.data ?? [];

      const memberSet = new Set(
        (currentMembers ?? []).map((m) => String(m.extension)),
      );

      const agents: EligibleMemberOption[] = agentRows
        .filter((a) => a.active && !memberSet.has(String(a.extension)))
        .map((a) => ({
          value: String(a.extension),
          label: `${a.extension} — ${a.name}`,
          group: a.project_name ?? "Sem projeto",
        }));

      const extensions: EligibleMemberOption[] = extensionRows
        .filter((e) => !memberSet.has(String(e.extension)))
        .map((e) => ({
          value: String(e.extension),
          label: `${e.extension} — ${e.name}`,
          group: e.department_name ?? "Sem departamento",
        }));

      return { agents, extensions };
    },
    { revalidateOnFocus: false },
  );

  return swr;
}

export function useQueueOptions() {
  return useSWR(
    "queues-options",
    async () => {
      const res = await queuesApi.listOptions();
      if (res.error) throw new Error(res.error);
      return res.data ?? [];
    },
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
    },
  );
}

/**
 * Hook canônico do dashboard de Filas — consome
 * `queuesApi.getDashboardCanonical()` (endpoint `/dashboards/queue/`).
 * Cache key sensível ao mock pra alternar `?mock=1` sem F5.
 */
export function useQueuesOverview() {
  const isMock = useDashboardMock();
  return useSWR(
    `queues-overview:${isMock ? "mock" : "real"}`,
    async () => {
      const result = await queuesApi.getDashboardCanonical();
      if (result.error) throw new Error(result.error);
      return result.data;
    },
    {
      refreshInterval: isMock ? 0 : 60_000,
    },
  );
}

/**
 * Mutações de fila (create/update/delete). Cada action invalida toda a
 * cache `queues` (que cobre a listagem da view `QueuesFilas`).
 */
export function useQueueActions() {
  const createQueue = async (data: object) => {
    const result = await queuesApi.createQueue(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("queues");
    await revalidateReloadStatus();
    return result.data;
  };

  const updateQueue = async (extension: string, data: object) => {
    const result = await queuesApi.updateQueue(extension, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("queues");
    // useQueue(ext) usa a chave `queue-show-${ext}` (≠ prefixo "queues") →
    // invalidateAllForPrefix não a alcança e o modal reabria stale. Revalida o detalhe.
    await globalMutate(`queue-show-${extension}`);
    await revalidateReloadStatus();
    return result.data;
  };

  const deleteQueue = async (extension: string) => {
    const result = await queuesApi.deleteQueue(extension);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("queues");
    await revalidateReloadStatus();
    return result.data;
  };

  return { createQueue, updateQueue, deleteQueue };
}
