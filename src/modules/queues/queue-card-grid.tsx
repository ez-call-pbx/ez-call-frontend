/**
 * QueueCardGrid — visualização em cards das filas (Gestão de Filas).
 *
 * Espelha `QueueTable`: badge `DialerQueueBadge` quando a fila é gerida pelo
 * discador (e, nesse caso, Editar/Membros/Excluir ficam desabilitados). Card
 * não clicável — ações só pelo kebab. Sem coluna de status.
 *
 * @module modules/queues/queue-card-grid
 */

"use client";

import { Users, List, Edit, Trash2, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, DialerQueueBadge } from "@/modules/common";
import type { Queue } from "@/types/queues";

interface QueueCardGridProps {
  queues: Queue[];
  isLoading?: boolean;
  onViewSummary?: (q: Queue) => void;
  onViewMembers?: (q: Queue) => void;
  onEdit?: (q: Queue) => void;
  onDelete?: (q: Queue) => void;
}

export function QueueCardGrid({
  queues,
  isLoading = false,
  onViewSummary,
  onViewMembers,
  onEdit,
  onDelete,
}: QueueCardGridProps) {
  return (
    <EntityCardGrid
      items={queues}
      isLoading={isLoading}
      getKey={(q) => q.extension}
      empty={
        <EmptyState
          icon={List}
          title="Nenhuma fila cadastrada"
          description="Crie uma fila para distribuir chamadas aos operadores."
        />
      }
      renderItem={(queue) => {
        const isDialer = Boolean(queue.is_dialer);
        return {
          eyebrow: queue.extension,
          title: queue.descr || queue.extension,
          badge: isDialer ? (
            <DialerQueueBadge campaignName={queue.campaign_name} />
          ) : undefined,
          meta: `${queue.members_count ?? 0} membros`,
          actions: [
            ...(onViewSummary
              ? [
                  {
                    icon: BarChart3,
                    label: "Resumo",
                    onClick: () => onViewSummary(queue),
                  } satisfies RowActionsMenuAction,
                ]
              : []),
            ...(onEdit
              ? [
                  {
                    icon: Edit,
                    label: "Editar",
                    onClick: () => onEdit(queue),
                    disabled: isDialer,
                  } satisfies RowActionsMenuAction,
                ]
              : []),
            ...(onViewMembers
              ? [
                  {
                    icon: Users,
                    label: "Membros",
                    onClick: () => onViewMembers(queue),
                    disabled: isDialer,
                  } satisfies RowActionsMenuAction,
                ]
              : []),
            ...(onDelete
              ? [
                  {
                    icon: Trash2,
                    label: "Excluir",
                    variant: "danger",
                    onClick: () => onDelete(queue),
                    disabled: isDialer,
                  } satisfies RowActionsMenuAction,
                ]
              : []),
          ],
        };
      }}
    />
  );
}
