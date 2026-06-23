/**
 * QueueFormDialog
 *
 * Dialog dual (create/update) de fila de atendimento. Espelha o padrão
 * AgentDialog: footer com Buttons externos via `form={formId}`, Form interno
 * com schema zod.
 *
 * @module modules/queues/queue-form-dialog
 */

"use client";

import { useState, useMemo } from "react";
import { Dialog, Button } from "@/components";
import Loading from "@/components/Loading";
import { useQueue, useQueueActions } from "@/hooks/use-queues";
import { toast } from "@/lib/toast";
import {
  QueueForm,
  queueToFormValues,
  type QueueCreateFormValues,
  type QueueUpdateFormValues,
} from "./queue-form";
import type { Queue } from "@/types/queues";

interface QueueFormDialogProps {
  open: boolean;
  /** Extension da fila em modo edit; null = criar. */
  editingExtension: string | null;
  onOpenChange: (open: boolean) => void;
}

export function QueueFormDialog({
  open,
  editingExtension,
  onOpenChange,
}: QueueFormDialogProps) {
  const isEditing = !!editingExtension;
  const { createQueue, updateQueue } = useQueueActions();
  const { data: showResponse, isLoading: loadingQueue } = useQueue(
    isEditing && open ? editingExtension : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const queue = (showResponse?.data ?? null) as Queue | null;
  const title = isEditing ? "Editar fila" : "Nova fila";
  const formId = `queue-form-${editingExtension ?? "new"}`;

  const defaults = useMemo(
    () => (queue ? queueToFormValues(queue) : undefined),
    [queue],
  );

  const handleSubmit = async (
    data: QueueCreateFormValues | QueueUpdateFormValues,
  ) => {
    setIsSubmitting(true);
    try {
      if (isEditing && editingExtension) {
        await updateQueue(editingExtension, data);
        toast("Fila atualizada.", "success");
      } else {
        await createQueue(data);
        toast("Fila criada.", "success");
      }
      onOpenChange(false);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Erro ao salvar fila.",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="2xl"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "Salvando..."
              : isEditing
              ? "Salvar"
              : "Criar fila"}
          </Button>
        </>
      }
    >
      {isEditing && loadingQueue ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <QueueForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={defaults}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isLoading={isSubmitting}
        />
      )}
    </Dialog>
  );
}
