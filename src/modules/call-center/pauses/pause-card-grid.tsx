/**
 * PauseCardGrid — visualização em cards das pausas do Call Center.
 *
 * Espelha `PauseTable`: badge de status (Ativo/Inativo) + pill de tipo
 * (Produtivo/Improdutivo), Excluir desabilitado para a pausa "LOGIN". Card não
 * clicável — ações só pelo kebab.
 *
 * @module modules/call-center/pauses/pause-card-grid
 */

"use client";

import { Edit, Trash2, Pause as PauseIcon } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import type { Pause } from "@/types/call-center";

function PauseTypePill({ type }: { type: string }) {
  const productive = type === "PRODUTIVO";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        productive
          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
          : "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400"
      }`}
    >
      {productive ? "Produtivo" : "Improdutivo"}
    </span>
  );
}

interface PauseCardGridProps {
  pauses: Pause[];
  isLoading?: boolean;
  onEdit?: (p: Pause) => void;
  onDelete?: (p: Pause) => void;
}

export function PauseCardGrid({
  pauses,
  isLoading = false,
  onEdit,
  onDelete,
}: PauseCardGridProps) {
  return (
    <EntityCardGrid
      items={pauses}
      isLoading={isLoading}
      getKey={(p) => p.id}
      empty={
        <EmptyState
          icon={PauseIcon}
          title="Nenhuma pausa"
          description="Cadastre tipos de pausa para os operadores."
        />
      }
      renderItem={(pause) => ({
        title: pause.name,
        badge: (
          <>
            <ActiveStatusPill active={!!pause.active} />
            <PauseTypePill type={pause.type} />
          </>
        ),
        meta: pause.description,
        actions: [
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(pause),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  disabled: pause.name === "LOGIN",
                  onClick: () => onDelete(pause),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
