/**
 * PhoneListCardGrid — visualização em cards da lista telefônica.
 *
 * Espelha `PhoneListTable`. Card não clicável — ações só pelo kebab. Sem status.
 *
 * @module modules/phone-list/phone-list-card-grid
 */

"use client";

import { Edit, Trash2, BookOpen } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState } from "@/modules/common";
import type { PhoneContact } from "@/types/phone-list";

interface PhoneListCardGridProps {
  contacts: PhoneContact[];
  isLoading?: boolean;
  onEdit?: (c: PhoneContact) => void;
  onDelete?: (c: PhoneContact) => void;
}

export function PhoneListCardGrid({
  contacts,
  isLoading = false,
  onEdit,
  onDelete,
}: PhoneListCardGridProps) {
  return (
    <EntityCardGrid
      items={contacts}
      isLoading={isLoading}
      getKey={(c) => c.id}
      empty={
        <EmptyState
          icon={BookOpen}
          title="Lista vazia"
          description="Adicione contatos à sua lista telefônica."
        />
      }
      renderItem={(contact) => ({
        title: contact.name,
        meta: `${contact.extension ?? "—"} · ${contact.email ?? "—"}`,
        actions: [
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(contact),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(contact),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
