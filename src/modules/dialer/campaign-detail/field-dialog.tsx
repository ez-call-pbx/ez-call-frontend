/**
 * FieldDialog — diálogo de criação/edição de campo dinâmico.
 *
 * @module modules/dialer/campaign-detail/field-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { useDialerFields } from "@/hooks/use-dialer-fields";
import { toast } from "@/lib/toast";
import { FieldForm } from "./field-form";
import type {
  FieldCreateFormValues,
  FieldUpdateFormValues,
} from "./field-validation";
import type { Field, DialerType } from "@/types/dialer";

interface FieldDialogProps {
  open: boolean;
  campaignId: string | number;
  field: Field | null; // null = modo create
  onOpenChange: (open: boolean) => void;
  dialerType?: DialerType;
}

export function FieldDialog({
  open,
  campaignId,
  field,
  onOpenChange,
  dialerType,
}: FieldDialogProps) {
  const { createAction, updateAction } = useDialerFields(campaignId);
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!field;
  const mode: "create" | "update" = isEditing ? "update" : "create";
  const title = isEditing ? "Editar campo" : "Novo campo dinâmico";
  const formId = `field-form-${field?.id ?? "new"}`;

  const handleSubmit = async (
    data: FieldCreateFormValues | FieldUpdateFormValues,
  ) => {
    setIsLoading(true);
    try {
      if (isEditing && field) {
        await updateAction(field.id, data as Partial<Field>);
        toast("Campo atualizado.", "success");
      } else {
        await createAction(data as Partial<Field>);
        toast("Campo criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar campo.",
        "error",
      );
    } finally {
      setIsLoading(false);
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
            disabled={isLoading}
          >
            {isEditing ? "Salvar" : "Criar"}
          </Button>
        </>
      }
    >
      <FieldForm
        mode={mode}
        formId={formId}
        dialerType={dialerType}
        defaultValues={
          field
            ? { ...field, options: field.options ?? [] }
            : undefined
        }
        onSubmit={handleSubmit}
        isLoading={isLoading}
      />
    </Dialog>
  );
}
