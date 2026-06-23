/**
 * UserTable
 *
 * Tabela de usuários do sistema com ordenação e ações de linha.
 *
 * @module modules/users/user-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, Users } from "lucide-react";
import { ActiveStatusPill, EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { SystemUser } from "@/types/user";

interface UserTableProps {
  users: SystemUser[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onEdit?: (user: SystemUser) => void;
  onDelete?: (user: SystemUser) => void;
}

export function UserTable({
  users,
  isLoading = false,
  currentSort,
  onSort,
  onEdit,
  onDelete,
}: UserTableProps) {
  if (!isLoading && users.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Nenhum usuário"
        description="Adicione usuários para conceder acesso ao sistema."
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
          <DataTable.HeaderCell>E-mail</DataTable.HeaderCell>
          <DataTable.HeaderCell>Usuário</DataTable.HeaderCell>
          <DataTable.HeaderCell>Perfil</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`user-skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-32" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-5 w-14 rounded-full" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-8 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : users.map((user) => {
          const isAdmin = user.role_alias === "ADMIN";

          return (
            <DataTable.Row key={user.id}>
              <DataTable.Cell>
                <span className="text-sm font-medium text-foreground">
                  {user.name}
                </span>
              </DataTable.Cell>
              <DataTable.Cell>
                <span className="text-sm text-muted-foreground">
                  {user.email}
                </span>
              </DataTable.Cell>
              <DataTable.Cell>
                <span className="text-sm text-muted-foreground">
                  {user.username}
                </span>
              </DataTable.Cell>
              <DataTable.Cell>
                <span className="text-sm text-muted-foreground">
                  {user.role?.name ?? user.role_alias ?? "—"}
                </span>
              </DataTable.Cell>
              <DataTable.Cell>
                <ActiveStatusPill active={!!user.active} />
              </DataTable.Cell>
              <DataTable.Cell align="right" className="text-sm font-medium">
                <div
                  className="flex justify-end"
                  onClick={(e) => e.stopPropagation()}
                >
                  <RowActionsMenu
                    actions={[
                      ...(!isAdmin && onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(user) } satisfies RowActionsMenuAction] : []),
                      ...(!isAdmin && onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", onClick: () => onDelete(user) } satisfies RowActionsMenuAction] : []),
                    ]}
                  />
                </div>
              </DataTable.Cell>
            </DataTable.Row>
          );
        })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
