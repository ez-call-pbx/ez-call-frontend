/**
 * LeadForm — form do modal "Novo lead".
 *
 * Ordem: Mailing destino → Telefones → accordion "Campos" (nome/documento/email/
 * referência + separador + campos dinâmicos da campanha).
 *
 * - Mailing destino: se a campanha tem listas, RadioGroup existente|novo →
 *   Select (existente) ou Input (novo). Se NÃO tem listas, só o Input de novo
 *   (força list_mode="new").
 * - Telefones: useFieldArray (≥1), espelha o OptionsManager do field-form.
 * - "Campos": disclosure colapsável (fechado por default); campos opcionais.
 *
 * @module modules/dialer/campaign-detail/lead-form
 */

"use client";

import { memo, useState, useEffect } from "react";
import { useFormContext, useFieldArray, useWatch } from "react-hook-form";
import {
  Form,
  Input,
  Select,
  RadioGroup,
  MaskedInput,
} from "@/components/Form";
import { Button } from "@/components/Button";
import { Separator, Card } from "@/components";
import { Plus, X, ChevronDown } from "lucide-react";
import { leadCreateSchema, leadDefaults } from "./lead-validation";
import type { LeadFormValues, Field } from "@/types/dialer";

const MODE_OPTIONS = [
  { value: "existing", label: "Usar existente" },
  { value: "new", label: "Criar novo" },
];

/**
 * Bloco "Mailing destino". Com listas: RadioGroup + (Select existente | Input novo).
 * Sem listas: só o Input de novo mailing (força list_mode="new" para o payload
 * mandar list_name em vez de list_id).
 */
function MailingDestino({
  mailingOptions,
}: {
  mailingOptions: { value: string; label: string }[];
}) {
  const { setValue } = useFormContext();
  const mode = useWatch({ name: "list_mode" }) as string | undefined;
  const hasLists = mailingOptions.length > 0;

  useEffect(() => {
    // Sem mailings na campanha: o único caminho é criar um novo.
    if (!hasLists) setValue("list_mode", "new");
  }, [hasLists, setValue]);

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      {hasLists ? (
        <>
          <RadioGroup
            name="list_mode"
            label="Mailing destino"
            required
            orientation="horizontal"
            options={MODE_OPTIONS}
          />
          {mode === "new" ? (
            <Input
              name="list_name"
              label="Nome do novo mailing"
              required
              placeholder="Ex.: Leads avulsos – junho"
            />
          ) : (
            <Select
              name="list_id"
              label="Mailing"
              required
              options={mailingOptions}
              placeholder="Selecione um mailing"
            />
          )}
        </>
      ) : (
        <Input
          name="list_name"
          label="Mailing (novo)"
          required
          placeholder="Ex.: Leads avulsos – junho"
          helpTip="Esta campanha ainda não tem mailings — um novo será criado."
        />
      )}
    </div>
  );
}

/** Telefones repetíveis (≥1). Espelha o OptionsManager (useFieldArray + input). */
function PhonesManager() {
  const { control, formState } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name: "phones" });
  const error = (formState.errors.phones as { message?: string } | undefined)
    ?.message;

  return (
    <Card className="space-y-2 rounded-lg border bg-muted/20 p-3">
      <label className="text-sm font-medium text-foreground">
        Telefones <span className="text-destructive">*</span>
      </label>
      <div className="space-y-2">
        {fields.map((f, idx) => (
          <div key={f.id} className="flex items-center gap-2">
            <div className="flex-1">
              <MaskedInput
                name={`phones.${idx}.number`}
                type="phone"
                placeholder={`Telefone ${idx + 1} (com DDD)`}
                required
                helpTip="Obrigatório preencher ao menos um telefone"
              />
            </div>
            {fields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(idx)}
                aria-label="Remover telefone"
              >
                <X size={14} />
              </Button>
            )}
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => append({ number: "" })}
      >
        <Plus size={14} /> Adicionar telefone
      </Button>
      {error && <p className="text-xs text-destructive mt-1">{error}</p>}
    </Card>
  );
}

/**
 * Accordion "Campos" (colapsável, fechado por default) — agrupa os campos
 * opcionais do lead: nome/documento/email/referência + (separador + dinâmicos).
 */
function CamposAccordion({ dynamicFields }: { dynamicFields: Field[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium text-foreground hover:bg-muted/30"
      >
        Campos
        <ChevronDown
          size={16}
          className={`text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="space-y-4 border-t px-3 py-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Input name="name" label="Nome" placeholder="Nome do contato" />
            <Input name="document" label="Documento" placeholder="CPF/CNPJ" />
            <Input name="email" label="E-mail" />
            <Input name="external_reference" label="Referência" />
          </div>

          {dynamicFields.length > 0 && (
            <>
              <Separator />
              <div className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Campos dinâmicos
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {dynamicFields.map((f) => (
                    <Input
                      key={f.id}
                      name={`field_values.${f.id}`}
                      label={f.field_label}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface LeadFormProps {
  formId: string;
  mailingOptions: { value: string; label: string }[];
  dynamicFields: Field[];
  onSubmit: (data: LeadFormValues) => Promise<void>;
}

export const LeadForm = memo(function LeadForm({
  formId,
  mailingOptions,
  dynamicFields,
  onSubmit,
}: LeadFormProps) {
  return (
    <Form
      id={formId}
      schema={leadCreateSchema}
      defaultValues={leadDefaults}
      onSubmit={onSubmit}
      showDefaultButtons={false}
      className="space-y-4"
    >
      <MailingDestino mailingOptions={mailingOptions} />
      <PhonesManager />
      <CamposAccordion dynamicFields={dynamicFields} />
    </Form>
  );
});
