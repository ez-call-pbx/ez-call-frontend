/**
 * AgentCardGrid — visualização em cards dos operadores do Call Center.
 *
 * Espelha `AgentTable`: ação "Resumo" via router próprio (igual à tabela),
 * Editar/Excluir condicionais. Card não clicável (a linha também não é).
 *
 * @module modules/call-center/agents/agent-card-grid
 */

"use client";

import { useRouter } from "next/navigation";
import { Edit, Trash2, Headphones, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import { SHIFT_LABEL } from "./agent-table";
import type { Agent } from "@/types/call-center";

interface AgentCardGridProps {
  agents: Agent[];
  isLoading?: boolean;
  onEdit?: (a: Agent) => void;
  onDelete?: (a: Agent) => void;
}

export function AgentCardGrid({
  agents,
  isLoading = false,
  onEdit,
  onDelete,
}: AgentCardGridProps) {
  const router = useRouter();

  return (
    <EntityCardGrid
      items={agents}
      isLoading={isLoading}
      getKey={(a) => a.id}
      empty={
        <EmptyState
          icon={Headphones}
          title="Nenhum operador"
          description="Adicione operadores aos seus projetos para começar."
        />
      }
      renderItem={(agent) => ({
        eyebrow: agent.extension,
        title: agent.name,
        badge: <ActiveStatusPill active={!!agent.active} />,
        meta: `${SHIFT_LABEL[agent.shift] ?? agent.shift} · ${
          agent.project_name ?? agent.project_id
        }`,
        actions: [
          {
            icon: BarChart3,
            label: "Resumo",
            onClick: () => router.push(`/call-center/agents/${agent.id}/summary`),
          } satisfies RowActionsMenuAction,
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(agent),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(agent),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
