/**
 * TabulationModal
 *
 * Modal de tabulação do painel do operador. Trabalha com DUAS fontes:
 *   - `attempt`  — uma chamada do discador já atendida (fluxo Etapa 7). Carrega o
 *     form via `useTabulationForm` e envia para POST `/dialer/attempts/{id}/tabulation`.
 *   - `callback` — uma chamada AGENDADA (callback PENDING). Carrega via
 *     `useCallbackTabulationForm` e envia para POST `/dialer/callbacks/{id}/tabulation`.
 *     Aqui a rediscagem é MANUAL: um botão "Discar" origina a chamada (make-call)
 *     antes do operador tabular.
 *
 * Renderiza o seletor de desfecho (disposition) + campos dinâmicos da campanha +
 * um agendamento opcional de retorno (quando o desfecho `requires_callback`). Segue
 * o idiom RHF de `modules/dialer/campaign-detail/field-form.tsx`.
 *
 * @module modules/operator/tabulation-modal
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { useWatch, useFormContext } from "react-hook-form";
import { Phone, PhoneOff } from "lucide-react";
import { Dialog } from "@/components/Dialog";
import {
  Form,
  Select,
  DatePicker,
  TimePicker,
  Input,
  Textarea,
} from "@/components/Form";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import {
  useTabulationForm,
  useCallbackTabulationForm,
} from "@/hooks/use-dialer-calls";
import { TabulationFieldControl } from "./tabulation-fields";
import { TabulationHistory } from "./tabulation-history";
import { ProtocolTag } from "./protocol-tag";
import {
  flagsToOutcome,
  OUTCOME_META,
} from "@/modules/dialer/campaign-detail/disposition-outcome";
import { BASE_URL } from "@/environments";
import { getEzcallAgentToken } from "@/lib/api/base";
import { operatorApi } from "@/lib/api/operator";
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";
import { toast } from "@/lib/toast";
import type {
  DialerAgentCall,
  DialerAgentScheduledCall,
  TabulationFormResponse,
  CallbackTabulationFormResponse,
  TabulationDisposition,
  TabulationField,
} from "@/types/dialer";

/**
 * Fonte do modal: uma chamada atendida (attempt) OU um agendamento (callback).
 * Discriminada por `kind` — só uma tabulação acontece por vez.
 */
export type TabulationSource =
  | { kind: "attempt"; call: DialerAgentCall }
  | { kind: "callback"; scheduled: DialerAgentScheduledCall };

async function postTabulation(path: string, body: Record<string, unknown>) {
  if (isPresentationActive()) {
    // Só pelo efeito colateral (toast de aviso); retornamos o shape próprio
    // de postTabulation ({ ok, status, json }), não o ApiResponse do helper.
    blockMutationInDemo("Tabular chamada");
    return {
      ok: false,
      status: 403,
      json: { message: "[demo] mutation blocked" },
    };
  }
  const token = getEzcallAgentToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { message?: string };
  return { ok: res.ok, status: res.status, json };
}

interface Props {
  source: TabulationSource | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Corpo do formulário — dentro do contexto RHF (`<Form>`). O `useWatch` precisa
 * desse contexto, por isso fica num componente filho do Form.
 */
function TabulationFormBody({
  dispositions,
  fields,
  isSaving,
  onCancel,
}: {
  dispositions: TabulationDisposition[];
  fields: TabulationField[];
  isSaving: boolean;
  onCancel: () => void;
}) {
  const { clearErrors } = useFormContext();
  const dispositionId = useWatch({ name: "disposition_id" }) as
    | string
    | undefined;
  const selected = dispositions.find((d) => String(d.id) === dispositionId);
  const showCallback = !!selected?.requires_callback;
  const skipRequired = !!selected?.skip_required_fields;

  const hasVisibleFields = fields.some((f) => f.visible);

  // Quando o desfecho dispensa os campos obrigatórios, limpa erros de validação
  // já materializados nos campos dinâmicos. O RHF não re-valida campos que não
  // foram tocados quando a regra `required` muda — sem isso, um erro "Campo
  // obrigatório" antigo ficaria preso na tela mesmo o campo já sendo opcional.
  useEffect(() => {
    if (skipRequired) {
      clearErrors(fields.map((f) => `field_${f.id}`));
    }
  }, [skipRequired, fields, clearErrors]);

  return (
    <div className="space-y-4">
      {/* Seção 1) Dados do lead — gravados de volta no lead ao tabular */}
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
          Dados do lead
        </h3>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <Input name="lead_name" label="Nome" placeholder="Nome do contato" />
          <Input
            name="lead_document"
            label="Documento"
            placeholder="CPF/CNPJ"
          />
          <Input
            name="lead_email"
            label="Email"
            type="email"
            placeholder="email@exemplo.com"
          />
          <Input
            name="lead_external_reference"
            label="Referência"
            placeholder="Referência externa"
          />
        </div>
      </section>

      {/* Seção 2) Campos dinâmicos da campanha — só se houver campo visível */}
      {hasVisibleFields && (
        <section className="mt-1 border-t pt-3">
          <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            Campos da campanha
          </h3>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            {fields.map((f) => (
              <div
                key={f.id}
                className={f.type === "TEXTAREA" ? "sm:col-span-2" : ""}
              >
                <TabulationFieldControl field={f} skipRequired={skipRequired} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Seção 3) Tabulação — desfecho + agendamento opcional, sempre por último */}
      <section className="mt-1 space-y-3 border-t pt-3">
        <h3 className="text-xs font-semibold uppercase text-muted-foreground">
          Tabulação
        </h3>
        <Select
          name="disposition_id"
          label="Tabulação"
          required
          placeholder="Selecione o desfecho"
          options={dispositions.map((d) => {
            const meta = OUTCOME_META[flagsToOutcome(d)];
            return {
              value: String(d.id),
              label: d.name,
              description: meta.description,
              badge: { label: meta.label, className: meta.pillClass },
            };
          })}
        />

        {/* Agendamento de retorno — data + horário, logo após o desfecho que o exige */}
        {showCallback && (
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            <DatePicker
              name="callback_date"
              label="Data do retorno"
              editable
              required
              // Retorno não pode ser agendado no passado: bloqueia no calendário
              // qualquer dia anterior a hoje (hoje continua selecionável).
              disabledDate={(date) => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                return date < today;
              }}
            />
            <TimePicker name="callback_time" label="Horário" required />
          </div>
        )}
        <Textarea
          name="notes"
          label="Observação (opcional)"
          rows={3}
          placeholder="Anote algo sobre este contato (fica visível no histórico)"
        />
      </section>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSaving}
        >
          Cancelar
        </Button>
        <Button type="submit" variant="primary" disabled={isSaving}>
          {isSaving ? "Salvando..." : "Tabular"}
        </Button>
      </div>
    </div>
  );
}

export function TabulationModal({ source, onClose, onSaved }: Props) {
  const isCallback = source?.kind === "callback";
  const attemptId = source?.kind === "attempt" ? source.call.attempt_id : null;
  const callbackId =
    source?.kind === "callback" ? source.scheduled.callback_id : null;

  // Ambos os hooks são chamados sempre (regra dos Hooks); o inativo recebe `null`.
  const attemptForm = useTabulationForm(attemptId);
  const callbackForm = useCallbackTabulationForm(callbackId);
  const form = (isCallback ? callbackForm.form : attemptForm.form) as
    | TabulationFormResponse
    | CallbackTabulationFormResponse
    | undefined;
  const isLoading = isCallback ? callbackForm.isLoading : attemptForm.isLoading;

  const [isSaving, setIsSaving] = useState(false);
  const [isDialing, setIsDialing] = useState(false);
  const [isHangingUp, setIsHangingUp] = useState(false);

  const fields = useMemo(() => form?.fields ?? [], [form]);
  const dispositions = useMemo(() => form?.dispositions ?? [], [form]);

  // Dados de fallback do cabeçalho (vêm da linha clicada; o form os refina).
  const fallback = useMemo(() => {
    if (source?.kind === "callback")
      return {
        leadName: source.scheduled.lead_name,
        phone: source.scheduled.phone,
        campaign: source.scheduled.campaign_name,
      };
    if (source?.kind === "attempt")
      return {
        leadName: source.call.lead_name,
        phone: source.call.phone as string | null,
        campaign: source.call.campaign_name,
      };
    return { leadName: null, phone: null, campaign: null };
  }, [source]);

  const formPhone = form
    ? isCallback
      ? (form as CallbackTabulationFormResponse).callback?.phone
      : (form as TabulationFormResponse).attempt?.phone
    : null;
  const phone = formPhone ?? fallback.phone;
  const campaignName = form?.campaign?.name ?? fallback.campaign;
  const leadName = form?.lead?.name ?? fallback.leadName;
  // Protocolo da chamada (só no fluxo de attempt; agendamento ainda não discou).
  const protocol =
    !isCallback && form
      ? ((form as TabulationFormResponse).attempt?.protocol ?? null)
      : null;

  // `defaultValues` do `<Form>` só são aplicados na montagem. Como os dados
  // chegam via SWR (assíncrono), montamos os defaults a partir dos field values
  // e usamos uma `key` no Form para forçar remount quando a fonte muda.
  const defaultValues = useMemo(() => {
    const dv: Record<string, unknown> = { disposition_id: "" };
    fields.forEach((f) => {
      dv[`field_${f.id}`] = f.value ?? "";
    });
    dv["lead_name"] = form?.lead?.name ?? "";
    dv["lead_document"] = form?.lead?.document ?? "";
    dv["lead_email"] = form?.lead?.email ?? "";
    dv["lead_external_reference"] = form?.lead?.external_reference ?? "";
    dv["callback_date"] = "";
    dv["callback_time"] = "09:00";
    dv["notes"] = "";
    return dv;
  }, [fields, form]);

  if (!source) return null;

  const handleDial = async () => {
    if (!phone) {
      toast("Sem telefone para discar.", "error");
      return;
    }
    setIsDialing(true);
    try {
      const res = await operatorApi.makeCall(phone);
      // `res.error` carrega a mensagem do backend (ex.: 422 "Seu ramal parece
      // não estar conectado" da checagem de disponibilidade) — mostra ela.
      if (res.error) toast(res.error || "Falha ao discar.", "error");
      else toast("Discando…", "success");
    } catch {
      toast("Falha ao discar.", "error");
    } finally {
      setIsDialing(false);
    }
  };

  const handleHangup = async () => {
    setIsHangingUp(true);
    try {
      const res = await operatorApi.hangupCall();
      if (res.error) {
        toast("Falha ao desligar.", "error");
      } else if (res.data?.success === false) {
        // Sem canal vivo no ramal — backend devolve a mensagem (ex.: "Nenhuma
        // chamada ativa no ramal"). Mostra como info, não como sucesso.
        toast(res.data.message || "Nenhuma chamada ativa no ramal", "info");
      } else {
        toast(res.data?.message || "Chamada finalizada", "success");
      }
    } catch {
      toast("Falha ao desligar.", "error");
    } finally {
      setIsHangingUp(false);
    }
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    const dispositionId = values.disposition_id;
    if (!dispositionId) {
      toast("Selecione um desfecho de tabulação.", "error");
      return;
    }

    // Separa as chaves `field_<id>` de volta em { id: value }.
    const fieldValues: Record<string, unknown> = {};
    Object.entries(values).forEach(([key, value]) => {
      if (key.startsWith("field_")) {
        fieldValues[key.slice("field_".length)] = value;
      }
    });

    const body: Record<string, unknown> = {
      disposition_id: Number(dispositionId),
      field_values: fieldValues,
    };
    body.lead = {
      name: values.lead_name ?? null,
      document: values.lead_document ?? null,
      email: values.lead_email ?? null,
      external_reference: values.lead_external_reference ?? null,
    };
    const notes = (values.notes as string | undefined)?.trim();
    body.notes = notes ? notes : null;
    // Combina data + horário do retorno num datetime (backend usa strtotime).
    if (values.callback_date) {
      // Reforço do bloqueio do calendário (`disabledDate`): barra também a data
      // passada DIGITADA no input editável (dd/mm/aaaa), que o calendário não cobre.
      // `callback_date` é YYYY-MM-DD → comparação de string já respeita a ordem.
      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      if ((values.callback_date as string) < todayIso) {
        toast("A data do retorno não pode ser no passado.", "error");
        return;
      }
      const time = (values.callback_time as string) || "09:00";
      body.callback_at = `${values.callback_date as string} ${time}`;
    }

    const path = isCallback
      ? `/painel-agentes/dialer/callbacks/${callbackId}/tabulation`
      : `/painel-agentes/dialer/attempts/${attemptId}/tabulation`;

    setIsSaving(true);
    try {
      const { ok, status, json } = await postTabulation(path, body);
      if (ok) {
        toast(
          isCallback
            ? "Tabulação registrada"
            : "Tabulação registrada — agente liberado",
          "success",
        );
        onSaved();
        onClose();
      } else if (status === 422) {
        toast(json.message || "Verifique os campos obrigatórios.", "error");
      } else {
        toast(json.message || "Falha ao tabular.", "error");
      }
    } catch {
      toast("Falha ao tabular.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const formKey = isCallback
    ? `cb-${callbackId}-${fields.length}`
    : `tab-${attemptId}-${fields.length}`;

  return (
    <Dialog
      open={!!source}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={isCallback ? "Tabular agendamento" : "Tabular chamada"}
      maxWidth="4xl"
      // Não fechar ao clicar fora — evita perder a tabulação por clique acidental
      // no backdrop. Fechar só pelo X, Cancelar ou ESC.
      closeOnOutsideClick={false}
    >
      <div className="space-y-4">
        {protocol && <ProtocolTag protocol={protocol} />}
        {/* Cabeçalho (nó pai): protocolo em destaque + lead / telefone / campanha */}
        <div className="space-y-3 rounded-lg border border-border bg-secondary/40 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {leadName || phone || "Lead"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {campaignName || "Campanha"}
                {phone ? ` · ${phone}` : ""}
                {form?.lead?.external_reference
                  ? ` · ${form.lead.external_reference}`
                  : ""}
              </p>
            </div>
            {isCallback && (
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDial}
                  disabled={isDialing || !phone}
                >
                  <Phone className="h-4 w-4" />
                  {isDialing ? "Discando…" : "Discar"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleHangup}
                  disabled={isHangingUp}
                  className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <PhoneOff className="h-4 w-4" />
                  {isHangingUp ? "Desligando…" : "Desligar"}
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {/* Coluna esquerda: formulário (caminho crítico — abre na hora) */}
          <div>
            {isLoading || !form ? (
              <div className="flex items-center justify-center py-10">
                <Loading />
              </div>
            ) : (
              <Form
                // remount quando muda a fonte ou o set de campos (defaultValues async)
                key={formKey}
                defaultValues={defaultValues}
                onSubmit={handleSubmit}
                showDefaultButtons={false}
                className="space-y-4"
              >
                <TabulationFormBody
                  dispositions={dispositions}
                  fields={fields}
                  isSaving={isSaving}
                  onCancel={onClose}
                />
              </Form>
            )}
          </div>

          {/* Coluna direita: histórico do contato (lazy, carrega em paralelo) */}
          <div className="md:border-l md:border-border md:pl-4">
            <TabulationHistory
              kind={isCallback ? "callback" : "attempt"}
              id={isCallback ? callbackId! : attemptId!}
            />
          </div>
        </div>
      </div>
    </Dialog>
  );
}
