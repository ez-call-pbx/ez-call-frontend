/**
 * QueueTable
 *
 * Tabela de filas de atendimento. Ações por linha: Membros, Editar, Excluir.
 *
 * @module modules/queues/queue-table
 */

"use client";

import { DataTable, RowActionsMenu, type RowActionsMenuAction } from "@/components";
import { Users, List, Edit, Trash2, BarChart3 } from "lucide-react";
import { EmptyState, DialerQueueBadge } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Queue } from "@/types/queues";

interface QueueTableProps {
  queues: Queue[];
  isLoading?: boolean;
  onViewSummary?: (queue: Queue) => void;
  onViewMembers: (queue: Queue) => void;
  onEdit: (queue: Queue) => void;
  onDelete: (queue: Queue) => void;
}

export function QueueTable({
  queues,
  isLoading = false,
  onViewSummary,
  onViewMembers,
  onEdit,
  onDelete,
}: QueueTableProps) {
  if (!isLoading && queues.length === 0) {
    return (
      <EmptyState
        icon={List}
        title="Nenhuma fila cadastrada"
        description="Crie uma fila para distribuir chamadas aos operadores."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Fila</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Membros</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-8 w-24 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : queues.map((queue) => {
              const isDialer = Boolean(queue.is_dialer);
              // Filas do discador são geridas pela campanha: ações de gestão
              // (editar/membros/excluir) ficam desabilitadas (backend → 422).
              const dialerAction = (
                action: RowActionsMenuAction,
              ): RowActionsMenuAction =>
                isDialer
                  ? { ...action, disabled: true, onClick: () => {} }
                  : action;

              return (
                <DataTable.Row key={queue.extension}>
                  <DataTable.Cell>
                    <div className="flex flex-col gap-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="text-sm font-medium text-foreground">
                          {queue.descr || queue.extension}
                        </span>
                        {isDialer && (
                          <DialerQueueBadge campaignName={queue.campaign_name} />
                        )}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {queue.extension}
                        {isDialer && " · Gerida pelo discador"}
                      </span>
                    </div>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm tabular-nums text-foreground">
                      {queue.members_count ?? 0}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <RowActionsMenu
                      actions={[
                        ...(onViewSummary
                          ? [
                              {
                                icon: BarChart3,
                                label: "Resumo",
                                onClick: () => onViewSummary(queue),
                              } satisfies RowActionsMenuAction,
                            ]
                          : []),
                        dialerAction({
                          icon: Edit,
                          label: "Editar",
                          onClick: () => onEdit(queue),
                        }),
                        dialerAction({
                          icon: Users,
                          label: "Membros",
                          onClick: () => onViewMembers(queue),
                        }),
                        dialerAction({
                          icon: Trash2,
                          label: "Excluir",
                          variant: "danger",
                          onClick: () => onDelete(queue),
                        }),
                      ]}
                    />
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
