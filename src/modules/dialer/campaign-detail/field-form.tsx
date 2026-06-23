/**
 * FieldForm — form de criar/editar campo dinâmico.
 *
 * Comportamentos:
 *   - `options` só aparece quando `field_type === 'SELECT'` (`useWatch`).
 *   - Lista de options gerenciada via `useFieldArray` — add/remove inline.
 *
 * @module modules/dialer/campaign-detail/field-form
 */

"use client";

import { memo } from "react";
import { useFormContext, useFieldArray, useWatch } from "react-hook-form";
import { Form, Input, Select, Switch } from "@/components/Form";
import { Button } from "@/components/Button";
import { Plus, X } from "lucide-react";
import {
  fieldCreateSchema,
  fieldUpdateSchema,
  fieldDefaults,
  type FieldCreateFormValues,
  type FieldUpdateFormValues,
} from "./field-validation";
import type { DialerType } from "@/types/dialer";

const FIELD_TYPE_OPTIONS = [
  { value: "TEXT", label: "Texto" },
  { value: "TEXTAREA", label: "Texto longo" },
  { value: "NUMBER", label: "Número" },
  { value: "DATE", label: "Data" },
  { value: "DATETIME", label: "Data e hora" },
  { value: "BOOLEAN", label: "Sim/Não" },
  { value: "EMAIL", label: "E-mail" },
  { value: "DOCUMENT", label: "Documento" },
  { value: "SELECT", label: "Lista (SELECT)" },
];

const SOURCE_OPTIONS = [
  { value: "CUSTOM", label: "Custom (preenchido pelo agente)" },
  { value: "IMPORTED", label: "Importado (vem do mailing)" },
];

interface FieldFormProps {
  mode: "create" | "update";
  defaultValues?: Partial<FieldCreateFormValues | FieldUpdateFormValues>;
  onSubmit: (
    data: FieldCreateFormValues | FieldUpdateFormValues,
  ) => Promise<void>;
  isLoading?: boolean;
  formId?: string;
  dialerType?: DialerType;
}

/**
 * Lista de opções para field_type=SELECT — só renderiza quando aplicável.
 * Cada item é um Input livre + botão X para remover. Botão "Adicionar".
 */
function OptionsManager() {
  const fieldType = useWatch({ name: "field_type" }) as string | undefined;
  const { control, register, formState } = useFormContext();
  const { fields, append, remove } = useFieldArray({
    control,
    name: "options",
  });

  if (fieldType !== "SELECT") return null;

  const error = (formState.errors.options as { message?: string } | undefined)
    ?.message;

  return (
    <div className="space-y-2 pt-1">
      <label className="text-sm font-medium text-foreground">
        Opções <span className="text-destructive">*</span>
      </label>
      <p className="text-xs text-muted-foreground">
        Itens que o operador verá no dropdown. Mínimo 1.
      </p>
      <div className="space-y-2">
        {fields.length === 0 && (
          <p className="text-xs text-muted-foreground italic">
            Nenhuma opção. Adicione abaixo.
          </p>
        )}
        {fields.map((f, idx) => (
          <div key={f.id} className="flex items-center gap-2">
            <input
              {...register(`options.${idx}` as const)}
              type="text"
              placeholder={`Opção ${idx + 1}`}
              className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => remove(idx)}
              aria-label="Remover opção"
            >
              <X size={14} />
            </Button>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => append("")}
      >
        <Plus size={14} /> Adicionar opção
      </Button>
      {error && (
        <p className="text-xs text-destructive mt-1">{error}</p>
      )}
    </div>
  );
}

export const FieldForm = memo(function FieldForm({
  mode,
  defaultValues,
  onSubmit,
  isLoading = false,
  formId,
  dialerType,
}: FieldFormProps) {
  void isLoading;
  const schema = mode === "create" ? fieldCreateSchema : fieldUpdateSchema;

  // URA não tem agente → campo CUSTOM (preenchido pelo agente) não se aplica.
  // Oferece só IMPORTED; mantém CUSTOM apenas ao EDITAR um campo que já é CUSTOM
  // (legado de campanha que mudou de tipo) — para exibir/salvar sem mutar o dado.
  const currentSource = (defaultValues as { source?: string } | undefined)
    ?.source;
  const sourceOptions =
    dialerType === "URA"
      ? SOURCE_OPTIONS.filter(
          (o) =>
            o.value === "IMPORTED" ||
            (o.value === "CUSTOM" &&
              mode === "update" &&
              currentSource === "CUSTOM"),
        )
      : SOURCE_OPTIONS;

  const baseMerged = { ...fieldDefaults, ...defaultValues };
  // Campo novo em URA nasce IMPORTED (senão o default "CUSTOM" do fieldDefaults
  // ficaria sem opção correspondente no Select → value órfão).
  const merged =
    dialerType === "URA" && mode === "create"
      ? { ...baseMerged, source: "IMPORTED" as const }
      : baseMerged;

  return (
    <Form
      id={formId}
      schema={schema}
      defaultValues={merged}
      onSubmit={onSubmit}
      showDefaultButtons={false}
      className="space-y-4"
    >
      <Input
        name="field_label"
        label="Label (mostrado ao operador)"
        required
        placeholder="Ex.: Cidade, CPF do cônjuge"
      />

      <div className="grid grid-cols-2 gap-4">
        <Select
          name="field_type"
          label="Tipo"
          required
          options={FIELD_TYPE_OPTIONS}
        />
        <Select
          name="source"
          label="Origem"
          required
          options={sourceOptions}
          infoText={
            dialerType === "URA"
              ? "URA não tem agente — campos são preenchidos só na importação / novo lead."
              : undefined
          }
        />
      </div>

      <OptionsManager />

      <section className="space-y-3 pt-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Comportamento no painel do agente
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Switch
            name="is_visible_to_agent"
            label="Visível ao agente"
            infoText="Aparece no formulário de tabulação"
          />
          <Switch
            name="is_editable_by_agent"
            label="Editável pelo agente"
            infoText="Agente pode alterar o valor"
          />
          <Switch
            name="is_required_on_tabulation"
            label="Obrigatório"
            infoText="Operador precisa preencher antes de salvar"
          />
        </div>
      </section>
    </Form>
  );
});
