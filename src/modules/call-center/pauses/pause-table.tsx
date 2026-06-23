/**
 * PauseTable
 *
 * Tabela de tipos de pausa do Call Center.
 *
 * @module modules/call-center/pauses/pause-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, Pause as PauseIcon } from "lucide-react";
import { ActiveStatusPill, EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Pause } from "@/types/call-center";

interface PauseTableProps {
  pauses: Pause[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onEdit?: (pause: Pause) => void;
  onDelete?: (pause: Pause) => void;
}

export function PauseTable({
  pauses,
  isLoading = false,
  currentSort,
  onSort,
  onEdit,
  onDelete,
}: PauseTableProps) {
  if (!isLoading && pauses.length === 0) {
    return (
      <EmptyState
        icon={PauseIcon}
        title="Nenhuma pausa"
        description="Cadastre tipos de pausa para os operadores."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Nome
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="description"
            currentSort={currentSort}
            onSort={onSort}
          >
            Descrição
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="type"
            currentSort={currentSort}
            onSort={onSort}
          >
            Tipo
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable={!!onSort}
            sortKey="limit"
            currentSort={currentSort}
            onSort={onSort}
          >
            Limite
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable={!!onSort}
            sortKey="tolerance"
            currentSort={currentSort}
            onSort={onSort}
          >
            Tolerância
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="status"
            currentSort={currentSort}
            onSort={onSort}
          >
            Status
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-20" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-12 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-12 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : pauses.map((pause) => {
          const isLogin = pause.name === "LOGIN";
          return (
            <DataTable.Row key={pause.id}>
              <DataTable.Cell>
                <span className="text-sm font-medium text-foreground">
                  {pause.name}
                </span>
              </DataTable.Cell>
              <DataTable.Cell>
                <span className="text-sm text-muted-foreground">
                  {pause.description}
                </span>
              </DataTable.Cell>
              <DataTable.Cell>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  pause.type === "PRODUTIVO"
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                    : "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400"
                }`}>
                  {pause.type === "PRODUTIVO" ? "Produtivo" : "Improdutivo"}
                </span>
              </DataTable.Cell>
              <DataTable.Cell align="right">
                <span className="text-sm">{pause.limit}min</span>
              </DataTable.Cell>
              <DataTable.Cell align="right">
                <span className="text-sm">{pause.tolerance}min</span>
              </DataTable.Cell>
              <DataTable.Cell>
                <ActiveStatusPill active={!!pause.active} />
              </DataTable.Cell>
              <DataTable.Cell align="right" className="text-sm font-medium">
                <div
                  className="flex justify-end"
                  onClick={(e) => e.stopPropagation()}
                >
                  <RowActionsMenu
                    actions={[
                      ...(onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(pause) } satisfies RowActionsMenuAction] : []),
                      ...(onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", disabled: isLogin, onClick: () => !isLogin && onDelete(pause) } satisfies RowActionsMenuAction] : []),
                    ]}
                  />
                </div>
              </DataTable.Cell>
            </DataTable.Row>
          );
        })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
