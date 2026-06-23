/**
 * LeadDialog — modal "Novo lead" (criação manual). Busca mailings + campos
 * dinâmicos da campanha e delega o form ao LeadForm. Transforma o form em
 * payload da API (list_id|list_name, phones, field_values) e chama createLead.
 *
 * @module modules/dialer/campaign-detail/lead-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { toast } from "@/lib/toast";
import { useDialerLists } from "@/hooks/use-dialer-lists";
import { useDialerFields } from "@/hooks/use-dialer-fields";
import { useDialerLeadActions } from "@/hooks/use-dialer-leads";
import { LeadForm } from "./lead-form";
import type { LeadFormValues } from "@/types/dialer";

interface LeadDialogProps {
  open: boolean;
  campaignId: string | number;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function LeadDialog({
  open,
  campaignId,
  onOpenChange,
  onCreated,
}: LeadDialogProps) {
  const { lists } = useDialerLists(campaignId);
  const { fields } = useDialerFields(campaignId);
  const { createLeadAction } = useDialerLeadActions();
  const [isLoading, setIsLoading] = useState(false);
  const formId = "lead-form-new";

  const mailingOptions = lists.map((l) => ({
    value: String(l.id),
    label: l.name,
  }));

  // Só campos de origem IMPORTED no modal de lead — o valor vem COM o lead.
  // Os CUSTOM são preenchidos pelo agente (form do operador, feature futura).
  const importedFields = fields.filter((f) => f.source === "IMPORTED");

  const handleSubmit = async (data: LeadFormValues) => {
    const phones = data.phones
      .filter((p) => p.number.trim() !== "")
      .map((p, i) => ({ number: p.number.trim(), priority: i + 1 }));

    if (phones.length === 0) {
      toast("Informe ao menos um telefone válido.", "error");
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        ...(data.list_mode === "existing"
          ? { list_id: data.list_id }
          : { list_name: data.list_name }),
        name: data.name || undefined,
        document: data.document || undefined,
        email: data.email || undefined,
        external_reference: data.external_reference || undefined,
        phones,
        field_values: data.field_values ?? {},
      };

      await createLeadAction(campaignId, payload);
      toast("Lead criado.", "success");
      onCreated();
      onOpenChange(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao criar lead.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Novo lead"
      maxWidth="md"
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
            {isLoading ? "Criando..." : "Criar lead"}
          </Button>
        </>
      }
    >
      <LeadForm
        formId={formId}
        mailingOptions={mailingOptions}
        dynamicFields={importedFields}
        onSubmit={handleSubmit}
      />
    </Dialog>
  );
}
