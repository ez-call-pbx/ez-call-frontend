/**
 * ProcessingErrorsModal — histórico dos erros recentes do processamento.
 * Tabela de erros (ativos × resolvidos) lida de useProcessingStatus().recentErrors.
 * Aberto ao clicar na linha "Erros ativos" da seção de saúde. Admin-only (já
 * gated pela seção que o abre).
 *
 * @module modules/settings/processing-errors-modal
 */

"use client";

import { Dialog, DataTable, Badge } from "@/components";
import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/modules/common";
import { formatDateTimeShortPtBR } from "@/lib/formatters";
import { useProcessingStatus } from "@/hooks/use-processing-health";

// Rótulo PT-BR das pipelines (chaves cruas do report-generate).
const PIPELINE_LABEL: Record<string, string> = {
  tick: "Tick",
  nightly: "Noturno",
  recreate: "Reprocesso",
};

export function ProcessingErrorsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { status } = useProcessingStatus();
  const errors = status?.recentErrors ?? [];
  const activeCount = errors.filter((e) => !e.resolved).length;
  const resolvedCount = errors.length - activeCount;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Erros recentes"
      maxWidth="4xl"
    >
      {errors.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Nenhum erro recente"
          description="As pipelines de consolidação não registraram erros no período monitorado."
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge variant={activeCount > 0 ? "destructive" : "secondary"}>
              {activeCount} ativo{activeCount === 1 ? "" : "s"}
            </Badge>
            <Badge variant="secondary">
              {resolvedCount} resolvido{resolvedCount === 1 ? "" : "s"}
            </Badge>
          </div>

          <p className="mb-3 text-xs text-muted-foreground">
            Erros já superados por um reprocessamento posterior aparecem como{" "}
            <strong>resolvidos</strong> (rastro). Só os <strong>ativos</strong>{" "}
            precisam de atenção.
          </p>

          <DataTable.Root density="compact" variant="bare">
            <DataTable.Header>
              <DataTable.HeaderRow>
                <DataTable.HeaderCell>Quando</DataTable.HeaderCell>
                <DataTable.HeaderCell>Pipeline</DataTable.HeaderCell>
                <DataTable.HeaderCell>Etapa</DataTable.HeaderCell>
                <DataTable.HeaderCell>Mensagem</DataTable.HeaderCell>
                <DataTable.HeaderCell>Situação</DataTable.HeaderCell>
              </DataTable.HeaderRow>
            </DataTable.Header>
            <DataTable.Body>
              {errors.map((e) => (
                <DataTable.Row
                  key={e.id ?? `${e.pipeline}-${e.occurred_at}`}
                  className={e.resolved ? "opacity-50" : ""}
                >
                  <DataTable.Cell>
                    {formatDateTimeShortPtBR(e.occurred_at)}
                  </DataTable.Cell>
                  <DataTable.Cell>
                    {PIPELINE_LABEL[e.pipeline] ?? e.pipeline}
                  </DataTable.Cell>
                  <DataTable.Cell className="text-muted-foreground">
                    {e.stage ?? "—"}
                  </DataTable.Cell>
                  <DataTable.Cell className="max-w-xs">
                    <span className="block truncate" title={e.message ?? ""}>
                      {e.message ?? "—"}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    {e.resolved ? (
                      <Badge variant="secondary">Resolvido</Badge>
                    ) : (
                      <Badge variant="destructive">Ativo</Badge>
                    )}
                  </DataTable.Cell>
                </DataTable.Row>
              ))}
            </DataTable.Body>
          </DataTable.Root>
        </>
      )}
    </Dialog>
  );
}
