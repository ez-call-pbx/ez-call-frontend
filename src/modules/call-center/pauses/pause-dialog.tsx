/**
 * PauseDialog
 *
 * Diálogo de criação/edição de pausas do Call Center.
 *
 * @module modules/call-center/pauses/pause-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { useCcPauses } from "@/hooks/use-call-center";
import { toast } from "@/lib/toast";
import { PauseForm } from "./pause-form";
import type { PauseFormValues } from "./pause-validation";
import type { Pause } from "@/types/call-center";

interface PauseDialogProps {
  open: boolean;
  pauseId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function PauseDialog({ open, pauseId, onOpenChange }: PauseDialogProps) {
  const { usePause, createAction, updateAction } = useCcPauses();
  const { data: pause, isLoading: loadingPause } = usePause(pauseId ?? null);
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!pauseId;
  const title = isEditing ? "Editar Pausa" : "Nova Pausa";
  const formId = `pause-form-${pauseId ?? "new"}`;

  const p = pause as Pause | undefined;
  const isLogin = p?.name === "LOGIN";

  const handleSubmit = async (data: PauseFormValues) => {
    setIsLoading(true);
    try {
      if (isEditing && pauseId) {
        await updateAction(pauseId, data);
        toast("Pausa atualizada.", "success");
      } else {
        await createAction(data);
        toast("Pausa criada.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao salvar pausa.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="3xl"
      footer={
        <>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            variant="secondary"
            size="md"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            disabled={isLoading || isLogin}
          >
            {isEditing ? "Salvar" : "Criar Pausa"}
          </Button>
        </>
      }
    >
      {loadingPause ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <PauseForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          isLogin={isLogin}
          defaultValues={
            p
              ? {
                  name: p.name,
                  description: p.description,
                  type: p.type,
                  limit: p.limit,
                  tolerance: p.tolerance,
                  active: p.active,
                  projects: p.projects ?? [],
                }
              : undefined
          }
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isLoading={isLoading}
        />
      )}
    </Dialog>
  );
}
