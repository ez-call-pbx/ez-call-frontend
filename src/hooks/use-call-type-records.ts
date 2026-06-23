/**
 * use-call-type-records
 *
 * Busca registros de chamada de UM tipo (incoming/outgoing/internal) de UM
 * escopo (ramal, departamento ou projeto), no dia informado, lendo de
 * `call_processed` via `/call/processed/*` — MESMA fonte da tabela "Por tipo
 * de chamada" do resumo, então o modal soma exatamente a linha clicada.
 * Escopo depto/projeto é resolvido p/ ramais-membro ao vivo no backend.
 *
 * Atendidas/Não-Atendidas filtra pela coluna `answered` (1/0), idêntica à
 * definição da tabela. Usa `useSWR` direto (estado efêmero de modal).
 *
 * @module hooks/use-call-type-records
 */

"use client";

import useSWR from "swr";
import { callRecordsApi } from "@/lib/api/call-records";
import type { CallRecord } from "@/types/call-records";
import type { ApiListResponse } from "@/types/common";

export type CallTypeVariant = "incoming" | "outgoing" | "internal";
export type CallDisposition = "ANSWERED" | "NO ANSWER";

/** Escopo do modal: 1 ramal (resumo operador/ramal) ou entidade (depto/projeto). */
export type RecordScope =
  | { kind: "extension"; extension: string }
  | { kind: "department"; departmentId: string }
  | { kind: "project"; projectId: string };

const LIMIT = 20;

interface UseCallTypeRecordsArgs {
  variant: CallTypeVariant;
  scope: RecordScope;
  /** Dia no formato `YYYY-MM-DD` (a data do próprio resumo). */
  date: string;
  disposition?: CallDisposition;
  page: number;
  sortBy: string;
  sortOrder: "ASC" | "DESC";
  enabled: boolean;
}

export function useCallTypeRecords({
  variant,
  scope,
  date,
  disposition,
  page,
  sortBy,
  sortOrder,
  enabled,
}: UseCallTypeRecordsArgs) {
  const params = new URLSearchParams({
    start_date: date,
    end_date: date,
    page: String(page),
    limit: String(LIMIT),
    sort_by: sortBy,
    sort_order: sortOrder,
  });

  // Escopo → param de dimensão (lido de call_processed, roteamento ao vivo no backend).
  if (scope.kind === "extension") params.set("extension", scope.extension);
  else if (scope.kind === "department") params.set("department_id", scope.departmentId);
  else params.set("project_id", scope.projectId);

  // Atendidas/Não-Atendidas usa a COLUNA `answered` (1/0) — mesma definição da
  // tabela do resumo. NÃO usar `disposition` (BUSY/FAILED escapariam do "NO ANSWER").
  if (disposition === "ANSWERED") params.set("answered", "1");
  else if (disposition === "NO ANSWER") params.set("answered", "0");

  const qs = params.toString();

  const scopeKey =
    scope.kind === "extension"
      ? `ext:${scope.extension}`
      : scope.kind === "department"
        ? `dep:${scope.departmentId}`
        : `prj:${scope.projectId}`;

  const scopeReady =
    scope.kind === "extension"
      ? Boolean(scope.extension)
      : scope.kind === "department"
        ? Boolean(scope.departmentId)
        : Boolean(scope.projectId);

  const key =
    enabled && scopeReady && date
      ? `call-type-records:${variant}:${scopeKey}:${qs}`
      : null;

  const { data, error } = useSWR<ApiListResponse<CallRecord>>(key, async () => {
    const res =
      variant === "outgoing"
        ? await callRecordsApi.listProcessedOutgoing(qs)
        : variant === "internal"
          ? await callRecordsApi.listProcessedInternal(qs)
          : await callRecordsApi.listProcessedIncoming(qs);
    if (res.error || !res.data) {
      throw new Error(res.error ?? "Erro ao carregar registros");
    }
    return res.data;
  });

  return {
    records: data?.data ?? [],
    pagination: data?.pagination,
    isLoading: Boolean(key) && !data && !error,
    error,
  };
}
