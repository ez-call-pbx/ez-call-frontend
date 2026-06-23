/**
 * ExtensionCardGrid — visualização em cards dos ramais do PABX.
 *
 * Espelha `ExtensionTable` (mesmas ações). Card não clicável (a linha da tabela
 * também não é) — ações só pelo kebab.
 *
 * @module modules/pbx/extensions/extension-card-grid
 */

"use client";

import { Edit, Trash2, Phone, BarChart3 } from "lucide-react";
import { EntityCardGrid } from "@/components";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import { EmptyState } from "@/modules/common";
import type { Extension } from "@/types/pbx";

interface ExtensionCardGridProps {
  extensions: Extension[];
  isLoading?: boolean;
  onViewSummary?: (ext: Extension) => void;
  onEdit?: (ext: Extension) => void;
  onDelete?: (ext: Extension) => void;
}

export function ExtensionCardGrid({
  extensions,
  isLoading = false,
  onViewSummary,
  onEdit,
  onDelete,
}: ExtensionCardGridProps) {
  return (
    <EntityCardGrid
      items={extensions}
      isLoading={isLoading}
      getKey={(e) => e.extension}
      empty={
        <EmptyState
          icon={Phone}
          title="Nenhum ramal cadastrado"
          description="Adicione ramais para gerenciar a telefonia interna."
        />
      }
      renderItem={(ext) => ({
        eyebrow: ext.extension,
        title: ext.name,
        meta: ext.department_name ?? "—",
        actions: [
          ...(onViewSummary
            ? [
                {
                  icon: BarChart3,
                  label: "Resumo",
                  onClick: () => onViewSummary(ext),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onEdit
            ? [
                {
                  icon: Edit,
                  label: "Editar",
                  onClick: () => onEdit(ext),
                } satisfies RowActionsMenuAction,
              ]
            : []),
          ...(onDelete
            ? [
                {
                  icon: Trash2,
                  label: "Excluir",
                  variant: "danger",
                  onClick: () => onDelete(ext),
                } satisfies RowActionsMenuAction,
              ]
            : []),
        ],
      })}
    />
  );
}
