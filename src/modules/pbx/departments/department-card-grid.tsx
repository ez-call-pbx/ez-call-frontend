/**
 * DepartmentCardGrid — visualização em cards dos departamentos do PABX.
 *
 * Espelha `DepartmentTable`. Card não clicável (a linha também não é).
 *
 * @module modules/pbx/departments/department-card-grid
 */

"use client";

import { Edit, Trash2, Network, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import type { Department } from "@/types/pbx";

interface DepartmentCardGridProps {
  departments: Department[];
  isLoading?: boolean;
  onViewSummary?: (d: Department) => void;
  onEdit?: (d: Department) => void;
  onDelete?: (d: Department) => void;
}

export function DepartmentCardGrid({
  departments,
  isLoading = false,
  onViewSummary,
  onEdit,
  onDelete,
}: DepartmentCardGridProps) {
  return (
    <EntityCardGrid
      items={departments}
      isLoading={isLoading}
      getKey={(d) => d.id}
      empty={
        <EmptyState
          icon={Network}
          title="Nenhum departamento"
          description="Adicione um novo departamento para começar a organizar seus ramais."
        />
      }
      renderItem={(dept) => ({
        title: dept.name,
        badge: <ActiveStatusPill active={!!dept.active} />,
        meta: `${dept.extensions_count ?? 0} ramais`,
        actions: [
          ...(onViewSummary
            ? [
                {
                  icon: BarChart3,
                  label: "Resumo",
                  onClick: () => onViewSummary(dept),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(dept),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(dept),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
