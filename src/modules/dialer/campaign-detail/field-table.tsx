/**
 * FieldTable — tabela de campos dinâmicos da campanha.
 *
 * Colunas: ordem, label, tipo, origem, flags, status, ações.
 *
 * @module modules/dialer/campaign-detail/field-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import {
  RowActionsMenu,
  type RowActionsMenuAction,
} from "@/components/Dropdown";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Edit, Trash2, FormInput, Eye, Lock, Star } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Field, FieldType } from "@/types/dialer";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/Tooltip";
interface FieldTableProps {
  fields: Field[];
  isLoading?: boolean;
  onEdit: (field: Field) => void;
  onDelete: (field: Field) => void;
}

const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  TEXT: "Texto",
  TEXTAREA: "Texto longo",
  NUMBER: "Número",
  DATE: "Data",
  DATETIME: "Data e hora",
  BOOLEAN: "Sim/Não",
  EMAIL: "E-mail",
  DOCUMENT: "Documento",
  SELECT: "Lista",
};

const STATUS_CLASSES: Record<Field["status"], string> = {
  ACTIVE:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  INACTIVE: "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
  REMOVED: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};

const STATUS_LABEL: Record<Field["status"], string> = {
  ACTIVE: "Ativo",
  INACTIVE: "Inativo",
  REMOVED: "Removido",
};

const FLAG_ICONS: ReadonlyArray<{
  key: keyof Pick<
    Field,
    "is_visible_to_agent" | "is_editable_by_agent" | "is_required_on_tabulation"
  >;
  icon: LucideIcon;
  label: string;
  activeClass: string;
}> = [
  {
    key: "is_visible_to_agent",
    icon: Eye,
    label: "Visível ao agente",
    activeClass: "text-blue-600 dark:text-blue-400",
  },
  {
    key: "is_editable_by_agent",
    icon: Lock,
    label: "Editável pelo agente",
    activeClass: "text-foreground",
  },
  {
    key: "is_required_on_tabulation",
    icon: Star,
    label: "Obrigatório",
    activeClass: "text-amber-600 dark:text-amber-400",
  },
];

export function FieldTable({
  fields,
  isLoading = false,
  onEdit,
  onDelete,
}: FieldTableProps) {
  if (!isLoading && fields.length === 0) {
    return (
      <EmptyState
        icon={FormInput}
        title="Nenhum campo"
        description="Crie campos dinâmicos que o operador preencherá durante a tabulação."
      />
    );
  }

  const buildActions = (field: Field): RowActionsMenuAction[] => [
    {
      icon: Edit,
      label: "Editar",
      onClick: () => onEdit(field),
    },
    {
      icon: Trash2,
      label: "Remover",
      variant: "danger",
      onClick: () => onDelete(field),
    },
  ];

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell align="right">#</DataTable.HeaderCell>
          <DataTable.HeaderCell>Label</DataTable.HeaderCell>
          <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
          <DataTable.HeaderCell>Origem</DataTable.HeaderCell>
          <DataTable.HeaderCell>Flags</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: 7 }).map((__, j) => (
                  <DataTable.Cell
                    key={j}
                    align={j === 0 || j === 6 ? "right" : undefined}
                  >
                    <SkeletonBar
                      className={`h-4 w-${j === 0 || j === 6 ? "8 ml-auto" : "24"}`}
                    />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : fields.map((f) => (
              <DataTable.Row key={f.id}>
                <DataTable.Cell align="right">
                  <span className="text-xs text-muted-foreground">
                    {f.field_order}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-medium text-foreground">
                    {f.field_label}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm text-muted-foreground">
                    {FIELD_TYPE_LABEL[f.field_type]}
                  </span>
                  {f.field_type === "SELECT" && f.options && (
                    <p className="text-xs text-muted-foreground/70 mt-0.5">
                      {f.options.length} opção(ões)
                    </p>
                  )}
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    {f.source}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <div className="flex items-center gap-1.5">
                    {FLAG_ICONS.map(
                      ({ key, icon: Icon, label, activeClass }) => (
                        <Tooltip key={key} content={label}>
                          <span
                            key={key}
                            title={label}
                            className={
                              f[key]
                                ? cn(activeClass, "p-2 bg-muted rounded-full")
                                : "text-muted-foreground/30 p-2 bg-muted rounded-full"
                            }
                          >
                            <Icon size={16} />
                          </span>
                        </Tooltip>
                      ),
                    )}
                  </div>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_CLASSES[f.status]}`}
                  >
                    {STATUS_LABEL[f.status]}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <RowActionsMenu actions={buildActions(f)} />
                </DataTable.Cell>
              </DataTable.Row>
            ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
