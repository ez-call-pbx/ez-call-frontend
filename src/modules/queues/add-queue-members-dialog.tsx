/**
 * AddQueueMembersDialog
 *
 * Dialog filho aberto a partir do `QueueMembersDialog`. Permite adicionar
 * múltiplos ramais à fila em duas abas: Agentes (callcenter) e Ramais PABX.
 * Submit faz 1 PUT bulk em vez de N POSTs — atômico no backend.
 *
 * @module modules/queues/add-queue-members-dialog
 */

"use client";

import { useState, useMemo } from "react";
import { Dialog, Button, Tabs } from "@/components";
import Loading from "@/components/Loading";
import { MultiSelect } from "@/components/Form/Fields";
import { useEligibleQueueMembers } from "@/hooks/use-queues";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { toast } from "@/lib/toast";
import type { Queue, QueueMember } from "@/types/queues";

interface AddQueueMembersDialogProps {
  queue: Queue | null;
  /** Lista atual de membros — usada para excluí-los da lista elegível. */
  currentMembers: QueueMember[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chamado com a lista FINAL de membros (atuais + selecionados) — pai faz PUT. */
  onSubmit: (extensions: string[]) => Promise<unknown>;
}

export function AddQueueMembersDialog({
  queue,
  currentMembers,
  open,
  onOpenChange,
  onSubmit,
}: AddQueueMembersDialogProps) {
  const { hasModule } = useAdminAuth();
  const callcenterEnabled = hasModule("callcenter");
  const pbxEnabled = hasModule("pbx");

  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [selectedExtensions, setSelectedExtensions] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: eligible, isLoading } = useEligibleQueueMembers(
    currentMembers,
    open,
    { callcenter: callcenterEnabled, pbx: pbxEnabled },
  );

  const totalSelected = selectedAgents.length + selectedExtensions.length;

  const agentOptions = useMemo(
    () =>
      (eligible?.agents ?? []).map((o) => ({
        value: o.value,
        label: `${o.label} · ${o.group}`,
      })),
    [eligible],
  );

  const extensionOptions = useMemo(
    () =>
      (eligible?.extensions ?? []).map((o) => ({
        value: o.value,
        label: `${o.label} · ${o.group}`,
      })),
    [eligible],
  );

  const reset = () => {
    setSelectedAgents([]);
    setSelectedExtensions([]);
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    if (totalSelected === 0) return;
    setIsSubmitting(true);
    try {
      const finalList = [
        ...currentMembers.map((m) => String(m.extension)),
        ...selectedAgents,
        ...selectedExtensions,
      ];
      // Dedup (defensivo — não deveria haver overlap)
      const unique = Array.from(new Set(finalList));
      await onSubmit(unique);
      toast(`${totalSelected} membro(s) adicionado(s).`, "success");
      reset();
      onOpenChange(false);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Falha ao adicionar membros.",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title={`Adicionar membros — ${queue?.descr || queue?.extension || ""}`}
      maxWidth="2xl"
      footer={
        <>
          <Button
            variant="secondary"
            size="md"
            onClick={() => handleClose(false)}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={handleConfirm}
            disabled={totalSelected === 0 || isSubmitting}
          >
            {isSubmitting
              ? "Adicionando..."
              : `Adicionar (${totalSelected})`}
          </Button>
        </>
      }
    >
      {isLoading ? (
        <Loading message="Carregando ramais disponíveis..." />
      ) : !callcenterEnabled && !pbxEnabled ? (
        <p className="text-center text-sm text-muted-foreground py-8">
          Nenhum módulo de operadores (Call Center ou PABX) está habilitado.
        </p>
      ) : callcenterEnabled && pbxEnabled ? (
        <Tabs defaultValue="agents" variant="underline">
          <Tabs.List>
            <Tabs.Trigger value="agents">
              Agentes ({agentOptions.length})
            </Tabs.Trigger>
            <Tabs.Trigger value="extensions">
              Ramais PABX ({extensionOptions.length})
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="agents" className="pt-4">
            <MultiSelect
              name="agents"
              label="Selecione agentes do call center"
              placeholder="Buscar agente..."
              searchPlaceholder="Buscar por ramal, nome ou projeto..."
              emptyText="Nenhum agente disponível."
              options={agentOptions}
              value={selectedAgents}
              onChange={setSelectedAgents}
              showSelectAll
              selectAllLabel="Selecionar todos"
              modal={false}
            />
          </Tabs.Content>

          <Tabs.Content value="extensions" className="pt-4">
            <MultiSelect
              name="extensions"
              label="Selecione ramais do PABX"
              placeholder="Buscar ramal..."
              searchPlaceholder="Buscar por ramal, nome ou departamento..."
              emptyText="Nenhum ramal disponível."
              options={extensionOptions}
              value={selectedExtensions}
              onChange={setSelectedExtensions}
              showSelectAll
              selectAllLabel="Selecionar todos"
              modal={false}
            />
          </Tabs.Content>
        </Tabs>
      ) : callcenterEnabled ? (
        <MultiSelect
          name="agents"
          label={`Selecione agentes do call center (${agentOptions.length})`}
          placeholder="Buscar agente..."
          searchPlaceholder="Buscar por ramal, nome ou projeto..."
          emptyText="Nenhum agente disponível."
          options={agentOptions}
          value={selectedAgents}
          onChange={setSelectedAgents}
          showSelectAll
          selectAllLabel="Selecionar todos"
          modal={false}
        />
      ) : (
        <MultiSelect
          name="extensions"
          label={`Selecione ramais do PABX (${extensionOptions.length})`}
          placeholder="Buscar ramal..."
          searchPlaceholder="Buscar por ramal, nome ou departamento..."
          emptyText="Nenhum ramal disponível."
          options={extensionOptions}
          value={selectedExtensions}
          onChange={setSelectedExtensions}
          showSelectAll
          selectAllLabel="Selecionar todos"
          modal={false}
        />
      )}
    </Dialog>
  );
}
