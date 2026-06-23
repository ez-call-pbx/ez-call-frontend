/**
 * PbxSyntheticTable
 *
 * Sintético = agrupamento por ramal + período. Colunas espelham
 * ez-call-front: Tipo, Início, Fim, Ramal, Nome, Atendidas, Não Atendidas,
 * Total, Espera, Falado, Total, TMA.
 *
 * @module modules/pbx/reports/pbx-synthetic-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { sec2time } from "@/lib/formatters";
import { FileBarChart } from "lucide-react";
import { EmptyState, CallTypeBadge } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { PbxSyntheticRow } from "@/types/reports";

interface Props {
  data: PbxSyntheticRow[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
}

export function PbxSyntheticTable({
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
        description="Ajuste o período ou filtros para visualizar o relatório sintético."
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
            Datas
          </DataTable.HeaderCell>
          <DataTable.HeaderCell colSpan={2} aria-hidden="true" />
          <DataTable.HeaderCell
            colSpan={3}
            align="center"
            className="border-b border-border"
          >
            Quantidade Ligações
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            colSpan={3}
            align="center"
            className="border-b border-border"
          >
            Tempo Atendimento
          </DataTable.HeaderCell>
          <DataTable.HeaderCell aria-hidden="true" />
        </DataTable.HeaderRow>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
          <DataTable.HeaderCell>Início</DataTable.HeaderCell>
          <DataTable.HeaderCell>Fim</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="extension"
            currentSort={currentSort}
            onSort={onSort}
          >
            Ramal
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Atendidas</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Não Atendidas</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Total</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Espera</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Falado</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Total tempo</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">TMA</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: 12 }).map((__, j) => (
                  <DataTable.Cell key={j}>
                    <SkeletonBar className="h-4 w-12" />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : data.map((row, i) => {
              const isTotal = row.type === "TOTAL";
              const rowClass = isTotal
                ? "bg-muted/40 font-semibold border-t-2 border-border"
                : "";
              return (
              <DataTable.Row
                key={`${row.extension}-${row.type}-${row.start_date}-${i}`}
                className={rowClass}
              >
                <DataTable.Cell>
                  <CallTypeBadge value={row.type} />
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.start_date}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.end_date}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono font-medium">{row.extension}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm">{row.name}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm">{row.call_answered}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm text-red-600 dark:text-red-400">
                    {row.call_total - row.call_answered}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-medium">{row.call_total}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.ringing)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.billsec)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.duration)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.tma)}</span>
                </DataTable.Cell>
              </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
