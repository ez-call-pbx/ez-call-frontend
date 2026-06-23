/**
 * UserForm
 *
 * Formulário de usuário do sistema (validado por zod).
 *
 * @module modules/users/user-form
 */

"use client";

import { memo, useMemo } from "react";
import useSWR from "swr";
import { Form, Input, Select, Switch, MultiSelect } from "@/components/Form";
import { callCenterApi } from "@/lib/api/call-center";
import { pbxApi } from "@/lib/api/pbx";
import { rolesApi } from "@/lib/api/users";
import { PASSWORD_HINT } from "@/lib/password-policy";
import {
  userCreateSchema,
  userUpdateSchema,
  type UserCreateFormValues,
  type UserUpdateFormValues,
} from "./user-validation";

// ─── Grupos (perfis de acesso) ──────────────────────────────────────────────
/**
 * Descrição curta de cada grupo, exibida na 2ª linha do item do Select.
 * Chaveado pela label normalizada do papel — os papéis são fixos no código
 * (sem tela de renomear), então a label é estável; papel sem entrada aqui
 * apenas renderiza 1 linha (degradação graciosa).
 */
const ROLE_DESCRIPTIONS: Record<string, string> = {
  administrador: "Controle total",
  gerente: "Relatórios, Cadastros/Registros e Monitoramento",
  coordenador: "Registros e Monitoramento",
};

const roleDescription = (label: string): string | undefined =>
  ROLE_DESCRIPTIONS[label.trim().toLowerCase()];

// ─── User Form ────────────────────────────────────────────────────────────────

interface UserFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<UserCreateFormValues & UserUpdateFormValues>;
  onSubmit: (
    data: UserCreateFormValues | UserUpdateFormValues,
  ) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

export const UserForm = memo(function UserForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: UserFormProps) {
  const schema = mode === "create" ? userCreateSchema : userUpdateSchema;

  // Backend devolve `/list` já no formato `{value, label}`.
  const { data: projects } = useSWR(
    "callcenter/projects/list",
    async () => (await callCenterApi.listProjectsFlat()).data ?? [],
  );
  const { data: departments } = useSWR(
    "pbx/departments/list",
    async () => (await pbxApi.listDepartmentsFlat()).data ?? [],
  );
  const { data: roles } = useSWR(
    "roles/list",
    async () => (await rolesApi.listFlat()).data ?? [],
  );

  const projectOptions = useMemo(
    () =>
      (projects ?? []).map((p) => ({
        value: String(p.value),
        label: p.label,
      })),
    [projects],
  );
  const departmentOptions = useMemo(
    () =>
      (departments ?? []).map((d) => ({
        value: String(d.value),
        label: d.label,
      })),
    [departments],
  );
  const roleOptions = useMemo(
    () =>
      (roles ?? []).map((r) => ({
        value: String(r.value),
        label: r.label,
        description: roleDescription(r.label),
      })),
    [roles],
  );

  return (
    <Form
      id={formId}
      schema={schema}
      defaultValues={defaultValues}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input name="name" label="Nome" required placeholder="Ex: João Silva" />

        <Input
          name="email"
          label="E-mail"
          required
          placeholder="joao@empresa.com"
          type="email"
        />

        <Select
          name="role_id"
          label="Grupo"
          required
          options={roleOptions}
          placeholder="Selecione o grupo..."
        />

        <Input
          name="username"
          label="Login"
          required
          placeholder="Ex: joaosilva"
          helpTip="Usado para o login"
        />

        <Input
          name="password"
          label={
            mode === "create" ? "Senha" : "Senha (deixe em branco para manter)"
          }
          required={mode === "create"}
          placeholder="••••••••"
          type="password"
          autoComplete="new-password"
          helpTip={PASSWORD_HINT}
        />

        <Input
          name="passwordConfirm"
          label="Confirmar senha"
          required={mode === "create"}
          placeholder="••••••••"
          type="password"
          autoComplete="new-password"
        />

        {/* <MultiSelect
          name="projects"
          label="Projetos"
          placeholder="Selecione os projetos..."
          options={projectOptions}
          showSelectAll
          modal={false}
        />

        <MultiSelect
          name="departments"
          label="Departamentos"
          placeholder="Selecione os departamentos..."
          options={departmentOptions}
          showSelectAll
          modal={false}
        /> */}
      </div>

      <div className="pt-2 border-t border-border">
        <Switch name="active" label="Ativo" />
      </div>
    </Form>
  );
});
