/**
 * PbxAnalyticTable
 *
 * Lista de chamadas individuais (PBX). Colunas espelham as do projeto-mãe
 * ez-call-front (Tipo, Dia, Hora, Ramal, Nome, Departamento, Número, Fila,
 * Tempo Espera, Tempo Falado, Tempo Total, Status).
 *
 * @module modules/pbx/reports/pbx-analytic-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { sec2time } from "@/lib/formatters";
import { audioDisabledReason } from "@/lib/call-labels";
import { FileBarChart } from "lucide-react";
import {
  EmptyState,
  StatusBadge,
  CallTypeBadge,
  AudioPlayButton,
  AudioDownloadButton,
} from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { PbxAnalyticRow } from "@/types/reports";

interface Props {
  data: PbxAnalyticRow[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
}

function formatDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T"));
  return d.toLocaleDateString("pt-BR");
}

function formatTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T"));
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function PbxAnalyticTable({
  data,
  isLoading = false,
  currentSort,
  onSort,
}: Props) {
  if (!isLoading && data.length === 0) {
    return (
      <EmptyState
        icon={FileBarChart}
        title="Nenhum dado no período"
        description="Ajuste o período ou filtros para visualizar o relatório analítico."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        {/* Faixa de grupos (super-header): rótulo só sobre as colunas agrupadas
            (colSpan); colunas avulsas ficam com célula vazia em cima — assim
            todos os rótulos de coluna ficam alinhados na faixa de baixo. */}
        <DataTable.HeaderRow>
          <DataTable.HeaderCell aria-hidden="true" />
          <DataTable.HeaderCell
            colSpan={2}
            align="center"
            className="border-b border-border"
          >
            Horário
          </DataTable.HeaderCell>
          <DataTable.HeaderCell colSpan={5} aria-hidden="true" />
          <DataTable.HeaderCell
            colSpan={3}
            align="center"
            className="border-b border-border"
          >
            Tempo Atendimento
          </DataTable.HeaderCell>
          <DataTable.HeaderCell colSpan={2} aria-hidden="true" />
        </DataTable.HeaderRow>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="calldate"
            currentSort={currentSort}
            onSort={onSort}
          >
            Dia
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Hora</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="extension"
            currentSort={currentSort}
            onSort={onSort}
          >
            Ramal
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          <DataTable.HeaderCell>Departamento</DataTable.HeaderCell>
          <DataTable.HeaderCell>Número</DataTable.HeaderCell>
          <DataTable.HeaderCell>Fila</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">
            Tempo Espera
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">
            Tempo Falado
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Tempo Total</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Áudio</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: 13 }).map((__, j) => (
                  <DataTable.Cell key={j}>
                    <SkeletonBar className="h-4 w-16" />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : data.map((row, i) => {
              const fileId =
                row.uniqueid && row.linkedid
                  ? `${row.uniqueid}|${row.linkedid}`
                  : "";
              const playerTitle = `[${row.extension}] - ${row.dst} | ${formatDate(row.calldate)} ${formatTime(row.calldate)}`;
              const audioDisabled = audioDisabledReason(row.disposition);
              return (
              <DataTable.Row key={`${row.uniqueid}-${row.linkedid}-${i}`}>
                <DataTable.Cell>
                  <CallTypeBadge value={row.type} />
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{formatDate(row.calldate)}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono">
                    {formatTime(row.calldate)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono font-medium">
                    {row.extension}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.name}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm text-muted-foreground">
                    {row.department_name ?? "—"}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono">{row.dst}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.queue_name ?? "—"}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">
                    {sec2time(Math.max(0, row.duration - row.billsec))}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">
                    {sec2time(row.billsec)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">
                    {sec2time(row.duration)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <StatusBadge value={row.disposition} />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  {fileId ? (
                    <div className="flex items-center gap-2 justify-end">
                      <AudioPlayButton
                        fileId={fileId}
                        title={playerTitle}
                        disabled={!!audioDisabled}
                        disabledTooltip={audioDisabled ?? undefined}
                      />
                      <AudioDownloadButton
                        fileId={fileId}
                        disabled={!!audioDisabled}
                        disabledTooltip={audioDisabled ?? undefined}
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </DataTable.Cell>
              </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
