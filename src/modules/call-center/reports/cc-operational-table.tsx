/**
 * CcOperationalTable
 *
 * Relatório Operacional do Call Center: jornada por agente (tempo logado / pausas /
 * índices de ocupação / TMA / TMO). Centrado em eventos, não em chamadas. Inclui o
 * agente logado-ocioso (sem chamada). Dois grãos via prop `grain`:
 *  - consolidated: 1 linha por agente (sem coluna Data).
 *  - daily: linhas por agente/dia + linha-subtotal por agente (coluna Data presente).
 *
 * @module modules/call-center/reports/cc-operational-table
 */

"use client";

import { CalendarClock } from "lucide-react";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { sec2time } from "@/lib/formatters";
import type { CcOperationalRow } from "@/types/reports";

interface Props {
  data: CcOperationalRow[];
  grain: "consolidated" | "daily";
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
}

// "2026-06-09" → "09/06/2026" sem passar por new Date (evita shift de timezone).
function formatDay(value: string | null): string {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return d && m && y ? `${d}/${m}/${y}` : value;
}

const dash = (v: number | null) => (v == null ? "—" : sec2time(v));
const pct = (v: number | null) => (v == null ? "—" : `${v}%`);

export function CcOperationalTable({
  data,
  grain,
  isLoading = false,
  currentSort,
  onSort,
}: Props) {
  if (!isLoading && data.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Nenhuma jornada no período"
        description="Ajuste o período ou filtros para visualizar o relatório operacional do call center."
      />
    );
  }

  const showDate = grain === "daily";
  // colunas de dado (sem o super-header): [Data?] Ramal Agente + 9 de jornada
  const cols = (showDate ? 3 : 2) + 9;

  return (
    <DataTable.Root>
      <DataTable.Header>
        {/* Faixa de grupos (super-header): rótulo só sobre as colunas agrupadas
            (colSpan); colunas avulsas ficam com célula vazia em cima. */}
        <DataTable.HeaderRow>
          {showDate && <DataTable.HeaderCell aria-hidden="true" />}
          <DataTable.HeaderCell colSpan={2} aria-hidden="true" />
          <DataTable.HeaderCell colSpan={2} align="center" className="border-b border-border">
            Tempo Logado
          </DataTable.HeaderCell>
          <DataTable.HeaderCell colSpan={3} align="center" className="border-b border-border">
            Tempo Pausas
          </DataTable.HeaderCell>
          <DataTable.HeaderCell colSpan={2} align="center" className="border-b border-border">
            % Índice de Ocupação
          </DataTable.HeaderCell>
          <DataTable.HeaderCell colSpan={2} align="center" className="border-b border-border">
            Médias
          </DataTable.HeaderCell>
        </DataTable.HeaderRow>
        <DataTable.HeaderRow>
          {showDate && <DataTable.HeaderCell>Data</DataTable.HeaderCell>}
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="extension"
            currentSort={currentSort}
            onSort={onSort}
          >
            Ramal
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Agente</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Logado</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Livre</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Pausa Prod.</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Pausa Improd.</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Pausa Total</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">% Logado</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">% Produtivo</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">TMA</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">TMO</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: cols }).map((__, j) => (
                  <DataTable.Cell key={j}>
                    <SkeletonBar className="h-4 w-12" />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : data.map((row, i) => {
              // No daily, a linha TOTAL é o subtotal do agente → faixa destacada.
              // No consolidado toda linha é por-agente (sem destaque).
              const isSubtotal = showDate && row.row_type === "TOTAL";
              const rowClass = isSubtotal
                ? "bg-muted/40 font-semibold border-t-2 border-border"
                : "";
              return (
                <DataTable.Row
                  key={`${row.extension}-${row.event_date ?? "total"}-${row.row_type}-${i}`}
                  className={rowClass}
                >
                  {showDate && (
                    <DataTable.Cell>
                      <span className="text-sm">
                        {isSubtotal ? "Total" : formatDay(row.event_date)}
                      </span>
                    </DataTable.Cell>
                  )}
                  <DataTable.Cell>
                    <span className="text-sm font-mono font-medium">{row.extension}</span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-sm">{row.agent_name}</span>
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
                    <span className="text-sm">{pct(row.logged_occupation_logged)}</span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm">{pct(row.logged_occupation_productive)}</span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm font-mono">{dash(row.tma)}</span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm font-mono">{dash(row.tmo)}</span>
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
