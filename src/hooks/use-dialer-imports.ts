/**
 * useDialerImports — imports de mailing (upload + processamento + ativação).
 *
 * Inclui o hook `useImportPolling` que faz polling do GET `/dialer/imports/{id}`
 * apenas enquanto o status é `PROCESSING` (refreshInterval=2s). Quando passa para
 * `COMPLETED` ou `FAILED`, o polling para naturalmente (refreshInterval=0).
 *
 * Padrão de polling alinhado com `use-call-records.ts` (dashboards `60_000`),
 * só que cadência mais agressiva (2s) por ser ação síncrona do usuário.
 *
 * @module hooks/use-dialer-imports
 */

"use client";

import useSWR, { mutate } from "swr";
import { swrFetcher } from "@/lib/swr";
import { dialerApi } from "@/lib/api/dialer";
import type {
  Import,
  ImportError,
  ImportMappingColumn,
  ImportPreview,
} from "@/types/dialer";

const POLL_INTERVAL_PROCESSING_MS = 2_000;

/**
 * Lista imports de uma lista de mailing. Cada item já vem com `can_activate`
 * derivado pelo backend — usar para gating do botão "Ativar".
 *
 * Sem polling automático aqui: a tabela inteira só revalida quando o usuário
 * pede explicitamente (recarrega a aba ou faz uma ação). Para acompanhar 1
 * import específico em `PROCESSING`, ver `useImportPolling`.
 */
export function useDialerImportsByList(listId: string | number | null) {
  const cacheKey = listId ? `/dialer/lists/${listId}/imports/` : null;

  const swr = useSWR<{ data: Import[]; count: number }>(cacheKey, swrFetcher, {
    revalidateIfStale: true,
  });

  return {
    imports: swr.data?.data ?? [],
    count: swr.data?.count ?? 0,
    isLoading: swr.isLoading,
    error: swr.error,
    refetch: () => mutate(cacheKey),
  };
}

/**
 * Polling dinâmico: roda a cada 2s enquanto status==='PROCESSING';
 * para quando o status estabiliza (COMPLETED/FAILED) — o backend não
 * volta a mudar sem ação do usuário.
 */
export function useImportPolling(importId: string | number | null) {
  const cacheKey = importId ? `/dialer/imports/${importId}` : null;

  const swr = useSWR<Import>(cacheKey, swrFetcher, {
    // Repete enquanto NÃO terminou: QUEUED (esperando o worker pegar) OU
    // PROCESSING. Só para em COMPLETED/FAILED. Sem o QUEUED, um import recém
    // enfileirado (estado pós-finalize) congelaria a tela "Processando".
    refreshInterval: (latest) =>
      latest?.status === "QUEUED" || latest?.status === "PROCESSING"
        ? POLL_INTERVAL_PROCESSING_MS
        : 0,
    dedupingInterval: 1_000,
  });

  return {
    importData: swr.data,
    isLoading: swr.isLoading,
    error: swr.error,
    isPolling:
      swr.data?.status === "QUEUED" || swr.data?.status === "PROCESSING",
    refetch: () => mutate(cacheKey),
  };
}

/** Preview das primeiras N linhas do arquivo. */
export function useImportPreview(
  importId: string | number | null,
  limit: number = 5,
) {
  const cacheKey = importId
    ? `/dialer/imports/${importId}/preview?limit=${limit}`
    : null;
  return useSWR<ImportPreview>(cacheKey, swrFetcher);
}

/** Linhas rejeitadas (após COMPLETED). */
export function useImportErrors(importId: string | number | null) {
  const cacheKey = importId ? `/dialer/imports/${importId}/errors` : null;
  return useSWR<{ data: ImportError[]; count: number }>(cacheKey, swrFetcher);
}

/** Actions do wizard de import — chamadas explicitamente em handlers. */
export function useDialerImportActions() {
  /** Upload temporário (sem banco) — devolve upload_token + colunas + preview. */
  const uploadTempAction = async (file: File) => {
    const result = await dialerApi.uploadTemp(file);
    if (result.error) throw new Error(result.error);
    return result.data;
  };

  /** Finalize: cria lista + import + colunas atomicamente (1 import = 1 lista). */
  const finalizeAction = async (
    campaignId: string | number,
    body: {
      list_name: string;
      upload_token: string;
      filename?: string;
      mapping: ImportMappingColumn[];
    },
  ) => {
    const result = await dialerApi.finalizeImport(campaignId, body);
    if (result.error) throw new Error(result.error);
    return result.data;
  };

  /** Etapa 6.5 — promove leads IMPORTED → READY. */
  const activateAction = async (importId: string | number) => {
    const result = await dialerApi.activateImport(importId);
    if (result.error) throw new Error(result.error);
    await mutate(`/dialer/imports/${importId}`);
    return result.data;
  };

  return { uploadTempAction, finalizeAction, activateAction };
}
