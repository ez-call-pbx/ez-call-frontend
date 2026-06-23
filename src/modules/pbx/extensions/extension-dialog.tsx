/**
 * ExtensionDialog
 *
 * Diálogo de criação/edição de ramais do PABX.
 *
 * @module modules/pbx/extensions/extension-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { usePbxExtensions } from "@/hooks/use-pbx";
import { toast } from "@/lib/toast";
import { ExtensionForm } from "./extension-form";
import type { CreateExtensionFormValues, UpdateExtensionFormValues } from "./extension-validation";
import type { Extension } from "@/types/pbx";

// extensionId is the extension STRING (e.g., "1001"), not a UUID
interface ExtensionDialogProps {
  open: boolean;
  extensionId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function ExtensionDialog({
  open,
  extensionId,
  onOpenChange,
}: ExtensionDialogProps) {
  const { useExtension, createAction, updateAction } = usePbxExtensions();
  const { data: extension, isLoading: loadingExtension } = useExtension(
    extensionId ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!extensionId;
  const title = isEditing ? "Editar Ramal" : "Novo Ramal";
  const formId = `extension-form-${extensionId ?? "new"}`;

  const handleSubmit = async (
    data: CreateExtensionFormValues | UpdateExtensionFormValues,
  ) => {
    setIsLoading(true);
    try {
      if (isEditing && extensionId) {
        await updateAction(extensionId, data as Partial<Extension>);
        toast("Ramal atualizado.", "success");
      } else {
        await createAction(data as Partial<Extension>);
        toast("Ramal criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar ramal.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const ext = extension as Extension | undefined;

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
            disabled={isLoading}
          >
            {isEditing ? "Salvar" : "Criar Ramal"}
          </Button>
        </>
      }
    >
      {loadingExtension ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <ExtensionForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={
            ext
              ? {
                  extension: String(ext.extension ?? ""),
                  name: ext.name,
                  account_code: ext.account_code,
                  department_id: ext.department_id,
                  phone1: ext.phone1 ?? "",
                  phone2: ext.phone2 ?? "",
                  email: ext.email ?? "",
                  skype: ext.skype ?? "",
                  password: "",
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
