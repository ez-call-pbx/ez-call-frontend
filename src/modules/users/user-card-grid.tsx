/**
 * UserCardGrid — visualização em cards dos usuários do sistema.
 *
 * Espelha `UserTable`: badge Ativo/Inativo; usuário ADMIN não tem ações
 * (Editar/Excluir) — igual à tabela. Card não clicável — ações só pelo kebab.
 *
 * @module modules/users/user-card-grid
 */

"use client";

import { Edit, Trash2, Users as UsersIcon } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState, ActiveStatusPill } from "@/modules/common";
import type { SystemUser } from "@/types/user";

interface UserCardGridProps {
  users: SystemUser[];
  isLoading?: boolean;
  onEdit?: (u: SystemUser) => void;
  onDelete?: (u: SystemUser) => void;
}

export function UserCardGrid({
  users,
  isLoading = false,
  onEdit,
  onDelete,
}: UserCardGridProps) {
  return (
    <EntityCardGrid
      items={users}
      isLoading={isLoading}
      getKey={(u) => u.id}
      empty={
        <EmptyState
          icon={UsersIcon}
          title="Nenhum usuário"
          description="Adicione usuários para conceder acesso ao sistema."
        />
      }
      renderItem={(user) => {
        const isAdmin = user.role_alias === "ADMIN";
        return {
          eyebrow: user.username,
          title: user.name,
          badge: <ActiveStatusPill active={!!user.active} />,
          meta: `${user.email} · ${user.role?.name ?? user.role_alias ?? "—"}`,
          actions: [
            ...(!isAdmin && onEdit
              ? [
                  {
                    icon: Edit,
                    label: "Editar",
                    onClick: () => onEdit(user),
                  } satisfies RowActionsMenuAction,
                ]
              : []),
            ...(!isAdmin && onDelete
              ? [
                  {
                    icon: Trash2,
                    label: "Excluir",
                    variant: "danger",
                    onClick: () => onDelete(user),
                  } satisfies RowActionsMenuAction,
                ]
              : []),
          ],
        };
      }}
    />
  );
}
