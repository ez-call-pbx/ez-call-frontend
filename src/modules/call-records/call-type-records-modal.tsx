/**
 * CallTypeRecordsModal
 *
 * Modal que lista os registros de chamada de um tipo (Recebidas/Originadas/
 * Internas) de um escopo (ramal, departamento ou projeto) no dia do resumo,
 * reusando `CallRecordTable`. Aberto a partir da tabela "Por tipo de chamada"
 * dos resumos de ramal/operador/depto/projeto.
 *
 * Lê de `call_processed` via `useCallTypeRecords`. Paginação e ordenação são
 * estado local. A paginação fica SEMPRE visível (mesmo com 1 página / sem
 * registros) para sinalizar que o modal é paginado — tudo vive aqui dentro.
 *
 * @module modules/call-records/call-type-records-modal
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components";
import Pagination from "@/components/Pagination";
import { CallRecordTable } from "./call-record-table";
import {
  useCallTypeRecords,
  type CallTypeVariant,
  type CallDisposition,
  type RecordScope,
} from "@/hooks/use-call-type-records";

const VARIANT_LABEL: Record<CallTypeVariant, string> = {
  incoming: "Recebidas",
  outgoing: "Originadas",
  internal: "Internas",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant: CallTypeVariant;
  /** Escopo: 1 ramal (operador/ramal) ou entidade (depto/projeto). */
  scope: RecordScope;
  /** Rótulo do escopo p/ o título (ex.: "Ramal 1001", "Depto Comercial"). */
  scopeLabel: string;
  /** Dia do resumo (`YYYY-MM-DD`). */
  date: string;
  disposition?: CallDisposition;
}

/** `YYYY-MM-DD` → `dd/mm/aaaa` (split de string, sem `new Date` p/ evitar UTC). */
function formatDayPtBR(iso: string): string {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function CallTypeRecordsModal({
  open,
  onOpenChange,
  variant,
  scope,
  scopeLabel,
  date,
  disposition,
}: Props) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{
    sortBy: string;
    sortOrder: "ASC" | "DESC";
  }>({ sortBy: "calldate", sortOrder: "DESC" });

  const scopeKey =
    scope.kind === "extension"
      ? scope.extension
      : scope.kind === "department"
        ? scope.departmentId
        : scope.projectId;

  // (Re)abertura ou troca de recorte reseta paginação+ordem. Feito durante o
  // render (padrão oficial do React p/ "ajustar estado quando uma prop muda"),
  // comparando a assinatura atual com a anterior — sem useEffect/cascata.
  const recordSignature = open
    ? `${variant}|${disposition ?? ""}|${scope.kind}|${scopeKey ?? ""}|${date}`
    : "__closed__";
  const [prevSignature, setPrevSignature] = useState(recordSignature);
  if (recordSignature !== prevSignature) {
    setPrevSignature(recordSignature);
    if (open) {
      setPage(1);
      setSort({ sortBy: "calldate", sortOrder: "DESC" });
    }
  }

  const { records, pagination, isLoading } = useCallTypeRecords({
    variant,
    scope,
    date,
    disposition,
    page,
    sortBy: sort.sortBy,
    sortOrder: sort.sortOrder,
    enabled: open,
  });

  const dispSuffix =
    disposition === "ANSWERED"
      ? " · Atendidas"
      : disposition === "NO ANSWER"
        ? " · Não atendidas"
        : "";
  const title = `${VARIANT_LABEL[variant]} · ${scopeLabel} · ${formatDayPtBR(date)}${dispSuffix}`;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="5xl"
      footer={
        pagination ? (
          <div className="flex w-full items-center justify-end">
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              alwaysVisible
              className="mt-0 p-0 border-none bg-transparent dark:bg-transparent w-full"
            />
          </div>
        ) : undefined
      }
    >
      <CallRecordTable
        variant={variant}
        records={records}
        isLoading={isLoading}
        currentSort={sort}
        onSort={(sortBy, sortOrder) => {
          setSort({ sortBy, sortOrder });
          setPage(1);
        }}
      />
    </Dialog>
  );
}
