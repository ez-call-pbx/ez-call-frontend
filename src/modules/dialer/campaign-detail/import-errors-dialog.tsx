/**
 * ImportErrorsDialog — exibe as linhas rejeitadas de um import.
 *
 * Carrega via `useImportErrors` lazy (só quando aberto). Mostra row_number,
 * error_type (badge), mensagem e os primeiros campos do `raw_data`.
 *
 * @module modules/dialer/campaign-detail/import-errors-dialog
 */

"use client";

import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { DataTable } from "@/components/DataTable";
import { useImportErrors } from "@/hooks/use-dialer-imports";
import { EmptyState } from "@/modules/common";
import Loading from "@/components/Loading";
import { AlertTriangle } from "lucide-react";
import type { Import, ImportErrorType } from "@/types/dialer";

interface ImportErrorsDialogProps {
  open: boolean;
  importItem: Import | null;
  onOpenChange: (open: boolean) => void;
}

const ERROR_TYPE_LABEL: Record<ImportErrorType, string> = {
  MISSING_PHONE: "Sem telefone",
  INVALID_PHONE: "Telefone inválido",
  UNKNOWN: "Erro desconhecido",
};

const ERROR_TYPE_CLASSES: Record<ImportErrorType, string> = {
  MISSING_PHONE:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  INVALID_PHONE:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  UNKNOWN:
    "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

export function ImportErrorsDialog({
  open,
  importItem,
  onOpenChange,
}: ImportErrorsDialogProps) {
  // Hook só dispara quando aberto + tem importItem (lazy)
  const { data, isLoading } = useImportErrors(open ? importItem?.id ?? null : null);
  const errors = data?.data ?? [];

  const rawPreview = (raw: Record<string, unknown> | undefined | null) => {
    if (!raw) return "—";
    const entries = Object.entries(raw).slice(0, 4);
    return entries.map(([k, v]) => `${k}=${String(v).slice(0, 30)}`).join(" · ");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Linhas rejeitadas — ${importItem?.filename ?? ""}`}
      maxWidth="4xl"
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Fechar
        </Button>
      }
    >
      {isLoading ? (
        <Loading />
      ) : errors.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Sem erros"
          description="Nenhuma linha foi rejeitada neste import."
        />
      ) : (
        <DataTable.Root>
          <DataTable.Header>
            <DataTable.HeaderRow>
              <DataTable.HeaderCell align="right">Linha</DataTable.HeaderCell>
              <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
              <DataTable.HeaderCell>Mensagem</DataTable.HeaderCell>
              <DataTable.HeaderCell>Dados originais</DataTable.HeaderCell>
            </DataTable.HeaderRow>
          </DataTable.Header>
          <DataTable.Body>
            {errors.map((err) => (
              <DataTable.Row key={err.id}>
                <DataTable.Cell align="right">
                  <span className="text-xs text-muted-foreground">
                    {err.row_number}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ERROR_TYPE_CLASSES[err.error_type]}`}
                  >
                    {ERROR_TYPE_LABEL[err.error_type]}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm text-foreground">
                    {err.error_message}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <code className="text-xs font-mono text-muted-foreground break-all">
                    {rawPreview(err.raw_data as Record<string, unknown>)}
                  </code>
                </DataTable.Cell>
              </DataTable.Row>
            ))}
          </DataTable.Body>
        </DataTable.Root>
      )}
    </Dialog>
  );
}
