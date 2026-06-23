/**
 * PhoneListTable
 *
 * Tabela de contatos da lista telefônica.
 *
 * @module modules/phone-list/phone-list-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { RowActionsMenu, type RowActionsMenuAction } from "@/components/Dropdown";
import { Edit, Trash2, BookOpen } from "lucide-react";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { PhoneContact } from "@/types/phone-list";

interface PhoneListTableProps {
  contacts: PhoneContact[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onEdit?: (contact: PhoneContact) => void;
  onDelete?: (contact: PhoneContact) => void;
}

export function PhoneListTable({
  contacts,
  isLoading = false,
  currentSort,
  onSort,
  onEdit,
  onDelete,
}: PhoneListTableProps) {
  if (!isLoading && contacts.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Lista vazia"
        description="Adicione contatos à sua lista telefônica."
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
          <DataTable.HeaderCell>Telefone</DataTable.HeaderCell>
          <DataTable.HeaderCell>E-mail</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-32" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : contacts.map((contact) => (
          <DataTable.Row key={contact.id}>
            <DataTable.Cell>
              <span className="text-sm font-medium text-foreground">
                {contact.name}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm text-muted-foreground">
                {contact.extension ?? "—"}
              </span>
            </DataTable.Cell>
            <DataTable.Cell>
              <span className="text-sm text-muted-foreground">
                {contact.email ?? "—"}
              </span>
            </DataTable.Cell>
            <DataTable.Cell align="right" className="text-sm font-medium">
              <div
                className="flex justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <RowActionsMenu
                  actions={[
                    ...(onEdit ? [{ icon: Edit, label: "Editar", onClick: () => onEdit(contact) } satisfies RowActionsMenuAction] : []),
                    ...(onDelete ? [{ icon: Trash2, label: "Excluir", variant: "danger", onClick: () => onDelete(contact) } satisfies RowActionsMenuAction] : []),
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
