/**
 * CcUnlocksTable
 *
 * Relatório de desbloqueios. Colunas: Ramal, Nome, Evento, Início, Tempo total,
 * Tempo excedido, Desbloqueado em, Ações. O detalhe completo (limites, momento
 * do bloqueio, projeto, supervisor, motivo) abre num modal pelo botão de olho.
 *
 * @module modules/call-center/reports/cc-unlocks-table
 */

"use client";

import { useState } from "react";
import { Unlock, Eye } from "lucide-react";
import { DataTable } from "@/components/DataTable";
import { Button, Dialog } from "@/components";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { sec2time, formatDateTimeOnlyPtBR } from "@/lib/formatters";
import type { UnlockReportRow } from "@/types/reports";

interface Props {
  data: UnlockReportRow[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
}

/** Rótulo de "tempo total" muda de sentido entre pausa e login. */
function totalLabel(isLogin: boolean): string {
  return isLogin ? "Atraso no login" : "Tempo total";
}

export function CcUnlocksTable({
  data,
  isLoading = false,
  currentSort,
  onSort,
}: Props) {
  const [detailRow, setDetailRow] = useState<UnlockReportRow | null>(null);

  if (!isLoading && data.length === 0) {
    return (
      <EmptyState
        icon={Unlock}
        title="Sem desbloqueios"
        description="Não houve desbloqueios no período selecionado."
      />
    );
  }

  return (
    <>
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
          <DataTable.HeaderCell>Evento</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="pause_start"
            currentSort={currentSort}
            onSort={onSort}
          >
            Início
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Tempo total</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Tempo excedido</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="date"
            currentSort={currentSort}
            onSort={onSort}
          >
            Desbloqueado em
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: 8 }).map((__, j) => (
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
                  <span className="text-sm">{row.pause_name}</span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono">{formatDateTimeOnlyPtBR(row.pause_start)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm font-mono">{sec2time(row.total_seconds)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span
                    className={`text-sm font-mono ${
                      row.exceeded_seconds > 0 ? "text-orange-600 dark:text-orange-400 font-medium" : "text-muted-foreground"
                    }`}
                  >
                    {sec2time(row.exceeded_seconds)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm font-mono">{formatDateTimeOnlyPtBR(row.date)}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDetailRow(row)}
                    aria-label="Ver detalhes"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </DataTable.Cell>
              </DataTable.Row>
            ))}
      </DataTable.Body>
    </DataTable.Root>

      <Dialog
        open={!!detailRow}
        onOpenChange={(open) => {
          if (!open) setDetailRow(null);
        }}
        title="Detalhes do desbloqueio"
        maxWidth="lg"
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">{detailRow.pause_name}</span>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {detailRow.is_login ? "Login" : "Pausa improdutiva"}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <DetailItem label="Ramal" value={`${detailRow.extension} · ${detailRow.agent_name}`} />
              <DetailItem label="Projeto" value={detailRow.agent_project || "—"} />
              <DetailItem label="Início" value={formatDateTimeOnlyPtBR(detailRow.pause_start)} mono />
              <DetailItem label="Momento do bloqueio" value={formatDateTimeOnlyPtBR(detailRow.locked_at)} mono />
              <DetailItem label="Limite" value={sec2time(detailRow.limit_seconds)} mono />
              <DetailItem label="Tolerância" value={sec2time(detailRow.tolerance_seconds)} mono />
              <DetailItem label="Tempo permitido" value={sec2time(detailRow.allowed_seconds)} mono />
              <DetailItem label={totalLabel(detailRow.is_login)} value={sec2time(detailRow.total_seconds)} mono />
              <DetailItem
                label="Tempo excedido"
                value={sec2time(detailRow.exceeded_seconds)}
                mono
                highlight={detailRow.exceeded_seconds > 0}
              />
              <DetailItem label="Desbloqueado em" value={formatDateTimeOnlyPtBR(detailRow.date)} mono />
              <DetailItem label="Supervisor" value={detailRow.supervisor_name || "—"} />
            </dl>

            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Motivo</p>
              <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                {detailRow.reason?.trim() || "Nenhum motivo informado."}
              </p>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

function DetailItem({
  label,
  value,
  mono = false,
  highlight = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={`text-sm ${mono ? "font-mono" : ""} ${
          highlight ? "text-orange-600 dark:text-orange-400 font-medium" : "text-foreground"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
