/**
 * DispositionTemplateDialog — adiciona tabulações a partir de templates hardcoded.
 *
 * Lista os DISPOSITION_TEMPLATES ainda não presentes na campanha (dedup por nome) num
 * MultiSelectList; ao confirmar, copia os selecionados via bulkCreateAction (1 chamada
 * transacional). `slug` é derivado no backend; o front só manda name + flags.
 *
 * @module modules/dialer/campaign-detail/disposition-template-dialog
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { MultiSelectList } from "@/components";
import { useDialerDispositions } from "@/hooks/use-dialer-dispositions";
import { DISPOSITION_TEMPLATES } from "./disposition-templates";
import { outcomeToFlags } from "./disposition-outcome";
import { toast } from "@/lib/toast";

interface DispositionTemplateDialogProps {
  open: boolean;
  campaignId: string | number;
  /** Nomes das tabulações ATIVAS já existentes — usados p/ dedup (omitir do picker). */
  existingNames: string[];
  onOpenChange: (open: boolean) => void;
}

export function DispositionTemplateDialog({
  open,
  campaignId,
  existingNames,
  onOpenChange,
}: DispositionTemplateDialogProps) {
  const { bulkCreateAction } = useDialerDispositions(campaignId);

  const available = useMemo(() => {
    const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
    return DISPOSITION_TEMPLATES.filter(
      (t) => !taken.has(t.name.trim().toLowerCase()),
    );
  }, [existingNames]);

  const options = useMemo(
    () => available.map((t) => ({ value: t.key, label: t.name })),
    [available],
  );

  const [selected, setSelected] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Pré-seleciona todos os disponíveis ao abrir (padrão do agent-link-dialog).
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com prop open
      setSelected(available.map((t) => t.key));
    }
  }, [open, available]);

  const handleSubmit = async () => {
    const chosen = available.filter((t) => selected.includes(t.key));
    if (chosen.length === 0) {
      toast("Selecione ao menos um modelo.", "error");
      return;
    }
    setIsLoading(true);
    try {
      const payload = chosen.map((t) => ({
        name: t.name,
        ...outcomeToFlags(t.outcome),
        is_recyclable: t.isRecyclable ?? false,
        skip_required_fields: t.skipRequiredFields ?? false,
      }));
      await bulkCreateAction(payload);
      toast(`${chosen.length} tabulação(ões) adicionada(s).`, "success");
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao adicionar modelos.",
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
      title="Adicionar modelos"
      fullContent={true}
      maxWidth="lg"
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
            type="button"
            onClick={handleSubmit}
            variant="primary"
            size="md"
            disabled={isLoading || options.length === 0}
          >
            Adicionar
          </Button>
        </>
      }
    >
      <MultiSelectList
        flush
        maxHeight="55vh"
        options={options}
        value={selected}
        onChange={setSelected}
        searchPlaceholder="Buscar tabulação..."
        emptyText="Todos os modelos já estão na campanha."
      />
    </Dialog>
  );
}
