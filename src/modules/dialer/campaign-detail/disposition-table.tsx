/**
 * DispositionTable — tabela de tabulações da campanha.
 *
 * Mostra: ordem, nome, ação, flags (5 ícones), status, ações. Sem paginação
 * (sub-recurso, lista pequena). Tabela ordenada por display_order no backend.
 *
 * @module modules/dialer/campaign-detail/disposition-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import {
  RowActionsMenu,
  type RowActionsMenuAction,
} from "@/components/Dropdown";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Edit, Trash2, ListChecks } from "lucide-react";
import type { Disposition } from "@/types/dialer";
import { flagsToOutcome, OUTCOME_META } from "./disposition-outcome";

interface DispositionTableProps {
  dispositions: Disposition[];
  isLoading?: boolean;
  onEdit: (disposition: Disposition) => void;
  onDelete: (disposition: Disposition) => void;
}

export function DispositionTable({
  dispositions,
  isLoading = false,
  onEdit,
  onDelete,
}: DispositionTableProps) {
  if (!isLoading && dispositions.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Nenhuma tabulação"
        description="Crie qualificações que o operador usará ao finalizar uma chamada."
      />
    );
  }

  const buildActions = (
    disposition: Disposition,
  ): RowActionsMenuAction[] => [
    {
      icon: Edit,
      label: "Editar",
      onClick: () => onEdit(disposition),
    },
    {
      icon: Trash2,
      label: "Inativar",
      variant: "danger",
      onClick: () => onDelete(disposition),
    },
  ];

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell align="right">#</DataTable.HeaderCell>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          <DataTable.HeaderCell>Resultado</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-6 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-32" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : dispositions.map((d) => (
              <DataTable.Row key={d.id}>
                <DataTable.Cell align="right">
                  <span className="text-xs text-muted-foreground">
                    {d.display_order}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <div>
                    <span className="text-sm font-medium text-foreground">
                      {d.name}
                    </span>
                    {d.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {d.description}
                      </p>
                    )}
                  </div>
                </DataTable.Cell>
                <DataTable.Cell>
                  {(() => {
                    const meta = OUTCOME_META[flagsToOutcome(d)];
                    return (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${meta.pillClass}`}
                      >
                        {meta.label}
                      </span>
                    );
                  })()}
                </DataTable.Cell>
                <DataTable.Cell>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      d.status === "ACTIVE"
                        ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                        : "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400"
                    }`}
                  >
                    {d.status === "ACTIVE" ? "Ativa" : "Inativa"}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <RowActionsMenu actions={buildActions(d)} />
                </DataTable.Cell>
              </DataTable.Row>
            ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
