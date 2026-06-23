/**
 * StepMapping — Step 3 do wizard: mapeia cada coluna do CSV para o destino.
 *
 * Cada linha mostra:
 *   - Coluna original (read-only, à esquerda)
 *   - Select de `mapped_as` (à direita)
 *   - Inputs auxiliares condicionais:
 *       * PHONE         → `phone_priority` (number)
 *       * CUSTOM_FIELD  → `field_id` (Select com fields da campanha)
 *
 * Validações cliente-side (espelham backend):
 *   - ≥1 PHONE
 *   - phone_priority único entre PHONEs
 *   - CUSTOM_FIELD exige field_id existente
 *
 * Submit: PUT mapping → POST process → onNext.
 *
 * @module modules/dialer/imports/step-mapping
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { Select } from "@/components/Form";
import { useDialerImportActions } from "@/hooks/use-dialer-imports";
import { useDialerFields } from "@/hooks/use-dialer-fields";
import { toast } from "@/lib/toast";
import { Loader2, AlertTriangle } from "lucide-react";
import type { MappedAs, ImportMappingColumn } from "@/types/dialer";
import type { WizardState } from "./wizard-types";

interface StepMappingProps {
  campaignId: string | number;
  state: WizardState;
  setState: (patch: Partial<WizardState>) => void;
  onBack: () => void;
  onNext: () => void;
}

const MAPPED_AS_OPTIONS: { value: MappedAs; label: string }[] = [
  { value: "IGNORE", label: "Ignorar" },
  { value: "NAME", label: "Nome" },
  { value: "DOCUMENT", label: "Documento" },
  { value: "EMAIL", label: "E-mail" },
  { value: "EXTERNAL_REFERENCE", label: "Referência externa" },
  { value: "PHONE", label: "Telefone" },
  { value: "CUSTOM_FIELD", label: "Campo dinâmico" },
];

/**
 * Heurística para sugerir mapeamento inicial baseado no nome da coluna.
 * Não é determinístico nem perfeito — só evita o usuário ter que clicar 100x
 * em cada linha. Sempre revisa visualmente.
 */
function guessMappedAs(columnName: string): MappedAs {
  const c = columnName.toLowerCase().trim();
  if (/^(nome|name|cliente|lead)/.test(c)) return "NAME";
  if (/(cpf|cnpj|doc(umento)?)/.test(c)) return "DOCUMENT";
  if (/(email|e-?mail)/.test(c)) return "EMAIL";
  if (/(ref|external|protocolo)/.test(c)) return "EXTERNAL_REFERENCE";
  if (/(tel|fone|phone|celular|mobile)/.test(c)) return "PHONE";
  return "IGNORE";
}

export function StepMapping({
  campaignId,
  state,
  setState,
  onBack,
  onNext,
}: StepMappingProps) {
  const { finalizeAction } = useDialerImportActions();
  const { fields } = useDialerFields(campaignId);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inicializa o mapping com heurística + auto-prioridade PHONE incremental.
  // Só roda quando `state.mapping` está vazio (primeira entrada nesta etapa).
  useEffect(() => {
    if (state.mapping.length === 0 && state.columns.length > 0) {
      let nextPhonePriority = 1;
      const initial: ImportMappingColumn[] = state.columns.map(
        (col) => {
          const mapped_as = guessMappedAs(col);
          const row: ImportMappingColumn = { original: col, mapped_as };
          if (mapped_as === "PHONE") {
            row.phone_priority = nextPhonePriority++;
          }
          return row;
        },
      );
      setState({ mapping: initial });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.columns]);

  // Só campos de ORIGEM IMPORTED são mapeáveis: o mapeamento define o que vem do
  // arquivo (não o que o agente preenche). Os CUSTOM aparecem só no form do agente.
  const fieldOptions = useMemo(
    () =>
      fields
        .filter((f) => f.status === "ACTIVE" && f.source === "IMPORTED")
        .map((f) => ({ value: String(f.id), label: f.field_label })),
    [fields],
  );

  // Sem campos IMPORTED ativos na campanha → não oferece "Campo dinâmico".
  const mappedAsOptions = useMemo(
    () =>
      fieldOptions.length > 0
        ? MAPPED_AS_OPTIONS
        : MAPPED_AS_OPTIONS.filter((o) => o.value !== "CUSTOM_FIELD"),
    [fieldOptions.length],
  );

  const updateRow = (idx: number, patch: Partial<ImportMappingColumn>) => {
    const next = state.mapping.map((row, i) => {
      if (i !== idx) return row;
      const merged: ImportMappingColumn = { ...row, ...patch };
      // Limpa campos auxiliares quando troca mapped_as para algo diferente
      if (patch.mapped_as) {
        if (patch.mapped_as !== "PHONE") delete merged.phone_priority;
        if (patch.mapped_as !== "CUSTOM_FIELD") delete merged.field_id;
        // Default phone_priority quando vira PHONE — pega próximo livre.
        if (patch.mapped_as === "PHONE" && merged.phone_priority == null) {
          const used = new Set(
            state.mapping
              .filter((r, j) => j !== idx && r.mapped_as === "PHONE")
              .map((r) => r.phone_priority ?? 0),
          );
          let p = 1;
          while (used.has(p)) p++;
          merged.phone_priority = p;
        }
      }
      return merged;
    });
    setState({ mapping: next });
  };

  // ── Validação client-side ───────────────────────────────────────────────
  const validationError = useMemo<string | null>(() => {
    const phones = state.mapping.filter((r) => r.mapped_as === "PHONE");
    if (phones.length === 0) {
      return "Mapeie ao menos uma coluna como Telefone.";
    }
    const priorities = phones.map((p) => p.phone_priority ?? 0);
    if (new Set(priorities).size !== priorities.length) {
      return "Cada Telefone precisa ter uma prioridade única.";
    }
    const customs = state.mapping.filter((r) => r.mapped_as === "CUSTOM_FIELD");
    for (const c of customs) {
      if (c.field_id == null) {
        return `Coluna "${c.original}" mapeada como Campo dinâmico precisa indicar qual.`;
      }
      if (!fields.some((f) => f.id === c.field_id && f.status === "ACTIVE")) {
        return `Campo dinâmico (id ${c.field_id}) não existe ou está inativo.`;
      }
    }
    return null;
  }, [state.mapping, fields]);

  const handleSubmit = async () => {
    if (!state.uploadToken) {
      toast("Upload ausente — refaça o envio do arquivo.", "error");
      return;
    }
    if (validationError) {
      toast(validationError, "error");
      return;
    }
    setIsSubmitting(true);
    try {
      const resp = await finalizeAction(campaignId, {
        list_name: state.listName,
        upload_token: state.uploadToken,
        filename: state.filename,
        mapping: state.mapping,
      });
      if (!resp) throw new Error("Resposta vazia ao criar o mailing");
      setState({ importId: resp.import_id });
      onNext();
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao criar o mailing.",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-foreground">
          Diga ao sistema o que cada coluna do arquivo representa.
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Pelo menos uma coluna precisa ser <strong>Telefone</strong>. Linhas
          marcadas como <strong>Ignorar</strong> são descartadas no
          processamento.
        </p>
      </div>

      <div className="rounded-lg border bg-card">
        <div className="grid grid-cols-12 gap-3 border-b border-border/60 bg-muted/30 px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <div className="col-span-4">Coluna do arquivo</div>
          <div className="col-span-5">Mapear como</div>
          <div className="col-span-3">Detalhe</div>
        </div>
        <div className="divide-y divide-border/40">
          {state.mapping.map((row, idx) => (
            <div
              key={row.original}
              className="grid grid-cols-12 items-center gap-3 px-4 py-3"
            >
              <div className="col-span-4">
                <code className="text-sm font-mono text-foreground">
                  {row.original}
                </code>
              </div>
              <div className="col-span-5">
                <Select
                  name={`mapped_as_${idx}`}
                  value={row.mapped_as}
                  onValueChange={(v: string) =>
                    updateRow(idx, { mapped_as: v as MappedAs })
                  }
                  options={mappedAsOptions}
                />
              </div>
              <div className="col-span-3">
                {row.mapped_as === "PHONE" && (
                  <input
                    type="number"
                    min={1}
                    value={row.phone_priority ?? ""}
                    onChange={(e) =>
                      updateRow(idx, {
                        phone_priority: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      })
                    }
                    placeholder="Prioridade"
                    className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                )}
                {row.mapped_as === "CUSTOM_FIELD" && (
                  <Select
                    name={`field_id_${idx}`}
                    value={row.field_id != null ? String(row.field_id) : ""}
                    onValueChange={(v: string) =>
                      updateRow(idx, { field_id: Number(v) })
                    }
                    options={fieldOptions}
                    placeholder="Selecione o campo"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {validationError && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button variant="secondary" size="md" onClick={onBack} disabled={isSubmitting}>
          ← Voltar
        </Button>
        <Button
          variant="primary"
          size="md"
          onClick={handleSubmit}
          disabled={!!validationError || isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Processando...
            </>
          ) : (
            <>Criar mailing →</>
          )}
        </Button>
      </div>
    </div>
  );
}
