/**
 * Zod schema da campanha do Discador.
 *
 * Espelha o contrato do `POST/PUT /dialer/campaigns/`:
 *   - Campos da campanha (project_id, name, etc.) no topo
 *   - `settings: {...}` ANINHADO (backend recompõe via merge com defaultSettings)
 *
 * Mesmo schema serve para create e update — backend valida `name`/`project_id`
 * como obrigatórios só no create, mas no front exigimos sempre (operação de
 * editar mostra valores pré-preenchidos, então nunca chegam vazios).
 *
 * ── Tipos de discador (PREDICTIVE / AUTOMATIC / URA) ──
 *
 * `settings` é uma UNIÃO DISCRIMINADA por `dialer_type`. Cada ramo valida só os
 * campos que aquele tipo usa (vide matriz em `docs/superpowers/`):
 *   - PREDICTIVE: aggressiveness_level, wrapup, pause_all_queues
 *   - AUTOMATIC:  wrapup (sem pacing/agressividade — é 1:1 ramal↔lead)
 *   - URA:        type_config (ivr_id) + max_parallel (ritmo). Sem gate de agentes (2026-06-13, Opção A).
 *
 * Campos comuns aos 3 tipos vivem em `sharedSettings` e são espalhados em cada ramo
 * para que `discriminatedUnion` valide cada tipo isoladamente.
 *
 * @module modules/dialer/campaigns/campaign-validation
 */

import { z } from "zod";

/**
 * Campos comuns aos 3 tipos de discador. Espalhados em cada ramo da união
 * discriminada (Zod não permite herança direta em `discriminatedUnion`).
 */
const sharedSettings = {
  max_attempts_per_phone: z.coerce
    .number({ error: "Informe um número" })
    .int("Use um número inteiro")
    .min(1, "Mínimo: 1")
    .max(20, "Máximo: 20"),
  retry_interval_minutes: z.coerce
    .number({ error: "Informe um número" })
    .int("Use um número inteiro")
    .min(0, "Mínimo: 0")
    .max(10080, "Máximo: 10080 (1 semana)"),
  schedule: z
    .object({
      enabled: z.boolean().default(false),
      days: z.array(z.string()).default([]),
      start: z.string().default("09:00"),
      end: z.string().default("18:00"),
    })
    .default({ enabled: false, days: [], start: "09:00", end: "18:00" }),
};

/** PREDICTIVE — pacing por agressividade. Fila-suporte criada/gerida pela API (não é campo do form). */
const predictiveSettings = z.object({
  dialer_type: z.literal("PREDICTIVE"),
  aggressiveness_level: z.coerce
    .number({ error: "Informe um número" })
    .min(0.1, "Mínimo: 0,1")
    .max(10, "Máximo: 10"),
  wrapup_time_seconds: z.coerce
    .number({ error: "Informe um número" })
    .int("Use um número inteiro")
    .min(0, "Mínimo: 0")
    .max(300, "Máximo: 300s"),
  pause_all_queues: z.boolean().default(true),
  ...sharedSettings,
});

/** AUTOMATIC — 1:1 ramal↔lead (callExtension); sem pacing/agressividade. */
const automaticSettings = z.object({
  dialer_type: z.literal("AUTOMATIC"),
  wrapup_time_seconds: z.coerce
    .number({ error: "Informe um número" })
    .int("Use um número inteiro")
    .min(0, "Mínimo: 0")
    .max(300, "Máximo: 300s"),
  ...sharedSettings,
});

/** URA — discagem em massa para `ivr-N,s`; ritmo via max_parallel (sem gate de agentes). */
const uraSettings = z.object({
  dialer_type: z.literal("URA"),
  // OBRIGATÓRIO na URA: é o pacing (máx. simultâneas). Sem ele a campanha fica ACTIVE mas
  // não disca (toDial=0). Default sugerido (1) é pré-preenchido no modal; ajustável.
  max_parallel_calls: z.coerce
    .number({ error: "Informe o máximo de chamadas simultâneas" })
    .int("Use um número inteiro")
    .min(1, "Mínimo: 1")
    .max(1000, "Máximo: 1000"),
  type_config: z.object({
    ivr_id: z.coerce
      .number({ error: "Selecione uma URA" })
      .int("Use um número inteiro")
      .positive("Selecione uma URA"),
    // trunk_prefix/did saíram da campanha — viraram config global do sistema (Configurações → Discador).
    // require_agents/min_available_agents REMOVIDOS (2026-06-13, Opção A): URA não gateia por agentes;
    // paceia só por max_parallel_calls. Spec: ez-call-dialer/docs/.../2026-06-13-ura-drop-agent-gate-and-answer-guard-design.md
  }),
  ...sharedSettings,
});

const campaignSettingsSchema = z.discriminatedUnion("dialer_type", [
  predictiveSettings,
  automaticSettings,
  uraSettings,
]);

export const campaignSchema = z
  .object({
    project_id: z.coerce
      .number({ error: "Selecione um projeto" })
      .int()
      .positive("Selecione um projeto"),
    name: z.string().min(1, "Nome é obrigatório").max(200),
    description: z.string().max(2000).nullable().optional(),
    queue_name: z
      .string()
      .max(80, "Máximo: 80 caracteres")
      .nullable()
      .optional(),
    status: z
      .enum(["DRAFT", "ACTIVE", "PAUSED", "FINISHED", "ARCHIVED"])
      .default("DRAFT"),
    starts_at: z.string().nullable().optional(),
    ends_at: z.string().nullable().optional(),
    settings: campaignSettingsSchema,
  })
  .superRefine((val, ctx) => {
    // queue_name NÃO é mais pedido no form: no Preditivo a fila-suporte (900090<id>)
    // é criada e gerida automaticamente pela API (DialerQueueService); nos demais
    // tipos o campo não é usado. Mantido no schema como opcional p/ compat de payload.

    // Validação de horários de operação (quando habilitado).
    const sch = val.settings.schedule;
    if (sch && sch.enabled) {
      if (!sch.days || sch.days.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["settings", "schedule", "days"],
          message: "Selecione ao menos um dia",
        });
      }
      if (sch.start && sch.end && sch.end <= sch.start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["settings", "schedule", "end"],
          message: "O fim deve ser maior que o início",
        });
      }
    }

    // Período de vigência: se ambas as datas existem, fim >= início ("YYYY-MM-DD" → compara string).
    if (val.starts_at && val.ends_at && val.ends_at < val.starts_at) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ends_at"],
        message: "A data de término deve ser igual ou posterior à de início",
      });
    }
  });

export type CampaignFormValues = z.infer<typeof campaignSchema>;

/**
 * Defaults para o form de criação. Espelham o `defaultSettings()` do
 * `DialerCampaignController` (PHP) — manter em sincronia se mudar lá.
 *
 * O form abre na aba PREDICTIVE por padrão, então `settings` precisa ser um
 * shape válido do ramo PREDICTIVE da união discriminada.
 */
export const campaignDefaults: Partial<CampaignFormValues> = {
  description: "",
  queue_name: "",
  status: "DRAFT",
  starts_at: null,
  ends_at: null,
  settings: {
    dialer_type: "PREDICTIVE",
    aggressiveness_level: 1.0,
    wrapup_time_seconds: 5,
    pause_all_queues: true,
    max_attempts_per_phone: 3,
    retry_interval_minutes: 60,
    schedule: { enabled: false, days: [], start: "09:00", end: "18:00" },
  },
};
