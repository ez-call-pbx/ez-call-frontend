/**
 * CampaignForm — formulário de criação/edição de campanha do Discador.
 *
 * Duas seções verticais:
 *   1. Dados básicos: nome + projeto (mesma linha) + descrição
 *   2. Discagem: tipo (PREDICTIVE/AUTOMATIC/URA) via abas + campos condicionais
 *      por tipo + campos comuns (tentativas, ativo)
 *
 * `settings` é aninhado no payload, então usamos prefixos `settings.X` nos
 * `name=` dos campos — `react-hook-form` faz o nesting automaticamente.
 *
 * O tipo de discador é escolhido por ABAS (não mais por Select). A aba ativa
 * governa quais campos aparecem (matriz por tipo). Como o schema é uma
 * `discriminatedUnion("dialer_type", ...)`, ao trocar de aba preenchemos os
 * defaults obrigatórios do ramo destino (TypeScript não valida os `name=`
 * string contra o ramo ativo — validação só no runtime via Zod).
 *
 * @module modules/dialer/campaigns/campaign-form
 */

"use client";

import { memo, useMemo } from "react";
import { useFormContext } from "react-hook-form";
import {
  Form,
  Input,
  Select,
  Switch,
  NumberInput,
  TextArea,
  Days,
  TimePicker,
  DatePicker,
} from "@/components/Form";
import { Tabs, Card } from "@/components";
import { Gauge, PhoneOutgoing, Bot } from "lucide-react";
import { useProjectOptions } from "@/hooks/use-call-center";
import { useIvrOptions } from "@/hooks/use-dialer-ivrs";
import type { DialerType } from "@/types/dialer";
import {
  campaignSchema,
  campaignDefaults,
  type CampaignFormValues,
} from "./campaign-validation";

interface CampaignFormProps {
  defaultValues?: Partial<CampaignFormValues>;
  onSubmit: (data: CampaignFormValues) => Promise<void>;
  isLoading?: boolean;
  formId?: string;
  /**
   * Edição de campanha existente. Quando `true`, o tipo de discagem fica
   * BLOQUEADO — não pode ser alterado após a criação (o tipo governa o ramo da
   * união discriminada do schema + a strategy de runtime do `DialerPipeline`).
   */
  isEditing?: boolean;
}

/**
 * Seção de discagem: abas por tipo de discador + campos comuns.
 *
 * Renderizada DENTRO de `<Form>` para acessar `useFormContext` (mesmo padrão
 * do `OptionsManager` em `campaign-detail/field-form.tsx`). `ivrOptions` chega
 * via prop para não duplicar fetch. O Preditivo NÃO escolhe fila (a fila-suporte
 * é criada/gerida automaticamente pela API — ver DialerQueueService).
 */
function DialerTypeSection({
  ivrOptions,
  isEditing,
}: {
  ivrOptions: Array<{ value: string; label: string }>;
  isEditing: boolean;
}) {
  const { watch, setValue, getValues } = useFormContext<CampaignFormValues>();

  const dialerType = (watch("settings.dialer_type") ??
    "PREDICTIVE") as DialerType;

  /**
   * A aba URA só aparece se houver pelo menos uma URA cadastrada (`ivrOptions`).
   * Sem URA não há o que selecionar — discagem em massa por URA fica indisponível.
   *
   * Exceção: ao EDITAR uma campanha que JÁ é URA, mantemos a aba mesmo que a lista
   * esteja vazia (URAs apagadas depois) — `dialerType` vem do form, não da lista;
   * esconder a aba ativa deixaria o conteúdo (URA selecionada/pacing) sem renderizar.
   */
  const showUraTab = ivrOptions.length > 0 || dialerType === "URA";

  /**
   * Ao trocar de aba, garante os campos obrigatórios do ramo destino. O schema
   * é uma união discriminada — cada ramo exige um conjunto próprio de campos, e
   * o TypeScript NÃO valida os `name=` string contra o ramo ativo. Sem este
   * preenchimento, o submit falha na validação Zod por campo ausente.
   *
   * Não limpamos campos de outros ramos: o `discriminatedUnion` os ignora no
   * parse, então deixá-los é inofensivo e preserva o valor caso o usuário volte.
   */
  function handleTypeChange(v: DialerType) {
    // Em edição o tipo é imutável. Os triggers não-ativos já vão `disabled`, mas
    // guardamos aqui também (defesa em profundidade contra teclado/programático).
    if (isEditing) return;

    setValue("settings.dialer_type", v, {
      shouldValidate: true,
      shouldDirty: true,
    });

    if (v === "URA") {
      const tc =
        (getValues("settings.type_config" as never) as
          | { ivr_id?: unknown }
          | undefined) ?? {};
      setValue(
        "settings.type_config" as never,
        { ivr_id: tc.ivr_id ?? undefined } as never,
        { shouldValidate: false },
      );
      // max_parallel_calls (pacing da URA) é OBRIGATÓRIO: sem ele a campanha fica ACTIVE mas
      // não disca. Pré-preenche o default sugerido (1) p/ nunca nascer vazio; o usuário ajusta.
      const mpc = getValues("settings.max_parallel_calls" as never) as unknown;
      if (mpc == null || mpc === "") {
        setValue("settings.max_parallel_calls" as never, 1 as never);
      }
    }

    if (v === "PREDICTIVE") {
      if (getValues("settings.aggressiveness_level" as never) == null) {
        setValue("settings.aggressiveness_level" as never, 1.0 as never);
      }
      if (getValues("settings.wrapup_time_seconds" as never) == null) {
        setValue("settings.wrapup_time_seconds" as never, 5 as never);
      }
      if (getValues("settings.pause_all_queues" as never) == null) {
        setValue("settings.pause_all_queues" as never, true as never);
      }
    }

    if (v === "AUTOMATIC") {
      if (getValues("settings.wrapup_time_seconds" as never) == null) {
        setValue("settings.wrapup_time_seconds" as never, 5 as never);
      }
    }
  }

  return (
    <section className="space-y-4">
      <Card>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">
          Discagem
        </h3>
        <Tabs
          value={dialerType}
          variant="pill"
          onValueChange={(v) => handleTypeChange(v as DialerType)}
        >
          <Tabs.List className="w-full justify-start">
            {/* Em edição, bloqueia trocar de tipo: só o tipo atual fica clicável
                (já é o ativo), os demais ficam desabilitados/esmaecidos. */}
            <Tabs.Trigger
              value="PREDICTIVE"
              disabled={isEditing && dialerType !== "PREDICTIVE"}
            >
              <span className="inline-flex items-center gap-1.5">
                <Gauge size={16} /> Preditivo
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="AUTOMATIC"
              disabled={isEditing && dialerType !== "AUTOMATIC"}
            >
              <span className="inline-flex items-center gap-1.5">
                <PhoneOutgoing size={16} /> Automático
              </span>
            </Tabs.Trigger>
            {showUraTab && (
              <Tabs.Trigger
                value="URA"
                disabled={isEditing && dialerType !== "URA"}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Bot size={16} /> URA
                </span>
              </Tabs.Trigger>
            )}
          </Tabs.List>

          {isEditing && (
            <p className="mt-3 text-xs text-muted-foreground">
              O tipo de discagem não pode ser alterado após a criação da
              campanha.
            </p>
          )}

          {/* ── PREDICTIVE ─────────────────────────────────────────────── */}
          <Tabs.Content value="PREDICTIVE" className="space-y-4 pt-4">
            <p className="text-sm text-muted-foreground">
              A fila de atendimento é criada e gerenciada automaticamente para
              esta campanha. Vincule os agentes na aba Agentes após salvar.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <NumberInput
                name="settings.aggressiveness_level"
                label="Agressividade"
                min={0.1}
                max={10}
                step={0.1}
                infoText="1.0 = 1 chamada por agente disponível"
              />
              <NumberInput
                name="settings.wrapup_time_seconds"
                label="Pausa de operação (s)"
                infoText="Tempo após a chamada finalizar para o agente realizar alguma ação. Ex.: tablulação/report"
                min={0}
                max={300}
              />
            </div>
            <Switch
              name="settings.pause_all_queues"
              label="Pausar agente em todas as filas durante atendimento"
              helpTip="Habilitado pausa em todas as filas | Desabilitado apenas na fila da campanha"
            />
          </Tabs.Content>

          {/* ── AUTOMATIC ──────────────────────────────────────────────── */}
          <Tabs.Content value="AUTOMATIC" className="space-y-4 pt-4">
            <p className="text-sm text-muted-foreground">
              No modo automático cada agente recebe um lead 1:1 no próprio
              ramal. Os agentes são definidos na seção de agentes da campanha.
            </p>
            <NumberInput
              name="settings.wrapup_time_seconds"
              label="Pausa de operação (s)"
              infoText="Tempo após a chamada finalizar para o agente realizar alguma ação. Ex.: tablulação/report"
              min={0}
              max={300}
            />
          </Tabs.Content>

          {/* ── URA ────────────────────────────────────────────────────── */}
          {showUraTab && (
            <Tabs.Content value="URA" className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <Select
                  name="settings.type_config.ivr_id"
                  label="URA"
                  required
                  options={ivrOptions}
                  placeholder="Selecione uma URA"
                  infoText="Fluxo de URA (ivr-N) que recebe as chamadas discadas em massa."
                />
                <NumberInput
                  name="settings.max_parallel_calls"
                  label="Máx. chamadas simultâneas"
                  required
                  min={1}
                  infoText="Pacing da URA: quantas chamadas no máximo ao mesmo tempo. Obrigatório (sem ele a URA não disca)."
                />
              </div>
            </Tabs.Content>
          )}
        </Tabs>
      </Card>
      {/* ── Campos comuns aos 3 tipos (fora das abas) ─────────────────── */}
      <Card className="space-y-4 pt-4">
        <div className="grid grid-cols-2 gap-4">
          <NumberInput
            name="settings.max_attempts_per_phone"
            label="Tentativas por telefone"
            min={1}
            max={20}
          />
          <NumberInput
            name="settings.retry_interval_minutes"
            label="Intervalo entre tentativas (min)"
            min={0}
            max={10080}
          />
        </div>
      </Card>
    </section>
  );
}

/**
 * Seção de horários de operação (dayparting). Universal — fora das abas de tipo.
 * Renderizada DENTRO de `<Form>` para acessar `useFormContext`.
 */
function ScheduleSection() {
  const { watch } = useFormContext<CampaignFormValues>();
  const scheduleEnabled = watch("settings.schedule.enabled");

  return (
    <section className="space-y-4">
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4 flex items-center gap-2">
          Horários de operação
        </h3>

        <Switch
          name="settings.schedule.enabled"
          label="Restringir por horário de operação"
          helpTip="Quando ativo, a campanha só disca nos dias e na janela definidos."
        />

        {scheduleEnabled && (
          <>
            <Days name="settings.schedule.days" label="Dias da operação" />
            <div className="grid grid-cols-2 gap-4">
              <TimePicker name="settings.schedule.start" label="Início" />
              <TimePicker name="settings.schedule.end" label="Fim" />
            </div>
          </>
        )}
      </Card>
    </section>
  );
}

/**
 * Período de vigência: datas (calendário) de início/fim da campanha. Ambas opcionais
 * (início vazio = começa já; fim vazio = sem prazo). O dialer só disca dentro do range.
 * Campos top-level (`starts_at`/`ends_at`), distintos do schedule (horário recorrente).
 */
function VigenciaSection() {
  return (
    <section className="space-y-4">
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4 flex items-center gap-2">
          Período de vigência
        </h3>
        <p className="text-xs text-muted-foreground">
          A campanha só opera dentro deste período. Deixe em branco para sem
          limite (início = começa imediatamente; fim = sem prazo).
        </p>
        <div className="grid grid-cols-2 gap-4">
          <DatePicker name="starts_at" label="Data de início" editable />
          <DatePicker name="ends_at" label="Data de término" editable />
        </div>
      </Card>
    </section>
  );
}

export const CampaignForm = memo(function CampaignForm({
  defaultValues,
  onSubmit,
  isLoading = false,
  formId,
  isEditing = false,
}: CampaignFormProps) {
  void isLoading;

  // ── Options ─────────────────────────────────────────────────────────────
  const { data: projectsRaw } = useProjectOptions();
  const projectOptions = useMemo(
    () =>
      (
        (projectsRaw ?? []) as Array<{ value: number | string; label: string }>
      ).map((p) => ({ value: String(p.value), label: p.label })),
    [projectsRaw],
  );

  const { data: ivrOptions = [] } = useIvrOptions();

  // ── Defaults: mescla os defaults canônicos com o que veio do servidor ──
  const mergedDefaults = useMemo(() => {
    const fromServer = (defaultValues ?? {}) as Record<string, unknown>;
    const serverSettings = (fromServer.settings ?? {}) as Record<
      string,
      unknown
    >;
    const serverTypeConfig = serverSettings.type_config as
      | Record<string, unknown>
      | null
      | undefined;
    return {
      ...campaignDefaults,
      ...fromServer,
      // project_id vem como number do GET, mas o Radix Select compara strict-string
      // contra `projectOptions[*].value` (também stringificado acima). Sem este coerção
      // explícita, o select fica vazio no edit. Vide [[feedback-list-endpoint-value-label]].
      project_id:
        fromServer.project_id != null
          ? String(fromServer.project_id)
          : undefined,
      settings: {
        ...campaignDefaults.settings!,
        ...serverSettings,
        // Preserva `type_config` no edit e stringifica `ivr_id` — o Select de URA
        // compara strict-string contra `ivrOptions[*].value` (string). Sem isso o
        // dropdown fica vazio ao editar uma campanha URA. Mesmo motivo do project_id.
        ...(serverTypeConfig
          ? {
              type_config: {
                ...serverTypeConfig,
                ivr_id:
                  serverTypeConfig.ivr_id != null
                    ? String(serverTypeConfig.ivr_id)
                    : undefined,
              },
            }
          : {}),
        // URA exige max_parallel_calls (pacing). Campanha antiga pode estar com null →
        // pré-preenche o default sugerido (1) p/ o usuário ver/ajustar e não salvar vazio.
        ...(serverSettings.dialer_type === "URA" &&
        (serverSettings.max_parallel_calls == null ||
          serverSettings.max_parallel_calls === "")
          ? { max_parallel_calls: 1 }
          : {}),
      },
    } as Partial<CampaignFormValues>;
  }, [defaultValues]);

  return (
    <Form
      id={formId}
      schema={campaignSchema}
      defaultValues={mergedDefaults}
      onSubmit={onSubmit}
      showDefaultButtons={false}
      className="space-y-6"
    >
      {/* ── Seção 1: Básico ─────────────────────────────────────────── */}
      <section className="space-y-4">
        <Card className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">
            Dados básicos
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <Input
              name="name"
              label="Nome da campanha"
              required
              placeholder="Ex.: Cobranças Maio 2026"
            />
            <Select
              name="project_id"
              label="Projeto"
              required
              options={projectOptions}
              placeholder="Selecione um projeto"
            />
          </div>

          <TextArea
            name="description"
            label="Descrição"
            rows={2}
            placeholder="Contexto da campanha (opcional)"
          />
        </Card>
      </section>

      {/* ── Seção 2: Discagem (abas por tipo + comuns) ──────────────── */}
      <DialerTypeSection ivrOptions={ivrOptions} isEditing={isEditing} />

      {/* ── Seção 3: Período de vigência (datas de início/fim) ──────── */}
      <VigenciaSection />

      {/* ── Seção 4: Horários de operação (universal, fora das abas) ── */}
      <ScheduleSection />
    </Form>
  );
});
