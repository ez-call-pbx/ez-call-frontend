/**
 * QueueForm
 *
 * Formulário de fila de atendimento (Asterisk app_queue) validado por zod.
 * Layout em 2 colunas com accordion `<details>` para campos avançados.
 *
 * @module modules/queues/queue-form
 */

"use client";

import { memo } from "react";
import { useWatch } from "react-hook-form";
import { z } from "zod";
import { Form, Input, Select, NumberInput } from "@/components/Form";
import type { Queue } from "@/types/queues";

const STRATEGY_OPTIONS = [
  { value: "rrmemory", label: "Round-robin com memória (recomendado)" },
  { value: "ringall", label: "Tocar em todos simultaneamente" },
  { value: "rrordered", label: "Round-robin por ordem" },
  { value: "leastrecent", label: "Menos recente (mais tempo ocioso)" },
  { value: "fewestcalls", label: "Menor carga (menos chamadas hoje)" },
  { value: "random", label: "Aleatório" },
  { value: "linear", label: "Por ordem fixa (penalty)" },
  { value: "wrandom", label: "Aleatório ponderado por penalty" },
];

const JOIN_LEAVE_OPTIONS = [
  { value: "yes", label: "Sim" },
  { value: "no", label: "Não" },
  { value: "strict", label: "Estrito" },
];

const RINGINUSE_OPTIONS = [
  { value: "no", label: "Não" },
  { value: "yes", label: "Sim" },
];

const AUTOPAUSE_OPTIONS = [
  { value: "no", label: "Desativado" },
  { value: "yes", label: "Pausar nesta fila" },
  { value: "all", label: "Pausar em todas as filas" },
];

// ─── Schemas (zod) ─────────────────────────────────────────────────────────

const baseFields = {
  descr: z.string().min(1, "Nome obrigatório").max(35, "Máximo 35 caracteres"),
  strategy: z.enum(
    ["rrmemory", "ringall", "rrordered", "leastrecent", "fewestcalls", "random", "linear", "wrandom"],
  ),
  timeout: z.coerce.number().int().min(5, "Mínimo 5s").max(300, "Máximo 300s"),
  wrapuptime: z.coerce.number().int().min(0).max(300, "Máximo 300s"),
  maxlen: z.coerce.number().int().min(0, "Não pode ser negativo"),
  servicelevel: z.coerce.number().int().min(10).max(300),
  joinempty: z.enum(["yes", "no", "strict"]),
  leavewhenempty: z.enum(["yes", "no", "strict"]),
  ringinuse: z.enum(["yes", "no"]),
  autopause: z.enum(["no", "yes", "all"]),
};

export const queueCreateSchema = z.object({
  extension: z
    .string()
    .regex(/^\d{3,6}$/, "Ramal deve ter 3 a 6 dígitos numéricos"),
  ...baseFields,
});

export const queueUpdateSchema = z.object(baseFields);

export type QueueCreateFormValues = z.infer<typeof queueCreateSchema>;
export type QueueUpdateFormValues = z.infer<typeof queueUpdateSchema>;

// ─── Component ────────────────────────────────────────────────────────────

/**
 * Defaults dos campos avançados — usados para calcular o contador
 * "preenchido vs default" no badge do accordion.
 */
const ADVANCED_DEFAULTS = {
  servicelevel: 60,
  joinempty: "yes",
  leavewhenempty: "no",
  ringinuse: "no",
  autopause: "no",
} as const;

/**
 * Badge ao lado de "Opções avançadas" mostrando quantos dos 5 campos
 * avançados foram personalizados pelo usuário (≠ default).
 *
 * Lê o estado do RHF via `useWatch` — precisa estar dentro do `<Form>`.
 */
function AdvancedCountBadge() {
  const values = useWatch();
  let count = 0;
  for (const [key, defaultValue] of Object.entries(ADVANCED_DEFAULTS)) {
    const v = values?.[key];
    if (v === undefined || v === null || v === "") continue;
    // servicelevel pode chegar como string ("60") via NumberInput — normalizar
    const normalized = typeof defaultValue === "number" ? Number(v) : String(v);
    if (normalized !== defaultValue) count++;
  }
  if (count === 0) return null;
  return (
    <span className="ml-2 inline-flex items-center justify-center min-w-[1.5rem] h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold">
      {count}
    </span>
  );
}

interface QueueFormProps {
  mode: "create" | "update";
  defaultValues?: Partial<QueueCreateFormValues | QueueUpdateFormValues>;
  onSubmit: (data: QueueCreateFormValues | QueueUpdateFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  formId?: string;
}

export const QueueForm = memo(function QueueForm({
  mode,
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
  formId,
}: QueueFormProps) {
  const schema = mode === "create" ? queueCreateSchema : queueUpdateSchema;

  // Defaults sãos para um novo cadastro.
  const initial: Record<string, unknown> = {
    extension: "",
    descr: "",
    strategy: "rrmemory",
    timeout: 30,
    wrapuptime: 0,
    maxlen: 0,
    servicelevel: 60,
    joinempty: "yes",
    leavewhenempty: "no",
    ringinuse: "no",
    autopause: "no",
    ...defaultValues,
  };

  return (
    <Form
      id={formId}
      schema={schema}
      defaultValues={initial}
      onSubmit={onSubmit as (data: Record<string, unknown>) => void}
      onCancel={onCancel}
      isLoading={isLoading}
      showDefaultButtons={false}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <NumberInput
          name="extension"
          label="Ramal da fila"
          placeholder="Ex.: 100"
          required
          maxLength={6}
          disabled={mode === "update"}
          helpTip="3 a 6 dígitos. Não pode colidir com ramais ou agentes existentes."
        />
        <Input
          name="descr"
          label="Nome da fila"
          placeholder="Ex.: Suporte L1"
          required
        />
        <Select
          name="strategy"
          label="Estratégia de distribuição"
          options={STRATEGY_OPTIONS}
          required
        />
        <NumberInput
          name="timeout"
          label="Tempo de toque (s)"
          min={5}
          max={300}
          required
          helpTip="Tempo que cada agente fica tocando antes de pular."
        />
        <NumberInput
          name="wrapuptime"
          label="Pós-atendimento (s)"
          min={0}
          max={300}
          required
          helpTip="Tempo de descanso do agente após cada chamada."
        />
        <NumberInput
          name="maxlen"
          label="Máximo na fila"
          min={0}
          required
          helpTip="0 = sem limite. Recomendado limitar em filas com poucos agentes."
        />
      </div>

      <details className="mt-4 border border-border rounded-md bg-secondary/30">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-foreground hover:bg-secondary/50 rounded-md">
          Opções avançadas <AdvancedCountBadge />
        </summary>
        <div className="px-4 pb-4 pt-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          <NumberInput
            name="servicelevel"
            label="SLA target (s)"
            min={10}
            max={300}
            helpTip="Tempo-alvo para atender. Usado nos relatórios de SLA."
          />
          <Select
            name="joinempty"
            label="Aceitar chamada sem agentes?"
            options={JOIN_LEAVE_OPTIONS}
            helpTip="Yes: aceita sempre. No: rejeita se vazio. Strict: rejeita até com agentes pausados."
          />
          <Select
            name="leavewhenempty"
            label="Tirar da fila se ficar sem agentes?"
            options={JOIN_LEAVE_OPTIONS}
          />
          <Select
            name="ringinuse"
            label="Tocar em agente ocupado?"
            options={RINGINUSE_OPTIONS}
            helpTip="Recomendado: Não (evita perda de chamadas)."
          />
          <Select
            name="autopause"
            label="Pausa automática se não atender"
            options={AUTOPAUSE_OPTIONS}
            helpTip="Protege a fila de membros que não atendem."
          />
        </div>
      </details>
    </Form>
  );
});

/**
 * Converte um `Queue` (do GET /queues/show/{ext}/, com `settings` populado)
 * em `defaultValues` para o form em modo update. Backend devolve strings —
 * conversão numérica é feita pelo `z.coerce.number()` do schema.
 *
 * Inclui `extension` (read-only no form em modo update) para que o input
 * disabled exiba o valor — sem isso o campo fica visualmente vazio.
 */
export function queueToFormValues(
  queue: Queue,
): Partial<QueueCreateFormValues> {
  const s = queue.settings ?? {};
  return {
    extension: String(queue.extension),
    descr: queue.descr,
    strategy: (s.strategy as QueueUpdateFormValues["strategy"]) ?? "rrmemory",
    timeout: Number(s.timeout ?? 30),
    wrapuptime: Number(s.wrapuptime ?? 0),
    maxlen: Number(s.maxlen ?? 0),
    servicelevel: Number(s.servicelevel ?? 60),
    joinempty: (s.joinempty as QueueUpdateFormValues["joinempty"]) ?? "yes",
    leavewhenempty:
      (s.leavewhenempty as QueueUpdateFormValues["leavewhenempty"]) ?? "no",
    ringinuse: (s.ringinuse as QueueUpdateFormValues["ringinuse"]) ?? "no",
    autopause: (s.autopause as QueueUpdateFormValues["autopause"]) ?? "no",
  };
}
