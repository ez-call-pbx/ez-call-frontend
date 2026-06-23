/**
 * QueueMemberRow
 *
 * Linha (`<DataTable.Row>`) de membro de fila — espelha `ExtensionQueue` do
 * ez-call-front com 9 colunas:
 *  T (A/R) · Ramal · Nome · DND · Logado · Status · Tempo · Número · [vazio]
 *
 * Recebe `derived` pré-calculado pelo QueueCard (status + event + call) e
 * apenas as slices de `panel` que a célula Tempo/Número precisa (`calls`,
 * `idle`). Esse shape estável permite `React.memo` cobrir o caso em que o
 * painel re-renderiza sem mudança neste ramal — evita reconciliation de
 * todas as linhas a cada mensagem WS.
 *
 * O `useLiveTick` ainda dispara re-render por segundo (não há como evitar
 * sem extrair a célula Tempo). Em volume isso é amortecido pelo memo nos
 * demais re-renders e por isolar o tick a esta linha.
 *
 * @module modules/monitoring/queues/queue-member-row
 */

"use client";

import { memo } from "react";
import { DataTable } from "@/components";
import { Tooltip } from "@/components/Tooltip";
import { cn } from "@/lib/utils";
import { dndReasonLabel } from "@/lib/monitoring/dnd-reasons";
import type { QueueMemberMonitoring } from "@/types/monitoring";
import { useLiveTick } from "../_shared/live-timer-context";
import { sec2time } from "../_shared/sec2time";
import { StatusBullet } from "../_shared/status-bullet";
import type { DeriveAgentStatusResult } from "../agents/agent-utils";
import { deriveCellState } from "../agents/agent-cell-derive";
import { AgentStatusBadge } from "../agents/agent-status-badge";

interface Props {
  member: QueueMemberMonitoring;
  /** Status já derivado pelo pai (QueueCard) — estável quando o ramal não muda. */
  derived: DeriveAgentStatusResult;
  /** Slice de `panel.extensionsCalls[ext]`. */
  calls: unknown;
  /** Slice de `panel.idlesAgents[ext]`. */
  idle: number | undefined;
  /** Ramal logado — pré-calculado pelo pai via loggedSet. */
  logged: boolean;
  /** Ramal em DND — pré-calculado pelo pai via dndSet. */
  dnd: boolean;
  /** Código cru do motivo de DND (para o tooltip do bullet). */
  dndReason?: string;
  /** Solicitação de desbloqueio pendente — quando true, linha pulsa em vermelho. */
  unlockRequest?: boolean;
  onClick?: (extension: string) => void;
}

function QueueMemberRowImpl({
  member,
  derived,
  calls,
  idle,
  logged,
  dnd,
  dndReason,
  unlockRequest = false,
  onClick,
}: Props) {
  const nowMs = useLiveTick();
  const ext = member.extension;
  const isAgent = member.isAgent ?? true;

  const cell = deriveCellState({
    calls,
    event: derived.event,
    idle,
    logged,
    nowMs,
  });

  // Tempo só é exibido quando há algo concreto para medir:
  //   call/pause → sempre mostra (cell.mode === "call"/"pause")
  //   idle      → só mostra se o member foi de fato classificado como
  //               "ocioso" pela cascata (passou no threshold + switch +
  //               guard sipCode). Disponível ou outro status: tempo oculto.
  const showIdleTempo =
    cell.mode === "idle" && derived.status === "ocioso";
  const showTempo =
    cell.mode === "call" || cell.mode === "pause" || showIdleTempo;
  const tempo = showTempo ? sec2time(cell.seconds) : "—";
  const numero =
    cell.mode === "call" && cell.number
      ? `${cell.number} (${cell.direction})`
      : "—";

  const handleSelect = onClick ? () => onClick(ext) : undefined;
  return (
    <DataTable.Row
      onClick={handleSelect}
      onKeyDown={
        handleSelect
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleSelect();
              }
            }
          : undefined
      }
      tabIndex={handleSelect ? 0 : undefined}
      role={handleSelect ? "button" : undefined}
      aria-label={
        handleSelect
          ? unlockRequest
            ? `Abrir perfil de ${member.name} — solicitação de desbloqueio pendente`
            : `Abrir perfil de ${member.name}`
          : undefined
      }
      className={cn(
        "text-xs",
        handleSelect &&
          "cursor-pointer hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        unlockRequest && "row-unlock-request",
      )}
    >
      <DataTable.CellGroup className="p-2">
        <DataTable.Cell className="text-center">
          <Tooltip content={isAgent ? "Agente" : "Ramal"}>
            <span
              className={cn(
                "inline-flex items-center justify-center w-5 h-5 rounded text-[10px] font-bold",
                isAgent
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                  : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400",
              )}
            >
              {isAgent ? "A" : "R"}
            </span>
          </Tooltip>
        </DataTable.Cell>
        <DataTable.Cell className="font-mono text-center">{ext}</DataTable.Cell>
        <DataTable.Cell>{member.name}</DataTable.Cell>
        <DataTable.Cell className="text-center">
          <StatusBullet
            active={dnd}
            tone="orange"
            activeLabel={
              dndReason
                ? `Em DND — ${dndReasonLabel(dndReason, { fallbackToRaw: true })}`
                : "Em DND"
            }
            inactiveLabel="Não está em DND"
          />
        </DataTable.Cell>
        <DataTable.Cell className="text-center">
          <StatusBullet
            active={logged}
            tone="green"
            activeLabel="Logado"
            inactiveLabel="Não logado"
          />
        </DataTable.Cell>
        <DataTable.Cell>
          <AgentStatusBadge
            status={derived.status}
            label={derived.event?.name}
          />
        </DataTable.Cell>
        <DataTable.Cell align="right" className="tabular-nums">
          {tempo}
        </DataTable.Cell>
        <DataTable.Cell className="font-mono text-center">
          {numero}
        </DataTable.Cell>
      </DataTable.CellGroup>
    </DataTable.Row>
  );
}

export const QueueMemberRow = memo(QueueMemberRowImpl);
