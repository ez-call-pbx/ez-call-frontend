/**
 * CampaignDialog — diálogo de criação/edição de campanha do Discador.
 *
 * Espelha o padrão de `PauseDialog`: chama hook para carregar o item em edição,
 * exibe `Loading` enquanto carrega, delega submit para o form. Toasts cobrem
 * caminho feliz e erro.
 *
 * @module modules/dialer/campaigns/campaign-dialog
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { useDialerCampaigns } from "@/hooks/use-dialer-campaigns";
import { toast } from "@/lib/toast";
import { CampaignForm } from "./campaign-form";
import type { CampaignFormValues } from "./campaign-validation";
import type { Campaign } from "@/types/dialer";

interface CampaignDialogProps {
  open: boolean;
  campaignId: string | number | null;
  onOpenChange: (open: boolean) => void;
}

export function CampaignDialog({
  open,
  campaignId,
  onOpenChange,
}: CampaignDialogProps) {
  const router = useRouter();
  const { useCampaign, createAction, updateAction } = useDialerCampaigns();
  const { data: campaign, isLoading: loadingCampaign } = useCampaign(
    open ? campaignId : null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!campaignId;
  const title = isEditing ? "Editar campanha" : "Nova campanha";
  const formId = `campaign-form-${campaignId ?? "new"}`;

  const handleSubmit = async (data: CampaignFormValues) => {
    setIsLoading(true);
    try {
      // O <Form> compartilhado não roda zodResolver no submit (validação é por-campo via
      // SchemaContext), então os transforms do Zod não coagem o payload. Normalizamos aqui os
      // dois campos onde o TIPO importa de fato:
      //  - max_parallel_calls: NumberInput vazio guarda "" → vira null (coluna int nullable).
      //  - type_config.ivr_id (URA): Select guarda string → vira número p/ a coluna JSON type_config
      //    guardar int limpo (o Node tolera string via `ivr-${id}`, mas mantemos o tipo correto).
      const settings = { ...data.settings } as Record<string, unknown>;
      // URA exige max_parallel_calls (pacing). Sem ele a campanha fica ACTIVE mas não disca.
      // O <Form> compartilhado não roda zodResolver no submit, então reforçamos aqui.
      if (
        settings.dialer_type === "URA" &&
        (settings.max_parallel_calls === "" ||
          settings.max_parallel_calls == null)
      ) {
        toast(
          "Informe o máximo de chamadas simultâneas (pacing) para a campanha URA.",
          "error",
        );
        return; // o finally reseta isLoading
      }
      if (
        settings.max_parallel_calls === "" ||
        settings.max_parallel_calls == null
      ) {
        settings.max_parallel_calls = null;
      }
      if (settings.dialer_type === "URA" && settings.type_config) {
        const tc = settings.type_config as Record<string, unknown>;
        settings.type_config = {
          ...tc,
          ivr_id:
            tc.ivr_id != null && tc.ivr_id !== ""
              ? Number(tc.ivr_id)
              : tc.ivr_id,
        };
      }
      const payload = { ...data, settings } as unknown as Partial<Campaign>;

      if (isEditing && campaignId) {
        await updateAction(campaignId, payload);
        toast("Campanha atualizada.", "success");
        onOpenChange(false);
      } else {
        const created = await createAction(payload);
        toast("Campanha criada.", "success");
        onOpenChange(false);
        // Após criar, abre direto a página da campanha (root-relative; o basePath
        // é prefixado pelo Next). Sem id (caso degenerado), só fecha o modal.
        if (created?.id) router.push(`/dialer/campaigns/${created.id}`);
      }
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar campanha.",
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
            {isEditing ? "Salvar" : "Criar campanha"}
          </Button>
        </>
      }
    >
      {loadingCampaign && isEditing ? (
        <Loading />
      ) : (
        <CampaignForm
          formId={formId}
          defaultValues={(campaign ?? undefined) as Partial<CampaignFormValues>}
          onSubmit={handleSubmit}
          isLoading={isLoading}
          isEditing={isEditing}
        />
      )}
    </Dialog>
  );
}
