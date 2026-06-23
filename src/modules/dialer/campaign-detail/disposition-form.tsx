/**
 * DispositionForm — form de criar/editar tabulação.
 *
 * O comportamento é escolhido por um campo único "Resultado da tabulação" (Select de 2
 * linhas). O mapeamento outcome↔flags acontece no disposition-dialog. Combinações
 * impossíveis deixam de existir por construção (sem auto-cleanup, sem aviso).
 *
 * @module modules/dialer/campaign-detail/disposition-form
 */

"use client";

import { memo } from "react";
import { Form, Input, Select, Switch, TextArea } from "@/components/Form";
import { OUTCOME_OPTIONS } from "./disposition-outcome";
import {
  dispositionSchema,
  dispositionDefaults,
  type DispositionFormValues,
} from "./disposition-validation";

interface DispositionFormProps {
  defaultValues?: Partial<DispositionFormValues>;
  onSubmit: (data: DispositionFormValues) => Promise<void>;
  isLoading?: boolean;
  formId?: string;
}

export const DispositionForm = memo(function DispositionForm({
  defaultValues,
  onSubmit,
  isLoading = false,
  formId,
}: DispositionFormProps) {
  void isLoading;

  const merged = { ...dispositionDefaults, ...defaultValues };

  return (
    <Form
      id={formId}
      schema={dispositionSchema}
      defaultValues={merged}
      onSubmit={onSubmit}
      showDefaultButtons={false}
      className="space-y-4"
    >
      <Input
        name="name"
        label="Nome"
        required
        placeholder="Ex.: Contato realizado com sucesso"
      />

      <Select
        name="outcome"
        label="Resultado da tabulação"
        required
        options={OUTCOME_OPTIONS}
        infoText="Define o que acontece com o lead quando o operador escolher esta tabulação."
      />

      <TextArea
        name="description"
        label="Descrição"
        rows={2}
        placeholder="Quando usar essa tabulação (opcional)"
      />

      <Switch
        name="is_recyclable"
        label="Reciclável"
        infoText="Leads tabulados assim podem ser reciclados (rediscados) numa nova rodada de reciclagem."
      />

      <Switch
        name="skip_required_fields"
        label="Dispensar campos obrigatórios"
        infoText="O operador pode salvar esta tabulação sem preencher os campos obrigatórios da campanha (ex.: Agendamento)."
      />
    </Form>
  );
});
