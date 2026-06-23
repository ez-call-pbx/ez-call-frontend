/**
 * AgentForm
 *
 * Formulário de operador do Call Center (validado por zod).
 *
 * @module modules/call-center/agents/agent-form
 */

"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import {
  Form,
  Input,
  Switch,
  Select,
  Textarea,
  MaskedInput,
  NumberInput,
  TimePicker,
} from "@/components/Form";
import { useProjectOptions } from "@/hooks/use-call-center";
import {
  agentCreateSchema,
  agentUpdateSchema,
  type AgentCreateFormValues,
  type AgentUpdateFormValues,
} from "./agent-validation";

const SHIFT_OPTIONS = [
  { value: "INTEGRAL", label: "Integral" },
  { value: "MANHA", label: "Manhã" },
  { value: "TARDE", label: "Tarde" },
];

// Presets de horários por turno — herdado do ez-call-front legado
// (Pages/Operadores/FormModal.js, lógica que estava comentada).
// Aplicação: quando o user troca o `shift`, reaplica os 5 horários.
// Nunca dispara no mount (preserva dados do banco no modo edit).
const SHIFT_TIME_PRESETS: Record<
  "INTEGRAL" | "MANHA" | "TARDE",
  Record<
    "entry_time" | "break1_time" | "lunch_time" | "break2_time" | "exit_time",
    string
  >
> = {
  INTEGRAL: {
    entry_time: "08:00",
    break1_time: "10:00",
    lunch_time: "12:00",
    break2_time: "15:00",
    exit_time: "18:00",
  },
  MANHA: {
    entry_time: "08:00",
    break1_time: "10:00",
    lunch_time: "12:00",
    break2_time: "00:00",
    exit_time: "13:00",
  },
  TARDE: {
    entry_time: "13:00",
    break1_time: "15:00",
    lunch_time: "17:00",
    break2_time: "00:00",
    exit_time: "18:00",
  },
};

function ShiftAutofill() {
  const { setValue } = useFormContext();
  const shift = useWatch({ name: "shift" }) as
    | "INTEGRAL"
    | "MANHA"
    | "TARDE"
    | undefined;

  // Skip first render — só preenche quando o user TROCA o turno,
  // nunca no mount (preserva horários vindos do banco em modo edit).
  const prevShift = useRef<typeof shift | undefined>(undefined);

  useEffect(() => {
    const previous = prevShift.current;
    prevShift.current = shift;
    if (previous === undefined) return; // mount inicial
    if (!shift || shift === previous) return;

    const preset = SHIFT_TIME_PRESETS[shift];
    if (!preset) return;

    (Object.keys(preset) as Array<keyof typeof preset>).forEach((field) => {
      setValue(field, preset[field], {
        shouldDirty: true,
        shouldValidate: true,
      });
    });
  }, [shift, setValue]);

  return null;
}

const SIM_NAO_OPTIONS = [
  { value: "1", label: "Sim" },
  { value: "0", label: "Não" },
];

interface AgentFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<AgentCreateFormValues | AgentUpdateFormValues>;
  onSubmit: (
    data: AgentCreateFormValues | AgentUpdateFormValues,
  ) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-2 pb-1">
      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide border-b pb-1">
        {children}
      </h3>
    </div>
  );
}

export const AgentForm = memo(function AgentForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: AgentFormProps) {
  const { data: projectsRaw } = useProjectOptions();
  const projectOptions = useMemo(
    () =>
      (
        (projectsRaw ?? []) as Array<{ value: number | string; label: string }>
      ).map((p) => ({ value: String(p.value), label: p.label })),
    [projectsRaw],
  );

  // Normaliza `project_id` (FK number vinda do backend) para string —
  // padrão idêntico ao ExtensionForm. Sem isso, Select não casa a option
  // pré-selecionada no modo edit.
  const normalizedDefaults = useMemo(() => {
    if (!defaultValues) return defaultValues;
    const v = defaultValues as Record<string, unknown>;
    if (v.project_id != null && typeof v.project_id !== "string") {
      return { ...v, project_id: String(v.project_id) };
    }
    return defaultValues;
  }, [defaultValues]);

  const schema = mode === "create" ? agentCreateSchema : agentUpdateSchema;

  return (
    <Form
      id={formId}
      schema={schema}
      defaultValues={normalizedDefaults as Record<string, unknown>}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
      className="space-y-4"
    >
      <ShiftAutofill />
      {/* Section 1 — Dados Básicos */}
      <SectionTitle>Dados Básicos</SectionTitle>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {mode === "update" ? (
          <Input name="extension" label="Ramal" required readOnly />
        ) : (
          <NumberInput
            name="extension"
            label="Ramal"
            placeholder="Ex: 1001"
            required
          />
        )}
        <Input
          name="name"
          label="Nome"
          required
          placeholder="Nome do operador"
          autoComplete="off"
        />
        <Input name="account_code" label="Account Code" required autoComplete="off" />
        <Select
          name="project_id"
          label="Projeto"
          required
          options={projectOptions}
        />
      </div>

      {/* Section 2 — Autenticação */}
      <SectionTitle>Autenticação</SectionTitle>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MaskedInput name="agent_login" label="CPF" type="cpf" required autoComplete="off" />
        <Input
          name="agent_password"
          label="Senha"
          type="password"
          autoComplete="new-password"
          required={mode === "create"}
          placeholder={
            mode === "create"
              ? "Senha do operador"
              : "Deixe em branco para não alterar"
          }
        />
        <Select
          name="login_hour_active"
          label="Controle de Horário Ativo"
          helpTip="Login fora do horario"
          options={SIM_NAO_OPTIONS}
          defaultSelectedValue="0"
        />
        <Select
          name="login_lock_active"
          label="Bloqueio de Login Ativo"
          options={SIM_NAO_OPTIONS}
          defaultSelectedValue="0"
        />
      </div>

      {/* Section 3 — Turno e Horários */}
      <SectionTitle>Turno e Horários</SectionTitle>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Select
          name="shift"
          label="Turno"
          options={SHIFT_OPTIONS}
          defaultSelectedValue="INTEGRAL"
        />
        <TimePicker name="entry_time" label="Entrada" required />
        <TimePicker name="break1_time" label="Pausa 1" required />
        <TimePicker name="lunch_time" label="Almoço" required />
        <TimePicker name="break2_time" label="Pausa 2" required />
        <TimePicker name="exit_time" label="Saída" required />
      </div>

      {/* Section 4 — Contato */}
      <SectionTitle>Contato</SectionTitle>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MaskedInput name="phone1" label="Telefone 1" type="phone" />
        <MaskedInput name="phone2" label="Telefone 2" type="phone" />
        <Input name="email" label="Email" type="email" />
        <div className="md:col-span-3">
          <Textarea name="observation" label="Observação" />
        </div>
      </div>

      <div className="pt-2 border-t border-border">
        <Switch name="active" label="Ativo" />
      </div>
    </Form>
  );
});
