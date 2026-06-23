/**
 * ProjectCardGrid — visualização em cards dos projetos do Call Center.
 *
 * Espelha `ProjectTable` (mesmas ações). Card não clicável (a linha da tabela
 * também não é) — ações só pelo kebab.
 *
 * @module modules/call-center/projects/project-card-grid
 */

"use client";

import { Edit, Trash2, Briefcase, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import type { Project } from "@/types/call-center";

interface ProjectCardGridProps {
  projects: Project[];
  isLoading?: boolean;
  onViewSummary?: (p: Project) => void;
  onEdit?: (p: Project) => void;
  onDelete?: (p: Project) => void;
}

export function ProjectCardGrid({
  projects,
  isLoading = false,
  onViewSummary,
  onEdit,
  onDelete,
}: ProjectCardGridProps) {
  return (
    <EntityCardGrid
      items={projects}
      isLoading={isLoading}
      getKey={(p) => p.id}
      empty={
        <EmptyState
          icon={Briefcase}
          title="Nenhum projeto"
          description="Crie um projeto para organizar campanhas e operadores."
        />
      }
      renderItem={(project) => ({
        title: project.name,
        badge: <ActiveStatusPill active={!!project.active} />,
        meta: `${project.agents_count ?? 0} agentes`,
        actions: [
          ...(onViewSummary
            ? [
                {
                  icon: BarChart3,
                  label: "Resumo",
                  onClick: () => onViewSummary(project),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(project),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(project),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
