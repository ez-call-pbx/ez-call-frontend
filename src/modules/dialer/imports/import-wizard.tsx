/**
 * ImportWizard — Dialog controlado em 4 steps (Upload → Preview → Mapping → Activate).
 *
 * Tabs Radix `variant="pill"` apenas como indicador visual (steps com `disabled`
 * desabilitam clique). Navegação real é via botões "Próximo/Voltar" dentro de
 * cada step — evita pular passos e perder estado.
 *
 * Estado global do wizard via `useState<WizardState>` no topo; cada step recebe
 * `state` + `setState(patch)`. Fechar o Dialog descarta tudo (o import já criado
 * fica como rascunho no banco — Etapa 6.5 cria a entrada `UPLOADED`/`MAPPED` no
 * banco no momento do upload; se o usuário não ativar, ela continua lá).
 *
 * @module modules/dialer/imports/import-wizard
 */

"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Tabs } from "@/components/Tabs";
import { mutate } from "swr";
import { StepUpload } from "./step-upload";
import { StepPreview } from "./step-preview";
import { StepMapping } from "./step-mapping";
import { StepActivate } from "./step-activate";
import {
  type WizardState,
  type WizardStep,
  wizardInitialState,
} from "./wizard-types";

interface ImportWizardProps {
  open: boolean;
  campaignId: string | number;
  onOpenChange: (open: boolean) => void;
}

const TAB_ORDER: WizardStep[] = ["upload", "preview", "mapping", "activate"];
const TAB_LABEL: Record<WizardStep, string> = {
  upload: "1. Upload",
  preview: "2. Preview",
  mapping: "3. Mapeamento",
  activate: "4. Ativar",
};

export function ImportWizard({
  open,
  campaignId,
  onOpenChange,
}: ImportWizardProps) {
  const [step, setStep] = useState<WizardStep>("upload");
  const [state, setStateRaw] = useState<WizardState>(wizardInitialState);

  const setState = (patch: Partial<WizardState>) =>
    setStateRaw((prev) => ({ ...prev, ...patch }));

  // Resetar quando abre (estado vive no cliente até o finalize)
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset controlado ao abrir o wizard
      setStateRaw(wizardInitialState);
      setStep("upload");
    }
  }, [open]);

  const handleClose = () => {
    onOpenChange(false);
    // Invalida a listagem de listas da campanha — a nova lista (criada no finalize)
    // aparece imediatamente.
    mutate(`/dialer/campaigns/${campaignId}/lists/`);
  };

  // Steps desabilitados conforme progresso (preview/mapping após upload temp; ativar após finalize)
  const isStepDisabled = (target: WizardStep): boolean => {
    // No passo Ativar o import já foi finalizado — trava a navegação pelas abas
    // (voltar e refazer o mapeamento criaria import/lista duplicado). Sai-se só
    // pelos botões Fechar/Ativar/Tentar-outro do próprio step.
    if (step === "activate") return target !== "activate";
    if (target === "upload") return false;
    if (target === "preview" || target === "mapping") {
      return !state.uploadToken;
    }
    if (target === "activate") {
      return !state.importId;
    }
    return false;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) handleClose();
        else onOpenChange(true);
      }}
      title="Novo mailing"
      maxWidth="4xl"
    >
      <Tabs
        value={step}
        onValueChange={(v) => setStep(v as WizardStep)}
        variant="pill"
      >
        <Tabs.List>
          {TAB_ORDER.map((t) => (
            <Tabs.Trigger
              key={t}
              value={t}
              disabled={isStepDisabled(t)}
            >
              {TAB_LABEL[t]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="upload" className="pt-4">
          <StepUpload
            state={state}
            setState={setState}
            onNext={() => setStep("preview")}
          />
        </Tabs.Content>

        <Tabs.Content value="preview" className="pt-4">
          <StepPreview
            state={state}
            onBack={() => setStep("upload")}
            onNext={() => setStep("mapping")}
          />
        </Tabs.Content>

        <Tabs.Content value="mapping" className="pt-4">
          <StepMapping
            campaignId={campaignId}
            state={state}
            setState={setState}
            onBack={() => setStep("preview")}
            onNext={() => setStep("activate")}
          />
        </Tabs.Content>

        <Tabs.Content value="activate" className="pt-4">
          <StepActivate
            state={state}
            onFinish={handleClose}
            onRestart={() => {
              setStateRaw(wizardInitialState);
              setStep("upload");
            }}
          />
        </Tabs.Content>
      </Tabs>
    </Dialog>
  );
}
