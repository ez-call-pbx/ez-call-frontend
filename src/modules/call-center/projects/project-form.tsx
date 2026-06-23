/**
 * ProjectForm
 *
 * Formulário de projeto do Call Center (validado por zod).
 *
 * @module modules/call-center/projects/project-form
 */

"use client";

import { memo, useMemo } from "react";
import { Form, Input, Switch, MultiSelect } from "@/components/Form";
import { usePauseOptions } from "@/hooks/use-call-center";
import { projectSchema, type ProjectFormValues } from "./project-validation";

interface ProjectFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<ProjectFormValues>;
  onSubmit: (data: ProjectFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

export const ProjectForm = memo(function ProjectForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: ProjectFormProps) {
  void mode;

  const { data: pausesRaw } = usePauseOptions();
  const pauseOptions = useMemo(
    () =>
      ((pausesRaw ?? []) as Array<{ value: number | string; label: string }>).map(
        (p) => ({ value: String(p.value), label: p.label }),
      ),
    [pausesRaw],
  );

  // Normaliza `pauses` para string[]. Backend `GET /callcenter/projects/{id}`
  // devolve `pauses` como `[{id, name}, ...]` (transform no controller), então
  // precisa extrair `.id` antes de stringificar. Sem isso, `String({id,name})`
  // vira "[object Object]" e MultiSelect não casa nenhum option no modo edit.
  const normalizedDefaults = useMemo(() => {
    if (!defaultValues) return defaultValues;
    const v = defaultValues as Record<string, unknown>;
    if (Array.isArray(v.pauses)) {
      return {
        ...v,
        pauses: v.pauses.map((p) =>
          typeof p === "object" && p !== null && "id" in p
            ? String((p as { id: unknown }).id)
            : String(p),
        ),
      };
    }
    return defaultValues;
  }, [defaultValues]);

  return (
    <Form
      id={formId}
      schema={projectSchema}
      defaultValues={normalizedDefaults}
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
            placeholder="Ex: Suporte"
            helpTip="Nome do projeto"
          />
        </div>

        <div className="md:col-span-3">
          <MultiSelect
            name="pauses"
            label="Pausas"
            placeholder="Selecione as pausas..."
            options={pauseOptions}
            showSelectAll
          />
        </div>
      </div>

      <div className="pt-2 border-t border-border">
        <Switch name="active" label="Ativo" />
      </div>
    </Form>
  );
});
