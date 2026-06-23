/**
 * StepUpload — Step 1: nome da nova lista + arquivo → upload TEMPORÁRIO.
 *
 * Não cria lista/import (isso é o finalize, no fim do mapeamento). Apenas envia o
 * arquivo para a área temp e guarda upload_token + colunas + preview no estado.
 *
 * @module modules/dialer/imports/step-upload
 */

"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/Form";
import { FileDropZone } from "./file-drop-zone";
import { useDialerImportActions } from "@/hooks/use-dialer-imports";
import { toast } from "@/lib/toast";
import { Loader2 } from "lucide-react";
import type { WizardState } from "./wizard-types";

interface StepUploadProps {
  state: WizardState;
  setState: (patch: Partial<WizardState>) => void;
  onNext: () => void;
}

export function StepUpload({ state, setState, onNext }: StepUploadProps) {
  const { uploadTempAction } = useDialerImportActions();
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async () => {
    if (!state.file) return;
    if (!state.listName.trim()) {
      toast("Informe o nome da lista.", "error");
      return;
    }
    setIsUploading(true);
    try {
      const resp = await uploadTempAction(state.file);
      if (!resp) throw new Error("Resposta vazia do upload");
      setState({
        uploadToken: resp.upload_token,
        filename: resp.filename,
        columns: resp.columns ?? [],
        previewRows: resp.preview_rows ?? [],
        totalRows: resp.total_rows ?? 0,
      });
      toast(`Arquivo lido (${resp.total_rows} linha(s)).`, "success");
      onNext();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro no upload.", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const canSubmit =
    !!state.file && state.listName.trim().length > 0 && !isUploading;

  return (
    <div className="space-y-4">
      <Input
        name="listName"
        label="Nome da lista"
        required
        value={state.listName}
        onChange={(e) => setState({ listName: e.target.value })}
        placeholder="Ex.: Cobranças Maio 2026"
        helpTip="A lista só é criada ao concluir o mapeamento (nada é salvo até lá)."
      />

      <div>
        <label className="text-sm font-medium text-foreground">Arquivo</label>
        <p className="text-xs text-muted-foreground mt-0.5 mb-2">
          Cabeçalho na primeira linha. Cada linha vira um lead.
        </p>
        <FileDropZone
          file={state.file}
          onSelect={(file) => setState({ file })}
          onClear={() => setState({ file: null })}
          disabled={isUploading}
        />
      </div>

      <div className="flex items-center justify-end pt-2">
        <Button
          variant="primary"
          size="md"
          onClick={handleUpload}
          disabled={!canSubmit}
        >
          {isUploading ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Lendo arquivo...
            </>
          ) : (
            <>Próximo →</>
          )}
        </Button>
      </div>
    </div>
  );
}
