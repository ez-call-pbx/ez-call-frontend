/**
 * PauseForm
 *
 * Formulário de tipo de pausa (validado por zod).
 *
 * @module modules/call-center/pauses/pause-form
 */

"use client";

import { memo, useMemo } from "react";
import {
  Form,
  Input,
  Switch,
  Select,
  NumberInput,
  MultiSelect,
} from "@/components/Form";
import { useProjectOptions } from "@/hooks/use-call-center";
import { pauseSchema, type PauseFormValues } from "./pause-validation";

const TYPE_OPTIONS = [
  { value: "PRODUTIVO", label: "Produtivo" },
  { value: "IMPRODUTIVO", label: "Improdutivo" },
];

interface PauseFormProps {
  mode?: "create" | "update";
  isLogin?: boolean;
  defaultValues?: Partial<PauseFormValues>;
  onSubmit: (data: PauseFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

export const PauseForm = memo(function PauseForm({
  mode = "create",
  isLogin = false,
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: PauseFormProps) {
  void mode;

  const { data: projectsRaw } = useProjectOptions();
  const projectOptions = useMemo(
    () =>
      (
        (projectsRaw ?? []) as Array<{ value: number | string; label: string }>
      ).map((p) => ({ value: String(p.value), label: p.label })),
    [projectsRaw],
  );

  // Normaliza `projects` para string[]. Backend `GET /callcenter/pauses/{id}`
  // devolve `projects` como array de objetos Project completos (eager-load
  // sem transform). Precisa extrair `.id` antes de stringificar — caso
  // contrário `String({id,name,...})` vira "[object Object]" e MultiSelect
  // não casa nenhum option no modo edit.
  const normalizedDefaults = useMemo(() => {
    if (!defaultValues) return defaultValues;
    const v = defaultValues as Record<string, unknown>;
    if (Array.isArray(v.projects)) {
      return {
        ...v,
        projects: v.projects.map((p) =>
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
      schema={pauseSchema}
      defaultValues={normalizedDefaults}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Input
          name="name"
          label="Nome"
          required
          placeholder="Ex: Almoço"
          disabled={isLogin}
        />

        <div className="md:col-span-2">
          <Input
            name="description"
            label="Descrição"
            required
            placeholder="Descrição da pausa"
            disabled={isLogin}
          />
        </div>

        <Select
          name="type"
          label="Tipo"
          required
          options={TYPE_OPTIONS}
          disabled={isLogin}
        />

        <NumberInput
          name="limit"
          label="Limite (minutos)"
          required
          placeholder="Ex: 60"
        />

        <NumberInput
          name="tolerance"
          label="Tolerância (minutos)"
          required
          placeholder="Ex: 5"
        />
        {!isLogin && (
          <div className="md:col-span-3">
            <MultiSelect
              name="projects"
              label="Projetos"
              placeholder="Selecione os projetos..."
              options={projectOptions}
              showSelectAll
            />
          </div>
        )}
      </div>

      <div className="pt-2">
        <Switch name="active" label="Ativo" disabled={isLogin} />
      </div>
    </Form>
  );
});
