/**
 * AgentTable
 *
 * Tabela densa do painel de Agentes — espelha colunas e cascata do ez-call-front:
 *  Nome · Projeto · Turno · Ramal · DND · Logado · Status · Tempo · Número
 *
 * As colunas "Tempo" e "Número" mudam de significado conforme o estado:
 *  - Em chamada: tempo = duração da chamada, número = calleridnum (+R/O)
 *  - Em pausa:   tempo = tempo da pausa (eventTime ou delay se LOCKED)
 *  - Ocioso:     tempo = tempo ocioso (idleSeconds)
 *  - Outros:     tempo e número vazios
 *
 * Colunas DND e Logado renderizam bullets (StatusBullet) espelhando
 * `ExtensionInDND` e `ExtensionLogged` do ez-call-front.
 *
 * @module modules/monitoring/agents/agent-table
 */

"use client";

import { useMemo } from "react";
import { DataTable } from "@/components";
import { cn } from "@/lib/utils";
import { AgentStatusBadge } from "./agent-status-badge";
import { useLiveTick } from "../_shared/live-timer-context";
import { sec2time } from "../_shared/sec2time";
import { StatusBullet } from "../_shared/status-bullet";
import { dndReasonLabel } from "@/lib/monitoring/dnd-reasons";
import { deriveAgentStatus } from "./agent-utils";
import { deriveCellState } from "./agent-cell-derive";
import type { AgentEventStatus } from "@/types/monitoring";
import type { MonitoringPanelState } from "@/hooks/use-monitoring";

export interface AgentRow {
  extension: string;
  name: string;
  project_name?: string;
  shift?: string;
}

export type AgentSortKey =
  | "name"
  | "project_name"
  | "shift"
  | "extension"
  | "dnd"
  | "logged"
  | "status";

interface AgentTableProps {
  rows: AgentRow[];
  panel: MonitoringPanelState;
  onSelectRow: (extension: string) => void;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  /** Switch "Considerar ociosos" — afeta a cascata de status. */
  idleEnabled: boolean;
  /** Threshold em minutos. Só conta como ocioso se idleSeconds >= idleMinutes*60. */
  idleMinutes: number;
  /** Sets memoizados pelo painel — evitam Array.includes O(n) por linha. */
  loggedSet: Set<number>;
  dndSet: Set<number>;
}

export function AgentTable({
  rows,
  panel,
  onSelectRow,
  currentSort,
  onSort,
  idleEnabled,
  idleMinutes,
  loggedSet,
  dndSet,
}: AgentTableProps) {
  const nowMs = useLiveTick();

  // Set para O(1) na verificação por linha (lista pode ter centenas de ramais
  // e o array vem do hook sem deduplicação). Espelha a regra MONITORING_RULES.
  const unlockRequestSet = useMemo(
    () => new Set(panel.unlockedRequests),
    [panel.unlockedRequests],
  );

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable
            sortKey="name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Nome
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable
            sortKey="project_name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Projeto
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable
            sortKey="shift"
            currentSort={currentSort}
            onSort={onSort}
          >
            Turno
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable
            sortKey="extension"
            currentSort={currentSort}
            onSort={onSort}
            className="[&>div]:justify-center"
          >
            Ramal
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable
            sortKey="dnd"
            currentSort={currentSort}
            onSort={onSort}
            className="[&>div]:justify-center"
          >
            DND
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable
            sortKey="logged"
            currentSort={currentSort}
            onSort={onSort}
            className="[&>div]:justify-center"
          >
            Logado
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable
            sortKey="status"
            currentSort={currentSort}
            onSort={onSort}
          >
            Status
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Tempo</DataTable.HeaderCell>
          <DataTable.HeaderCell>Número</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {rows.map((row) => {
          const ext = row.extension;
          const extNum = Number(ext);
          const logged = loggedSet.has(extNum);
          const event = panel.eventStatus[ext] as AgentEventStatus | undefined;
          const idle = panel.idlesAgents[ext];
          const dnd = dndSet.has(extNum);
          const dndReason = panel.extensionsDndTypes[extNum];

          const derived = deriveAgentStatus({
            ext,
            panel,
            idleEnabled,
            idleMinutes,
            loggedSet,
            dndSet,
          });

          const cell = deriveCellState({
            calls: panel.extensionsCalls[ext],
            event,
            idle,
            logged,
            nowMs,
          });

          // Tempo de ociosidade só aparece quando o agente foi de fato
          // classificado como "ocioso" pela cascata (switch + threshold).
          // call/pause sempre mostram. Espelha o painel de Filas
          // (queue-member-row) — sem isso o contador de ociosidade vaza
          // para linhas "Disponível" (deriveCellState ignora idleEnabled).
          const showIdleTempo =
            cell.mode === "idle" && derived.status === "ocioso";
          const showTempo =
            cell.mode === "call" || cell.mode === "pause" || showIdleTempo;
          const tempo = showTempo ? sec2time(cell.seconds) : "—";
          const numero =
            cell.mode === "call" && cell.number
              ? `${cell.number} (${cell.direction})`
              : "—";

          const hasUnlockRequest = unlockRequestSet.has(extNum);

          return (
            <DataTable.Row
              key={ext}
              onClick={() => onSelectRow(ext)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectRow(ext);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={
                hasUnlockRequest
                  ? `Abrir perfil de ${row.name} — solicitação de desbloqueio pendente`
                  : `Abrir perfil de ${row.name}`
              }
              className={cn(
                "cursor-pointer hover:bg-muted/40 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                hasUnlockRequest && "row-unlock-request",
              )}
            >
              <DataTable.CellGroup className="p-2">
                <DataTable.Cell>{row.name}</DataTable.Cell>
                <DataTable.Cell>{row.project_name ?? "—"}</DataTable.Cell>
                <DataTable.Cell className="capitalize">
                  {row.shift?.toLowerCase() ?? "—"}
                </DataTable.Cell>
                <DataTable.Cell className="font-mono text-center">
                  {ext}
                </DataTable.Cell>
                <DataTable.Cell className="text-center">
                  <StatusBullet
                    active={dnd}
                    tone="orange"
                    activeLabel={
                      dndReason
                        ? `Em DND — ${dndReasonLabel(dndReason, {
                            fallbackToRaw: true,
                          })}`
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
                    eventStatus={derived.event?.status}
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
        })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
