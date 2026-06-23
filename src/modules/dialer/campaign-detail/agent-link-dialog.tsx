/**
 * AgentLinkDialog — vincula agentes à campanha (bulk replace).
 *
 * Usa o endpoint `PUT /dialer/campaigns/{id}/agents/` (bulk replace, transacional):
 *   - Recebe `agent_ids: number[]` — backend valida todos antes de gravar.
 *   - Substitui a lista inteira; agentes que já estavam ficam, novos entram,
 *     desmarcados saem.
 *
 * A seleção usa `MultiSelectList` (lista sempre visível + busca, sem dropdown):
 * o usuário vê e filtra todos os agentes ativos direto no modal. Como não há
 * popover, não precisa mais do `modal={false}` que o `MultiSelect` exigia dentro
 * de Dialog (memória `project_dialog_popover_interaction`).
 *
 * @module modules/dialer/campaign-detail/agent-link-dialog
 */

"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { MultiSelectList } from "@/components";
import { useDialerAgents } from "@/hooks/use-dialer-agents";
import { toast } from "@/lib/toast";

interface AgentLinkDialogProps {
  open: boolean;
  campaignId: string | number;
  projectId?: number | null;
  onOpenChange: (open: boolean) => void;
}

interface AgentOption {
  value: string;
  label: string;
}

export function AgentLinkDialog({
  open,
  campaignId,
  projectId,
  onOpenChange,
}: AgentLinkDialogProps) {
  const { agents, replaceAction } = useDialerAgents(campaignId);

  // Lista de candidatos filtrada pelo projeto da campanha.
  // SWR key é null quando projectId ausente → fetch suspenso (campanha sempre tem projeto).
  const candidatesKey = projectId
    ? `/callcenter/agents/list?project_id=${projectId}`
    : null;
  const { data: optionsData, isLoading: loadingOptions } = useSWR<
    AgentOption[]
  >(candidatesKey, swrFetcher);

  const options = optionsData ?? [];

  const [selected, setSelected] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Inicializa o MultiSelect com os agentes JÁ vinculados sempre que abrir.
  // O ID no backend é number; o MultiSelect lida com string — coerção explícita.
  // Sync controlado: roda só quando Dialog abre (open → true) ou quando a lista
  // de agentes vinculados muda no SWR (ex.: depois de salvar). Não é cascading
  // render — é inicialização. Padrão dos `*-filters.tsx` do projeto.
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com prop open/agents
      setSelected(agents.map((a) => String(a.agent_id)));
    }
  }, [open, agents]);

  const handleSubmit = async () => {
    setIsLoading(true);
    try {
      const ids = selected
        .map((s) => Number(s))
        .filter((n) => Number.isFinite(n));
      const result = await replaceAction(ids);
      toast(
        `Vínculo atualizado (${result?.count ?? ids.length} agente(s) vinculado(s)).`,
        "success",
      );
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar vínculo.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Vincular agentes"
      fullContent={true}
      maxWidth="lg"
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
            type="button"
            onClick={handleSubmit}
            variant="primary"
            size="md"
            disabled={isLoading || loadingOptions}
          >
            Salvar
          </Button>
        </>
      }
    >
      <MultiSelectList
        flush
        maxHeight="55vh"
        options={options}
        value={selected}
        onChange={setSelected}
        loading={loadingOptions}
        searchPlaceholder="Buscar agente..."
        emptyText="Nenhum agente ativo encontrado."
      />
    </Dialog>
  );
}
