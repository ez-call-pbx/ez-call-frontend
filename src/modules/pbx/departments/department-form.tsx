/**
 * DepartmentForm
 *
 * Formulário de departamento do PABX (validado por zod).
 *
 * @module modules/pbx/departments/department-form
 */

"use client";

import { memo } from "react";
import { Form, Input, Switch } from "@/components/Form";
import { departmentSchema, type DepartmentFormValues } from "./department-validation";

interface DepartmentFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<DepartmentFormValues>;
  onSubmit: (data: DepartmentFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

export const DepartmentForm = memo(function DepartmentForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: DepartmentFormProps) {
  void mode; // used for schema selection in future expansion

  return (
    <Form
      id={formId}
      schema={departmentSchema}
      defaultValues={defaultValues}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2">
          <Input
            name="name"
            label="Nome"
            required
            placeholder="Ex: Suporte Técnico"
            helpTip="Nome do departamento"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-border">
        <Switch
          name="active"
          label="Ativo"
          helpTip="Define se o departamento está ativo no sistema"
        />
      </div>
    </Form>
  );
});
