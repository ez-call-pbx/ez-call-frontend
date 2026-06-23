/**
 * CcPausesTable
 *
 * Relatório de pausas. Colunas espelham ez-call-front: Ramal, Nome,
 * Início, Fim, Duração, Pausa, Status, Tipo, Projeto.
 *
 * @module modules/call-center/reports/cc-pauses-table
 */

"use client";

import { Pause as PauseIcon } from "lucide-react";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { sec2time, formatDateTimeOnlyPtBR } from "@/lib/formatters";
import type { PauseReportRow } from "@/types/reports";

interface Props {
  data: PauseReportRow[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
}

export function CcPausesTable({
  data,
  isLoading = false,
  currentSort,
  onSort,
}: Props) {
  if (!isLoading && data.length === 0) {
    return (
      <EmptyState
        icon={PauseIcon}
        title="Sem pausas no período"
        description="Ajuste o período ou filtros para visualizar o relatório de pausas."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="extension"
            currentSort={currentSort}
            onSort={onSort}
          >
            Ramal
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="start"
            currentSort={currentSort}
            onSort={onSort}
          >
            Início
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Fim</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Duração</DataTable.HeaderCell>
          <DataTable.HeaderCell>Pausa</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
          <DataTable.HeaderCell>Projeto</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: 9 }).map((__, j) => (
                  <DataTable.Cell key={j}>
                    <SkeletonBar className="h-4 w-16" />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : data.map((row) => (
              <DataTable.Row key={row.id}>
                <DataTable.Cell>
                  <span className="text-sm font-mono font-medium">{row.extension}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.agent_name}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono">{formatDateTimeOnlyPtBR(row.start)}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono">{formatDateTimeOnlyPtBR(row.end)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.duration)}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.pause_name}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.status}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      row.pause_type === "PRODUTIVO"
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                        : "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400"
                    }`}
                  >
                    {row.pause_type === "PRODUTIVO" ? "Produtivo" : "Improdutivo"}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.project_name}</span>
                </DataTable.Cell>
              </DataTable.Row>
            ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
