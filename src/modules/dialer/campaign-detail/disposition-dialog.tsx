/**
 * DispositionDialog — diálogo de criação/edição de tabulação.
 *
 * Recebe `campaignId` por prop (sub-recurso) e a tabulação inteira em `disposition`
 * quando em modo edit. Diferente de campanhas, não carregamos detalhe via hook
 * separado: a lista (`useDialerDispositions`) já tem todos os campos que o form
 * precisa, então passamos o objeto direto.
 *
 * @module modules/dialer/campaign-detail/disposition-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { useDialerDispositions } from "@/hooks/use-dialer-dispositions";
import { toast } from "@/lib/toast";
import { DispositionForm } from "./disposition-form";
import type { DispositionFormValues } from "./disposition-validation";
import type { Disposition } from "@/types/dialer";
import { outcomeToFlags, flagsToOutcome } from "./disposition-outcome";

interface DispositionDialogProps {
  open: boolean;
  campaignId: string | number;
  disposition: Disposition | null; // null = modo create
  onOpenChange: (open: boolean) => void;
}

export function DispositionDialog({
  open,
  campaignId,
  disposition,
  onOpenChange,
}: DispositionDialogProps) {
  const { createAction, updateAction } = useDialerDispositions(campaignId);
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!disposition;
  const title = isEditing ? "Editar tabulação" : "Nova tabulação";
  const formId = `disposition-form-${disposition?.id ?? "new"}`;
  const formDefaults = disposition
    ? {
        name: disposition.name,
        description: disposition.description ?? "",
        outcome: flagsToOutcome(disposition),
        is_recyclable: disposition.is_recyclable ?? false,
        skip_required_fields: disposition.skip_required_fields ?? false,
      }
    : undefined;

  const handleSubmit = async (data: DispositionFormValues) => {
    setIsLoading(true);
    try {
      // `outcome` vira as 5 flags; `is_recyclable` é ortogonal e fica em `rest`
      // (passa direto ao backend, não entra em outcomeToFlags).
      const { outcome, ...rest } = data;
      const payload = {
        ...rest,
        ...outcomeToFlags(outcome),
      } as Partial<Disposition>;
      if (isEditing && disposition) {
        await updateAction(disposition.id, payload);
        toast("Tabulação atualizada.", "success");
      } else {
        await createAction(payload);
        toast("Tabulação criada.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar tabulação.",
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
      <DispositionForm
        formId={formId}
        defaultValues={formDefaults}
        onSubmit={handleSubmit}
        isLoading={isLoading}
      />
    </Dialog>
  );
}
