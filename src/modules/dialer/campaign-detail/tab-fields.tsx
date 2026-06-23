/**
 * TabFields — aba "Campos dinâmicos" do detalhe da campanha.
 *
 * CRUD inline. Sem paginação (sub-recurso, lista pequena). Ordem é definida
 * por `field_order` do backend (sem drag-handle ainda — virá depois se
 * necessário).
 *
 * @module modules/dialer/campaign-detail/tab-fields
 */

"use client";

import { useState } from "react";
import { useDialerFields } from "@/hooks/use-dialer-fields";
import { useDialerCampaigns } from "@/hooks/use-dialer-campaigns";
import { FieldTable } from "./field-table";
import { FieldDialog } from "./field-dialog";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { Plus } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Field, Campaign } from "@/types/dialer";

interface TabFieldsProps {
  campaignId: string | number;
}

export function TabFields({ campaignId }: TabFieldsProps) {
  const { fields, isLoading, deleteAction } = useDialerFields(campaignId);

  const { useCampaign } = useDialerCampaigns();
  const { data: campaignRaw } = useCampaign(campaignId);
  const dialerType = (campaignRaw as Campaign | undefined)?.settings
    ?.dialer_type;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Field | null>(null);
  const [deleting, setDeleting] = useState<Field | null>(null);

  const handleNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleEdit = (f: Field) => {
    setEditing(f);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleting) return;
    try {
      await deleteAction(deleting.id);
      toast("Campo removido.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao remover.", "error");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Campos dinâmicos
          </h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Campos que o operador preenche durante a tabulação ou que vêm do
            mailing importado.
          </p>
        </div>
        <ActionBar className="!w-auto">
          <Button variant="primary" size="md" onClick={handleNew}>
            <Plus size={16} /> Novo campo
          </Button>
        </ActionBar>
      </div>

      <FieldTable
        fields={fields}
        isLoading={isLoading}
        onEdit={handleEdit}
        onDelete={setDeleting}
      />

      <FieldDialog
        open={dialogOpen}
        campaignId={campaignId}
        field={editing}
        onOpenChange={setDialogOpen}
        dialerType={dialerType}
      />

      <ConfirmWithAwareness
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDeleteConfirm}
        title="Remover campo dinâmico"
        message={
          <>
            Remover <strong>{deleting?.field_label}</strong>? O campo deixa de
            aparecer nas próximas tabulações, mas valores históricos permanecem
            registrados.
          </>
        }
        variant="danger"
        confirmText="Remover"
      />
    </div>
  );
}
