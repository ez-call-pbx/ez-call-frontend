/**
 * ExtensionForm
 *
 * Formulário de ramais do PABX (validado por zod).
 *
 * @module modules/pbx/extensions/extension-form
 */

"use client";

import { memo } from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { Form, Input, NumberInput, Select, MaskedInput } from "@/components/Form";
import {
  createExtensionSchema,
  updateExtensionSchema,
  type CreateExtensionFormValues,
  type UpdateExtensionFormValues,
} from "./extension-validation";

interface ExtensionFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<CreateExtensionFormValues | UpdateExtensionFormValues>;
  onSubmit: (data: CreateExtensionFormValues | UpdateExtensionFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

// Backend `/pbx/departments/list` retorna `[{ value, label }]` (já no formato
// de select option), mas com `value: number`. O <Select> catalogado exige
// string. Ver docs/BACKEND_ALIGNMENT_TODO.md §5.
type DepartmentOption = { value: string; label: string };

export const ExtensionForm = memo(function ExtensionForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading,
  formId,
}: ExtensionFormProps) {
  const { data: departments } = useSWR<DepartmentOption[]>(
    "/pbx/departments/list",
    swrFetcher,
  );
  const departmentOptions = departments ?? [];

  const schema = mode === "create" ? createExtensionSchema : updateExtensionSchema;

  return (
    <Form
      id={formId}
      schema={schema}
      defaultValues={defaultValues as Record<string, unknown>}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {mode === "update" ? (
          // Em update o ramal é a PK (enviada pela URL `PUT /pbx/extensions/{ext}`):
          // apenas leitura, visível para o usuário, e NÃO validado (sem `required`) —
          // não pode ser alterado e não deve bloquear o submit ao editar os demais campos.
          <Input name="extension" label="Ramal" readOnly />
        ) : (
          <NumberInput
            name="extension"
            label="Ramal"
            placeholder="Ex: 1001"
            required
          />
        )}
        <Input name="name" label="Nome" placeholder="Nome do ramal" required autoComplete="off" />
        <Input
          name="password"
          label="Senha"
          type="password"
          autoComplete="new-password"
          placeholder={mode === "create" ? "Senha do ramal" : "Deixe em branco para não alterar"}
          required={mode === "create"}
        />
        <Input name="account_code" label="Account Code" required autoComplete="off" />
        <Select
          name="department_id"
          label="Departamento"
          required
          options={departmentOptions}
        />
        <MaskedInput name="phone1" label="Telefone 1" type="phone" />
        <MaskedInput name="phone2" label="Telefone 2" type="phone" />
        <Input name="email" label="Email" type="email" />
        <Input name="skype" label="Skype" />
      </div>
    </Form>
  );
});
