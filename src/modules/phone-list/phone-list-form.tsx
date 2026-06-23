/**
 * PhoneListForm
 *
 * Formulário de contato da lista telefônica (validado por zod).
 *
 * @module modules/phone-list/phone-list-form
 */

"use client";

import { memo } from "react";
import { Form, Input, MaskedInput } from "@/components/Form";
import { phoneContactSchema, type PhoneContactFormValues } from "./phone-list-validation";

interface PhoneListFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<PhoneContactFormValues>;
  onSubmit: (data: PhoneContactFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

export const PhoneListForm = memo(function PhoneListForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: PhoneListFormProps) {
  void mode;

  return (
    <Form
      id={formId}
      schema={phoneContactSchema}
      defaultValues={defaultValues}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          name="name"
          label="Nome"
          required
          placeholder="Ex: João Silva"
        />

        <Input
          name="extension"
          label="Telefone"
          required
          placeholder="Ex: 1001"
        />

        <MaskedInput
          name="phone"
          label="Telefone 2"
          type="phone"
        />

        <Input
          name="email"
          label="E-mail"
          placeholder="joao@empresa.com"
          type="email"
        />

        <div className="md:col-span-2">
          <Input
            name="description"
            label="Descrição"
            placeholder="Descrição opcional..."
          />
        </div>
      </div>
    </Form>
  );
});
