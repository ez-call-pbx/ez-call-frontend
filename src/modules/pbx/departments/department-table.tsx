/**
 * DepartmentTable
 *
 * Tabela de departamentos do PABX com ordenação e ações de linha.
 *
 * @module modules/pbx/departments/department-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, Network, BarChart3 } from "lucide-react";
import { ActiveStatusPill, EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Department } from "@/types/pbx";

interface DepartmentTableProps {
  departments: Department[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onViewSummary?: (dept: Department) => void;
  onEdit?: (dept: Department) => void;
  onDelete?: (dept: Department) => void;
}

export function DepartmentTable({
  departments,
  isLoading = false,
  currentSort,
  onSort,
  onViewSummary,
  onEdit,
  onDelete,
}: DepartmentTableProps) {
  if (!isLoading && departments.length === 0) {
    return (
      <EmptyState
        icon={Network}
        title="Nenhum departamento"
        description="Adicione um novo departamento para começar a organizar seus ramais."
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
            align="right"
            sortable={!!onSort}
            sortKey="extensions_count"
            currentSort={currentSort}
            onSort={onSort}
          >
            Ramais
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
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-10 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar
                    className="h-5 w-16 rounded-full"
                    rounded="rounded-full"
                  />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-8 w-8 ml-auto rounded-md" rounded="rounded-md" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : departments.map((dept) => (
              <DataTable.Row key={dept.id}>
            <DataTable.Cell>
              <span className="text-sm font-medium text-foreground">
                {dept.name}
              </span>
            </DataTable.Cell>
            <DataTable.Cell align="right">
              <span className="text-sm text-muted-foreground">
                {dept.extensions_count ?? 0}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <ActiveStatusPill active={!!dept.active} />
            </DataTable.Cell>
            <DataTable.Cell align="right" className="text-sm font-medium">
              <div
                className="flex justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <RowActionsMenu
                  actions={[
                    ...(onViewSummary ? [{ icon: BarChart3, label: "Resumo", onClick: () => onViewSummary(dept) } satisfies RowActionsMenuAction] : []),
                    ...(onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(dept) } satisfies RowActionsMenuAction] : []),
                    ...(onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", onClick: () => onDelete(dept) } satisfies RowActionsMenuAction] : []),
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
