/**
 * SlaTable
 *
 * Tabela do relatório de SLA das filas de atendimento.
 *
 * @module modules/queues/sla/sla-table
 */

"use client";

import Link from "next/link";
import { Target } from "lucide-react";
import { DataTable } from "@/components";
import { EmptyState, DialerQueueBadge } from "@/modules/common";
import type { SlaReport } from "@/types/queues";

/** Datas no row vêm formatadas DD/MM/YYYY do backend — converte para YYYY-MM-DD no link. */
function toIsoDate(raw: string): string {
  const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return raw;
}

interface SlaTableProps {
  data: SlaReport[];
  isLoading?: boolean;
}

function pct(value: number | null | undefined): string {
  if (value == null || isNaN(value as number)) return "-";
  return `${value}%`;
}

function num(value: number): string {
  return value != null ? String(value) : "-";
}

const SLA_COL_COUNT = 18;
const GROUP_BORDER = "border-l border-border";

export function SlaTable({ data, isLoading = false }: SlaTableProps) {
  if (!isLoading && data.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="Sem dados no período"
        description="Selecione um período e filas para gerar o relatório de SLA."
      />
    );
  }

  return (
    <DataTable.Root density="compact">
      <DataTable.Header>
        {/* TOP ROW — grouped headers */}
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            align="center"
            rowSpan={2}
            className="border-r border-border align-middle"
          >
            Fila
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="center" colSpan={2}>
            Data
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="center" colSpan={1}>
            Ligações
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="center"
            colSpan={5}
            className={GROUP_BORDER}
          >
            Atendidas
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="center"
            colSpan={5}
            className={GROUP_BORDER}
          >
            Abandonadas
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="center"
            colSpan={3}
            className={GROUP_BORDER}
          >
            % Abandono
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="center"
            colSpan={1}
            className={GROUP_BORDER}
          >
            SLA
          </DataTable.HeaderCell>
        </DataTable.HeaderRow>
        {/* BOTTOM ROW — individual headers */}
        <DataTable.HeaderRow>
          {/* Data */}
          <DataTable.HeaderCell>Início</DataTable.HeaderCell>
          <DataTable.HeaderCell>Fim</DataTable.HeaderCell>
          {/* Ligações */}
          <DataTable.HeaderCell align="right">Total</DataTable.HeaderCell>
          {/* Atendidas */}
          <DataTable.HeaderCell align="right" className={GROUP_BORDER}>
            Total
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">10s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">20s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">30s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">&gt; 30s</DataTable.HeaderCell>
          {/* Abandonadas */}
          <DataTable.HeaderCell align="right" className={GROUP_BORDER}>
            Total
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">10s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">20s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">30s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">&gt; 30s</DataTable.HeaderCell>
          {/* % Abandono */}
          <DataTable.HeaderCell align="right" className={GROUP_BORDER}>
            % &lt;= 20s
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">% &lt;= 30s</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">% Total</DataTable.HeaderCell>
          {/* SLA */}
          <DataTable.HeaderCell align="right" className={GROUP_BORDER}>
            SLA
          </DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.SkeletonRow
                key={`sla-skel-${i}`}
                colSpan={SLA_COL_COUNT}
              />
            ))
          : data.map((row, i) => {
              const answeredAbove30 =
                Number(row.answered_upto_40 ?? 0) +
                Number(row.answered_upto_50 ?? 0) +
                Number(row.answered_upto_60 ?? 0) +
                Number(row.answered_above_60 ?? 0);
              const abandonedAbove30 =
                Number(row.abandoned_upto_40 ?? 0) +
                Number(row.abandoned_upto_50 ?? 0) +
                Number(row.abandoned_upto_60 ?? 0) +
                Number(row.abandoned_above_60 ?? 0);

              return (
                <DataTable.Row key={`${row.queue_id}-${i}`}>
                  <DataTable.Cell className="border-r">
                    <span className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/queues/sla/evolution?queue_id=${row.queue_id}&start_date=${toIsoDate(row.start_date)}&end_date=${toIsoDate(row.end_date)}`}
                        className="text-primary hover:underline"
                        title={String(row.queue_id)}
                      >
                        {row.queue_name}
                      </Link>
                      {String(row.queue_id).startsWith("9000") && (
                        <DialerQueueBadge />
                      )}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>{row.start_date}</DataTable.Cell>
                  <DataTable.Cell>{row.end_date}</DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.total_calls_in_queue)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right" className={GROUP_BORDER}>
                    {num(row.total_answered_in_queue)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.answered_upto_10)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.answered_upto_20)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.answered_upto_30)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(answeredAbove30)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right" className={GROUP_BORDER}>
                    {num(row.total_abandoned_in_queue)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.abandoned_upto_10)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.abandoned_upto_20)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(row.abandoned_upto_30)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {num(abandonedAbove30)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right" className={GROUP_BORDER}>
                    {pct(row.per_abandon_upto_20)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {pct(row.per_abandon_upto_30)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {pct(row.per_abandon)}
                  </DataTable.Cell>
                  <DataTable.Cell align="right" className={GROUP_BORDER}>
                    {pct(row.sla)}
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
