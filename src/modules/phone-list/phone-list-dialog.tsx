/**
 * PhoneListDialog
 *
 * Diálogo de criação/edição de contatos da lista telefônica.
 *
 * @module modules/phone-list/phone-list-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { usePhoneList } from "@/hooks/use-phone-list";
import { toast } from "@/lib/toast";
import { PhoneListForm } from "./phone-list-form";
import type { PhoneContactFormValues } from "./phone-list-validation";
import type { PhoneContact } from "@/types/phone-list";

interface PhoneListDialogProps {
  open: boolean;
  contactId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function PhoneListDialog({
  open,
  contactId,
  onOpenChange,
}: PhoneListDialogProps) {
  const { usePhoneContact, createAction, updateAction } = usePhoneList();
  const { data: contactRaw, isLoading: loadingContact } = usePhoneContact(
    contactId ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!contactId;
  const title = isEditing ? "Editar Contato" : "Novo Contato";
  const formId = `phone-list-form-${contactId ?? "new"}`;

  const contact = contactRaw as PhoneContact | undefined;

  const handleSubmit = async (data: PhoneContactFormValues) => {
    setIsLoading(true);
    try {
      if (isEditing && contactId) {
        await updateAction(contactId, {
          name: data.name,
          extension: data.extension,
          phone: data.phone || undefined,
          email: data.email || undefined,
          description: data.description || undefined,
        });
        toast("Contato atualizado.", "success");
      } else {
        await createAction({
          name: data.name,
          extension: data.extension,
          phone: data.phone || undefined,
          email: data.email || undefined,
          description: data.description || undefined,
        });
        toast("Contato criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar contato.",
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
            {isEditing ? "Salvar" : "Criar Contato"}
          </Button>
        </>
      }
    >
      {loadingContact ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <PhoneListForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={
            contact
              ? {
                  name: contact.name,
                  extension: contact.extension ?? "",
                  phone: contact.phone ?? "",
                  email: contact.email ?? "",
                  description: contact.description ?? "",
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
