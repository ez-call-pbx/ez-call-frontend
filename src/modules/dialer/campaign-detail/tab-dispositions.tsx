/**
 * TabDispositions — aba "Tabulações" do detalhe da campanha.
 *
 * CRUD inline: lista + botão "Nova tabulação" + dialog + confirm de inativar.
 * Não é paginado (sub-recurso, lista pequena).
 *
 * @module modules/dialer/campaign-detail/tab-dispositions
 */

"use client";

import { useState } from "react";
import { useDialerDispositions } from "@/hooks/use-dialer-dispositions";
import { DispositionTable } from "./disposition-table";
import { DispositionDialog } from "./disposition-dialog";
import { DispositionTemplateDialog } from "./disposition-template-dialog";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { Plus, ClipboardList } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Disposition } from "@/types/dialer";

interface TabDispositionsProps {
  campaignId: string | number;
}

export function TabDispositions({ campaignId }: TabDispositionsProps) {
  const { dispositions, isLoading, deleteAction } =
    useDialerDispositions(campaignId);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [editing, setEditing] = useState<Disposition | null>(null);
  const [deleting, setDeleting] = useState<Disposition | null>(null);

  const handleNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleEdit = (d: Disposition) => {
    setEditing(d);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleting) return;
    try {
      await deleteAction(deleting.id);
      toast("Tabulação inativada.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao inativar.", "error");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Tabulações da campanha
          </h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Qualificações que o operador escolhe ao finalizar uma chamada.
          </p>
        </div>
        <ActionBar className="!w-auto">
          <Button variant="primary" size="md" onClick={handleNew}>
            <Plus size={16} /> Nova tabulação
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setTemplateOpen(true)}
          >
            <ClipboardList size={16} /> Adicionar modelos
          </Button>
        </ActionBar>
      </div>

      <DispositionTable
        dispositions={dispositions}
        isLoading={isLoading}
        onEdit={handleEdit}
        onDelete={setDeleting}
      />

      <DispositionDialog
        open={dialogOpen}
        campaignId={campaignId}
        disposition={editing}
        onOpenChange={setDialogOpen}
      />

      <DispositionTemplateDialog
        open={templateOpen}
        campaignId={campaignId}
        existingNames={dispositions
          .filter((d) => d.status === "ACTIVE")
          .map((d) => d.name)}
        onOpenChange={setTemplateOpen}
      />

      <ConfirmWithAwareness
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDeleteConfirm}
        title="Inativar tabulação"
        message={
          <>
            Inativar <strong>{deleting?.name}</strong>? A tabulação deixa de
            aparecer para o operador, mas o histórico que a referencia permanece
            intacto.
          </>
        }
        variant="danger"
        confirmText="Inativar"
      />
    </div>
  );
}
