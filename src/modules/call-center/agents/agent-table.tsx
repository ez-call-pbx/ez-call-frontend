/**
 * AgentTable
 *
 * Tabela de operadores (agentes) do Call Center.
 *
 * @module modules/call-center/agents/agent-table
 */

"use client";

import { useRouter } from "next/navigation";
import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, Headphones, BarChart3 } from "lucide-react";
import { ActiveStatusPill, EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Agent } from "@/types/call-center";

export const SHIFT_LABEL: Record<string, string> = {
  INTEGRAL: "Integral",
  MANHA: "Manhã",
  TARDE: "Tarde",
};

interface AgentTableProps {
  agents: Agent[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onEdit?: (agent: Agent) => void;
  onDelete?: (agent: Agent) => void;
}

export function AgentTable({
  agents,
  isLoading = false,
  currentSort,
  onSort,
  onEdit,
  onDelete,
}: AgentTableProps) {
  const router = useRouter();
  if (!isLoading && agents.length === 0) {
    return (
      <EmptyState
        icon={Headphones}
        title="Nenhum operador"
        description="Adicione operadores aos seus projetos para começar."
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
            sortKey="project_name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Projeto
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="shift"
            currentSort={currentSort}
            onSort={onSort}
          >
            Turno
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
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-32" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : agents.map((agent) => (
          <DataTable.Row key={agent.id}>
            <DataTable.Cell>
              <span className="text-sm font-mono font-medium">
                {agent.extension}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm font-medium text-foreground">
                {agent.name}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm text-muted-foreground">
                {agent.project_name ?? agent.project_id}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm">
                {SHIFT_LABEL[agent.shift] ?? agent.shift}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <ActiveStatusPill active={!!agent.active} />
            </DataTable.Cell>
            <DataTable.Cell align="right" className="text-sm font-medium">
              <div
                className="flex justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <RowActionsMenu
                  actions={[
                    {
                      icon: BarChart3,
                      label: "Resumo",
                      onClick: () =>
                        router.push(`/call-center/agents/${agent.id}/summary`),
                    } satisfies RowActionsMenuAction,
                    ...(onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(agent) } satisfies RowActionsMenuAction] : []),
                    ...(onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", onClick: () => onDelete(agent) } satisfies RowActionsMenuAction] : []),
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

