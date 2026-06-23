/**
 * AgentDialog
 *
 * Diálogo de criação/edição de operadores do Call Center.
 *
 * @module modules/call-center/agents/agent-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { useCcAgents } from "@/hooks/use-call-center";
import { toast } from "@/lib/toast";
import { AgentForm } from "./agent-form";
import type {
  AgentCreateFormValues,
  AgentUpdateFormValues,
} from "./agent-validation";
import type { Agent } from "@/types/call-center";

/**
 * O banco grava os horários da jornada como TIME (HH:MM:SS); o formulário
 * (TimePicker) trabalha em HH:MM. Convertemos nas duas pontas: ao popular o
 * form tiramos os segundos, ao salvar recolocamos ":00" para o banco manter
 * HH:MM:SS.
 */
const toFormTime = (v: string) => (v ? v.slice(0, 5) : v);
const toDbTime = (v: string) => (/^\d{1,2}:\d{2}$/.test(v) ? `${v}:00` : v);

function withDbTimes<T extends AgentCreateFormValues | AgentUpdateFormValues>(
  data: T,
): T {
  return {
    ...data,
    entry_time: toDbTime(data.entry_time),
    break1_time: toDbTime(data.break1_time),
    lunch_time: toDbTime(data.lunch_time),
    break2_time: toDbTime(data.break2_time),
    exit_time: toDbTime(data.exit_time),
  } as T;
}

interface AgentDialogProps {
  open: boolean;
  agentId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function AgentDialog({ open, agentId, onOpenChange }: AgentDialogProps) {
  const { useAgent, createAction, updateAction } = useCcAgents();
  const { data: agent, isLoading: loadingAgent } = useAgent(agentId ?? null);
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!agentId;
  const title = isEditing ? "Editar Operador" : "Novo Operador";
  const formId = `agent-form-${agentId ?? "new"}`;

  const handleSubmit = async (
    data: AgentCreateFormValues | AgentUpdateFormValues,
  ) => {
    setIsLoading(true);
    try {
      if (isEditing && agentId) {
        await updateAction(agentId, withDbTimes(data));
        toast("Operador atualizado.", "success");
      } else {
        await createAction(withDbTimes(data) as AgentCreateFormValues);
        toast("Operador criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar operador.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const a = agent as Agent | undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="2xl"
      footer={
        <>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            variant="secondary"
            size="md"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            disabled={isLoading}
          >
            {isEditing ? "Salvar" : "Criar Operador"}
          </Button>
        </>
      }
    >
      {loadingAgent ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <AgentForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={
            a
              ? {
                  extension: a.extension,
                  name: a.name,
                  account_code: a.account_code,
                  project_id: a.project_id,
                  active: a.active,
                  agent_login: a.agent_login,
                  agent_password: "",
                  // API casta como boolean (true/false/null). As opções do select
                  // são "1"/"0" (string). `as "0"|"1"` era só assert de tipo (no-op
                  // em runtime) → boolean/null não casava a opção → select vazio +
                  // "Valor inválido". Converte de fato p/ a string esperada.
                  login_hour_active: a.login_hour_active ? "1" : "0",
                  login_lock_active: a.login_lock_active ? "1" : "0",
                  shift: a.shift,
                  entry_time: toFormTime(a.entry_time),
                  break1_time: toFormTime(a.break1_time),
                  lunch_time: toFormTime(a.lunch_time),
                  break2_time: toFormTime(a.break2_time),
                  exit_time: toFormTime(a.exit_time),
                  phone1: a.phone1 ?? "",
                  phone2: a.phone2 ?? "",
                  email: a.email ?? "",
                  observation: a.observation ?? "",
                }
              : undefined
          }
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isLoading={isLoading}
        />
      )}
    </Dialog>
  );
}
