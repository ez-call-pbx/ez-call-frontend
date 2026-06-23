/**
 * ExtensionTable
 *
 * Tabela de ramais do PABX com ordenação e ações de linha.
 *
 * @module modules/pbx/extensions/extension-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, Phone, BarChart3 } from "lucide-react";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Extension } from "@/types/pbx";

interface ExtensionTableProps {
  extensions: Extension[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onViewSummary?: (ext: Extension) => void;
  onEdit?: (ext: Extension) => void;
  onDelete?: (ext: Extension) => void;
}

export function ExtensionTable({
  extensions,
  isLoading = false,
  currentSort,
  onSort,
  onViewSummary,
  onEdit,
  onDelete,
}: ExtensionTableProps) {
  if (!isLoading && extensions.length === 0) {
    return (
      <EmptyState
        icon={Phone}
        title="Nenhum ramal cadastrado"
        description="Adicione ramais para gerenciar a telefonia interna."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="extension"
            currentSort={currentSort}
            onSort={onSort}
          >
            Ramal
          </DataTable.HeaderCell>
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
            sortKey="department_name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Departamento
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-32" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : extensions.map((ext) => (
              <DataTable.Row key={ext.extension}>
            <DataTable.Cell>
              <span className="text-sm font-mono font-medium text-foreground">
                {ext.extension}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm text-foreground">{ext.name}</span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm text-muted-foreground">
                {ext.department_name ?? "—"}
              </span>
            </DataTable.Cell>
            <DataTable.Cell align="right" className="text-sm font-medium">
              <div
                className="flex justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <RowActionsMenu
                  actions={[
                    ...(onViewSummary ? [{ icon: BarChart3, label: "Resumo", onClick: () => onViewSummary(ext) } satisfies RowActionsMenuAction] : []),
                    ...(onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(ext) } satisfies RowActionsMenuAction] : []),
                    ...(onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", onClick: () => onDelete(ext) } satisfies RowActionsMenuAction] : []),
                  ]}
                />
              </div>
            </DataTable.Cell>
          </DataTable.Row>
        ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
