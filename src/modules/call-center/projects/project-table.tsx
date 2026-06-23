/**
 * ProjectTable
 *
 * Tabela de projetos (campanhas) do Call Center.
 *
 * @module modules/call-center/projects/project-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, Briefcase, BarChart3 } from "lucide-react";
import { ActiveStatusPill, EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Project } from "@/types/call-center";

interface ProjectTableProps {
  projects: Project[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onViewSummary?: (project: Project) => void;
  onEdit?: (project: Project) => void;
  onDelete?: (project: Project) => void;
}

export function ProjectTable({
  projects,
  isLoading = false,
  currentSort,
  onSort,
  onViewSummary,
  onEdit,
  onDelete,
}: ProjectTableProps) {
  if (isLoading) {
    return (
      <DataTable.Root>
        <DataTable.Header>
          <DataTable.HeaderRow>
            <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Agentes</DataTable.HeaderCell>
            <DataTable.HeaderCell>Status</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
          </DataTable.HeaderRow>
        </DataTable.Header>
        <DataTable.Body>
          {Array.from({ length: 5 }).map((_, i) => (
            <DataTable.Row key={`skel-project-${i}`}>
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
          ))}
        </DataTable.Body>
      </DataTable.Root>
    );
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={Briefcase}
        title="Nenhum projeto"
        description="Crie um projeto para organizar campanhas e operadores."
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
            sortKey="agents_count"
            currentSort={currentSort}
            onSort={onSort}
          >
            Agentes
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
        {projects.map((project) => (
          <DataTable.Row key={project.id}>
            <DataTable.Cell>
              <span className="text-sm font-medium text-foreground">
                {project.name}
              </span>
            </DataTable.Cell>
            <DataTable.Cell align="right">
              <span className="text-sm text-muted-foreground">
                {project.agents_count ?? 0}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <ActiveStatusPill active={!!project.active} />
            </DataTable.Cell>
            <DataTable.Cell align="right" className="text-sm font-medium">
              <div
                className="flex justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <RowActionsMenu
                  actions={[
                    ...(onViewSummary ? [{ icon: BarChart3, label: "Resumo", onClick: () => onViewSummary(project) } satisfies RowActionsMenuAction] : []),
                    ...(onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(project) } satisfies RowActionsMenuAction] : []),
                    ...(onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", onClick: () => onDelete(project) } satisfies RowActionsMenuAction] : []),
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
