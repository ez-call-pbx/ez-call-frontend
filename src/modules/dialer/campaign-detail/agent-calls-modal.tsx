"use client";

/**
 * AgentCallsModal — modal (Dialog largo) com os REGISTROS de chamadas atendidas
 * de um agente numa campanha (`DialerCampaignCallController::agentCalls`, paginado).
 * Read-only. Modal (não SlideOver) por causa da tabela — mais largura; paginação
 * fixa no footer do Dialog. O pai keya por `agent_id` → trocar de agente remonta e
 * zera a página (sem useEffect de sync).
 *
 * @module modules/dialer/campaign-detail/agent-calls-modal
 */

import { useState } from "react";
import useSWR from "swr";
import { Dialog } from "@/components/Dialog";
import Pagination from "@/components/Pagination";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Phone, CheckCircle2 } from "lucide-react";
import { dialerApi } from "@/lib/api/dialer";
import type { CampaignAgent } from "@/types/dialer";

const LIMIT = 5;

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function fmtTalk(s: number) {
  if (!s || s <= 0) return "—";
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}m${sec.toString().padStart(2, "0")}s` : `${sec}s`;
}

interface AgentCallsModalProps {
  campaignId: string | number;
  agent: CampaignAgent | null;
  isOpen: boolean;
  onClose: () => void;
}

export function AgentCallsModal({
  campaignId,
  agent,
  isOpen,
  onClose,
}: AgentCallsModalProps) {
  const [page, setPage] = useState(1);

  const { data, isLoading } = useSWR(
    isOpen && agent ? ["agent-calls", campaignId, agent.agent_id, page] : null,
    async () => {
      const res = await dialerApi.getAgentCalls(
        campaignId,
        agent!.agent_id,
        `page=${page}&limit=${LIMIT}`,
      );
      if (res.error) throw new Error(res.error);
      return res.data;
    },
  );

  const rows = data?.data ?? [];
  const pagination = data?.pagination;
  const mt = agent?.metrics;

  const title = agent
    ? `Chamadas atendidas — ${agent.extension}${agent.agent_name ? ` (${agent.agent_name})` : ""}`
    : "Chamadas atendidas";

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={title}
      maxWidth="4xl"
      footer={
        pagination && pagination.totalPages > 1 ? (
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            alwaysVisible={false}
            className="mt-0 p-0 w-full border-none"
          />
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {mt && mt.answered > 0 && (
          <div className="flex flex-wrap gap-4 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            <span>
              <strong className="text-foreground">{mt.answered}</strong>{" "}
              atendidas
            </span>
            <span>
              TMA{" "}
              <strong className="text-foreground">
                {fmtTalk(mt.talk_avg_seconds)}
              </strong>
            </span>
            <span>
              Tempo total{" "}
              <strong className="text-foreground">
                {fmtTalk(mt.talk_total_seconds)}
              </strong>
            </span>
            <span>
              Conversão{" "}
              <strong className="text-foreground">
                {Math.round(mt.success_rate * 100)}%
              </strong>
            </span>
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto">
          {!isLoading && rows.length === 0 ? (
            <EmptyState
              icon={Phone}
              title="Nenhuma chamada atendida"
              description="Este agente ainda não atendeu chamadas do discador nesta campanha."
            />
          ) : (
            <DataTable.Root>
              <DataTable.Header>
                <DataTable.HeaderRow>
                  <DataTable.HeaderCell>Data/hora</DataTable.HeaderCell>
                  <DataTable.HeaderCell>Lead</DataTable.HeaderCell>
                  <DataTable.HeaderCell>Telefone</DataTable.HeaderCell>
                  <DataTable.HeaderCell>Desfecho</DataTable.HeaderCell>
                  <DataTable.HeaderCell align="right">
                    Duração
                  </DataTable.HeaderCell>
                </DataTable.HeaderRow>
              </DataTable.Header>
              <DataTable.Body>
                {isLoading
                  ? Array.from({ length: 5 }).map((_, i) => (
                      <DataTable.Row key={`s-${i}`}>
                        {Array.from({ length: 5 }).map((__, j) => (
                          <DataTable.Cell key={j}>
                            <SkeletonBar className="h-4 w-full" />
                          </DataTable.Cell>
                        ))}
                      </DataTable.Row>
                    ))
                  : rows.map((c) => (
                      <DataTable.Row key={c.id}>
                        <DataTable.Cell>
                          <span className="text-sm text-foreground">
                            {fmtDateTime(c.started_at)}
                          </span>
                        </DataTable.Cell>
                        <DataTable.Cell>
                          <span className="text-sm text-foreground">
                            {c.lead_name ?? `#${c.lead_id ?? "?"}`}
                          </span>
                        </DataTable.Cell>
                        <DataTable.Cell>
                          <code className="text-xs font-mono text-muted-foreground">
                            {c.phone ?? "—"}
                          </code>
                        </DataTable.Cell>
                        <DataTable.Cell>
                          {c.disposition_name ? (
                            <span className="inline-flex items-center gap-1 text-sm text-foreground">
                              {c.disposition_success ? (
                                <CheckCircle2
                                  size={13}
                                  className="text-green-600 dark:text-green-400"
                                />
                              ) : null}
                              {c.disposition_name}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              sem tabulação
                            </span>
                          )}
                        </DataTable.Cell>
                        <DataTable.Cell align="right">
                          <span className="text-sm tabular-nums text-muted-foreground">
                            {fmtTalk(c.talk_seconds)}
                          </span>
                        </DataTable.Cell>
                      </DataTable.Row>
                    ))}
              </DataTable.Body>
            </DataTable.Root>
          )}
        </div>
      </div>
    </Dialog>
  );
}
