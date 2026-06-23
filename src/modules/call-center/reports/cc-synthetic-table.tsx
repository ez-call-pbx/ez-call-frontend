/**
 * CcSyntheticTable
 *
 * Sintético do Call Center: agrupamento por ramal+período. Colunas
 * espelham ez-call-front (Tipo, Início, Fim, Ramal, Agente, qtdes,
 * tempos atendimento, tempos pausa, índice de ocupação, TMO).
 *
 * @module modules/call-center/reports/cc-synthetic-table
 */

"use client";

import { FileBarChart } from "lucide-react";
import { DataTable } from "@/components/DataTable";
import { EmptyState, CallTypeBadge } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { sec2time } from "@/lib/formatters";
import type { CcSyntheticRow } from "@/types/reports";

interface Props {
  data: CcSyntheticRow[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
}

export function CcSyntheticTable({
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
        description="Ajuste o período ou filtros para visualizar o relatório sintético do call center."
      />
    );
  }

  const cols = 19;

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
          <DataTable.HeaderCell colSpan={3} aria-hidden="true" />
          <DataTable.HeaderCell
            colSpan={3}
            align="center"
            className="border-b border-border"
          >
            Tempo Pausas
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            colSpan={2}
            align="center"
            className="border-b border-border"
          >
            % Índice de Ocupação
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
          <DataTable.HeaderCell>Agente</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Atendidas</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Não Atendidas</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Total</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Espera</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Falado</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Total tempo</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">TMA</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Logado</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Livre</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Pausa Prod.</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Pausa Improd.</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Pausa Total</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">% Logado</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">% Produtivo</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">TMO</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: cols + 1 }).map((__, j) => (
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
                  <span className="text-sm">{row.agent_name}</span>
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
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.login_time)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.free_time)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono text-green-700 dark:text-green-400">
                    {sec2time(row.pause_time_productive)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono text-orange-700 dark:text-orange-400">
                    {sec2time(row.pause_time_unproductive)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.pause_time)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm">{row.logged_occupation_logged}%</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm">{row.logged_occupation_productive}%</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.tmo)}</span>
                </DataTable.Cell>
              </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
