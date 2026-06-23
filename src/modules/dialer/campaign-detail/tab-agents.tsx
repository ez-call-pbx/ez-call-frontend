/**
 * TabAgents — aba "Agentes vinculados" do detalhe da campanha.
 *
 * Lista de agentes + botão "Vincular agentes" que abre dialog com MultiSelect
 * (bulk replace). Ações por linha: pausar/retomar vínculo, inativar, desvincular.
 *
 * @module modules/dialer/campaign-detail/tab-agents
 */

"use client";

import { useState } from "react";
import { useDialerAgents } from "@/hooks/use-dialer-agents";
import { AgentTable } from "./agent-table";
import { AgentLinkDialog } from "./agent-link-dialog";
import { AgentCallsModal } from "./agent-calls-modal";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { UserPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import type { CampaignAgent, CampaignAgentStatus } from "@/types/dialer";

interface TabAgentsProps {
  campaignId: string | number;
  projectId?: number | null;
}

const STATUS_CHANGE_LABEL: Record<CampaignAgentStatus, string> = {
  ACTIVE: "Vínculo ativado.",
  PAUSED: "Vínculo pausado.",
  INACTIVE: "Vínculo inativado.",
};

export function TabAgents({ campaignId, projectId }: TabAgentsProps) {
  const { agents, isLoading, unlinkAction, setStatusAction } =
    useDialerAgents(campaignId);

  const [linkOpen, setLinkOpen] = useState(false);
  const [unlinking, setUnlinking] = useState<CampaignAgent | null>(null);
  const [callsAgent, setCallsAgent] = useState<CampaignAgent | null>(null);

  const handleChangeStatus = async (
    a: CampaignAgent,
    status: CampaignAgentStatus,
  ) => {
    try {
      await setStatusAction(a.agent_id, status);
      toast(STATUS_CHANGE_LABEL[status], "success");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao alterar status.",
        "error",
      );
    }
  };

  const handleUnlinkConfirm = async () => {
    if (!unlinking) return;
    try {
      await unlinkAction(unlinking.agent_id);
      toast("Agente desvinculado.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao desvincular.", "error");
    } finally {
      setUnlinking(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Agentes vinculados
          </h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Agentes que podem receber chamadas desta campanha.
          </p>
        </div>
        <ActionBar className="w-auto">
          <Button variant="primary" size="md" onClick={() => setLinkOpen(true)}>
            <UserPlus size={16} /> Vincular agentes
          </Button>
        </ActionBar>
      </div>

      <AgentTable
        agents={agents}
        isLoading={isLoading}
        onChangeStatus={handleChangeStatus}
        onUnlink={setUnlinking}
        onViewCalls={setCallsAgent}
      />

      <AgentLinkDialog
        open={linkOpen}
        campaignId={campaignId}
        projectId={projectId}
        onOpenChange={setLinkOpen}
      />

      <AgentCallsModal
        key={callsAgent?.agent_id ?? "none"}
        campaignId={campaignId}
        agent={callsAgent}
        isOpen={!!callsAgent}
        onClose={() => setCallsAgent(null)}
      />

      <ConfirmWithAwareness
        open={!!unlinking}
        onClose={() => setUnlinking(null)}
        onConfirm={handleUnlinkConfirm}
        title="Desvincular agente"
        message={
          <>
            Desvincular{" "}
            <strong>{unlinking?.agent_name ?? unlinking?.extension}</strong> da
            campanha? Ele deixa de receber chamadas, mas o histórico de
            atendimentos permanece intacto.
          </>
        }
        variant="danger"
        confirmText="Desvincular"
      />
    </div>
  );
}
