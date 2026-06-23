/**
 * CallRecordTable
 *
 * Tabela de registros de chamadas (CDR) — espelha o módulo Registros do
 * projeto-mãe `ez-call-front`.
 *
 * Colunas em chamadas RECEBIDAS (variant="incoming"):
 *   Protocolo · Data · Hora · Ramal · Número · Fila · Tempo Espera ·
 *   Tempo Falado · Tempo Total · Status · Áudio
 *
 * Em chamadas REALIZADAS e INTERNAS, a coluna Fila é omitida — chamadas vão
 * direto ramal→destino, sem URA/fila.
 *
 * O **Protocolo** é curto e legível por data: `YYMMDD(calldate) + sequencial`
 * (parte após o último ponto do `linkedid`). Derivado em `formatProtocol`
 * (`@/lib/formatters`) — exibição e busca do backend batem dígito a dígito.
 *
 * @module modules/call-records/call-record-table
 */

"use client";

import { PhoneCall } from "lucide-react";
import { DataTable } from "@/components/DataTable";
import {
  EmptyState,
  StatusBadge,
  AudioPlayButton,
  AudioDownloadButton,
  DialerQueueBadge,
} from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { sec2time, formatProtocol } from "@/lib/formatters";
import { audioDisabledReason } from "@/lib/call-labels";
import type { CallRecord } from "@/types/call-records";

interface CallRecordTableProps {
  records: CallRecord[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  /** Define quais colunas são exibidas. `incoming` mostra Fila; demais ocultam. */
  variant?: "incoming" | "outgoing" | "internal";
}

function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T"));
  return d.toLocaleDateString("pt-BR");
}

function formatTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T"));
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function CallRecordTable({
  records,
  isLoading = false,
  currentSort,
  onSort,
  variant = "incoming",
}: CallRecordTableProps) {
  if (!isLoading && records.length === 0) {
    return (
      <EmptyState
        icon={PhoneCall}
        title="Nenhuma chamada no período"
        description="Ajuste os filtros para visualizar registros de outros períodos."
      />
    );
  }

  const showQueue = variant === "incoming";
  const cols = showQueue ? 11 : 10;

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Protocolo</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="calldate"
            currentSort={currentSort}
            onSort={onSort}
          >
            Data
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
          <DataTable.HeaderCell>Número</DataTable.HeaderCell>
          {showQueue && <DataTable.HeaderCell>Fila</DataTable.HeaderCell>}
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
          ? Array.from({ length: 6 }).map((_, i) => (
              <DataTable.Row key={`skel-record-${i}`}>
                {Array.from({ length: cols }).map((__, j) => (
                  <DataTable.Cell key={j}>
                    <SkeletonBar className="h-4 w-16" />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : records.map((record, i) => {
              const wait = Math.max(
                0,
                (record.duration ?? 0) - (record.billsec ?? 0),
              );
              // fileId composto por uniqueid + linkedid (padrão herdado de
              // `ez-call-front`/v1, pages/call-records/*). Os botões ficam
              // SEMPRE visíveis quando há os 2 ids — o endpoint
              // `/files/convert-record/:fileId` decide se há gravação disponível
              // (retorna erro tratado pelo AudioPlayButton se não houver).
              const fileId =
                record.uniqueid && record.linkedid
                  ? `${record.uniqueid}|${record.linkedid}`
                  : "";
              // Abandonada na URA não tem gravação (chamou, sem desfecho) —
              // os botões aparecem mas inertes. Ver call-labels.ts / docblock
              // de AbandonedInIvrCall.php no backend.
              const noRecording = record.type === "ABANDONEDINIVR";
              // Falha/Congestão → áudio indisponível (chamada não completou).
              const audioReason = audioDisabledReason(record.disposition);
              const audioDisabled = noRecording || !!audioReason;
              // URA mantém o tooltip padrão; senão usa "Áudio indisponível".
              const audioTooltip = noRecording ? undefined : audioReason ?? undefined;
              const playerTitle = `[${record.extension}] - ${record.dst} | ${formatDate(record.calldate)} ${formatTime(record.calldate)}`;
              return (
                <DataTable.Row key={`${record.uniqueid}-${i}`}>
                  <DataTable.Cell>
                    <span className="inline-block px-2 py-1 rounded-md bg-muted text-xs font-mono">
                      {formatProtocol(record.linkedid, record.calldate)}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-sm whitespace-nowrap">
                      {formatDate(record.calldate)}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-sm font-mono whitespace-nowrap">
                      {formatTime(record.calldate)}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-sm font-medium">
                      {record.extension}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-sm font-mono">{record.dst}</span>
                      {/* Sem coluna Fila (Realizadas/Internas): marca discador aqui. */}
                      {!showQueue && record.is_dialer && (
                        <DialerQueueBadge campaignName={record.campaign_name} />
                      )}
                    </span>
                  </DataTable.Cell>
                  {showQueue && (
                    <DataTable.Cell>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="text-sm">
                          {record.queue_name ?? record.queue_id ?? "—"}
                        </span>
                        {record.is_dialer && (
                          <DialerQueueBadge campaignName={record.campaign_name} />
                        )}
                      </span>
                    </DataTable.Cell>
                  )}
                  <DataTable.Cell align="right">
                    <span className="text-sm font-mono">{sec2time(wait)}</span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm font-mono">
                      {sec2time(record.billsec ?? 0)}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm font-mono">
                      {sec2time(record.duration ?? 0)}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <StatusBadge value={record.disposition} />
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    {fileId ? (
                      <div className="flex items-center gap-2 justify-end">
                        <AudioPlayButton
                          fileId={fileId}
                          title={playerTitle}
                          disabled={audioDisabled}
                          disabledTooltip={audioTooltip}
                        />
                        <AudioDownloadButton
                          fileId={fileId}
                          disabled={audioDisabled}
                          disabledTooltip={audioTooltip}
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
