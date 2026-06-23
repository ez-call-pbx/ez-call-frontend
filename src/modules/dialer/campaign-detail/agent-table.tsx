/**
 * AgentTable — tabela de agentes vinculados à campanha.
 *
 * Colunas: ramal, nome, status, ações. RowActionsMenu varia conforme status:
 *   - ACTIVE      → "Pausar vínculo", "Inativar", "Desvincular" (danger)
 *   - PAUSED      → "Retomar", "Inativar", "Desvincular" (danger)
 *   - INACTIVE    → "Reativar", "Desvincular" (danger)
 *
 * @module modules/dialer/campaign-detail/agent-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import {
  RowActionsMenu,
  type RowActionsMenuAction,
} from "@/components/Dropdown";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Tooltip } from "@/components/Tooltip";
import { Headphones, Pause, Play, Phone, PowerOff, Trash2 } from "lucide-react";
import type { CampaignAgent, CampaignAgentStatus } from "@/types/dialer";

/** Taxa 0..1 → "NN%". */
function pct(rate: number) {
  return `${Math.round((rate ?? 0) * 100)}%`;
}
/** Segundos → "Xm SSs" / "Ss" / "—". */
function formatTalk(seconds: number) {
  if (!seconds || seconds <= 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m${s.toString().padStart(2, "0")}s` : `${s}s`;
}

interface AgentTableProps {
  agents: CampaignAgent[];
  isLoading?: boolean;
  onChangeStatus: (
    agent: CampaignAgent,
    status: CampaignAgentStatus,
  ) => void;
  onUnlink: (agent: CampaignAgent) => void;
  /** Abre o SlideOver com os registros de chamadas atendidas do agente. */
  onViewCalls: (agent: CampaignAgent) => void;
}

const STATUS_LABEL: Record<CampaignAgentStatus, string> = {
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  INACTIVE: "Inativo",
};

const STATUS_CLASSES: Record<CampaignAgentStatus, string> = {
  ACTIVE:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  PAUSED:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  INACTIVE:
    "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
};

export function AgentTable({
  agents,
  isLoading = false,
  onChangeStatus,
  onUnlink,
  onViewCalls,
}: AgentTableProps) {
  if (!isLoading && agents.length === 0) {
    return (
      <EmptyState
        icon={Headphones}
        title="Nenhum agente vinculado"
        description="Vincule agentes para que possam receber chamadas desta campanha."
      />
    );
  }

  const buildActions = (a: CampaignAgent): RowActionsMenuAction[] => {
    const actions: RowActionsMenuAction[] = [
      {
        icon: Phone,
        label: "Ver chamadas",
        onClick: () => onViewCalls(a),
      },
    ];

    if (a.status === "ACTIVE") {
      actions.push({
        icon: Pause,
        label: "Pausar vínculo",
        onClick: () => onChangeStatus(a, "PAUSED"),
      });
      actions.push({
        icon: PowerOff,
        label: "Inativar",
        onClick: () => onChangeStatus(a, "INACTIVE"),
      });
    } else if (a.status === "PAUSED") {
      actions.push({
        icon: Play,
        label: "Retomar",
        onClick: () => onChangeStatus(a, "ACTIVE"),
      });
      actions.push({
        icon: PowerOff,
        label: "Inativar",
        onClick: () => onChangeStatus(a, "INACTIVE"),
      });
    } else if (a.status === "INACTIVE") {
      actions.push({
        icon: Play,
        label: "Reativar",
        onClick: () => onChangeStatus(a, "ACTIVE"),
      });
    }

    actions.push({
      icon: Trash2,
      label: "Desvincular",
      variant: "danger",
      onClick: () => onUnlink(a),
    });

    return actions;
  };

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Ramal</DataTable.HeaderCell>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Atendidas</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">TMA</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Conversão</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-10 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-10 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-10 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : agents.map((a) => {
              const mt = a.metrics;
              const answered = mt?.answered ?? 0;
              return (
                <DataTable.Row
                  key={a.id}
                  onClick={() => onViewCalls(a)}
                  className="cursor-pointer"
                >
                  <DataTable.Cell>
                    <code className="text-sm font-mono text-foreground">
                      {a.extension}
                    </code>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-sm text-muted-foreground">
                      {a.agent_name ?? `#${a.agent_id}`}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span
                      className={`text-sm tabular-nums ${answered > 0 ? "font-medium text-foreground" : "text-muted-foreground"}`}
                    >
                      {answered}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {mt && mt.answered > 0
                        ? formatTalk(mt.talk_avg_seconds)
                        : "—"}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {mt && mt.answered > 0 ? (
                      <Tooltip
                        content={`${mt.success}/${mt.answered} sucesso(s) · ${formatTalk(mt.talk_total_seconds)} no total`}
                      >
                        <span className="cursor-default text-sm tabular-nums text-foreground">
                          {pct(mt.success_rate)}
                        </span>
                      </Tooltip>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_CLASSES[a.status]}`}
                    >
                      {STATUS_LABEL[a.status]}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell
                    align="right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <RowActionsMenu actions={buildActions(a)} />
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
