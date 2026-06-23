/**
 * ProcessingLogsModal — detalhe verboso da saúde do processamento.
 * Gráfico 30d empilhado + tabela paginada do call_processed_log +
 * ação "Reprocessar" por linha (com aviso de purga). Admin-only (já gated
 * pela seção que o abre).
 *
 * @module modules/settings/processing-logs-modal
 */

"use client";

import { useState } from "react";
import {
  Dialog,
  DataTable,
  Pagination,
  RowActionsMenu,
  ConfirmWithAwareness,
  Badge,
  Tabs,
} from "@/components";
import { RotateCw } from "lucide-react";
import { toast } from "@/lib/toast";
import { formatDateOnlyPtBR } from "@/lib/formatters";
import { ProcessingChart } from "./processing-chart";
import {
  useProcessingSummary,
  useProcessingLogs,
  useProcessingActions,
} from "@/hooks/use-processing-health";
import type { ProcessingLogRow } from "@/types/processing";

// As 7 chamadas viram UMA coluna "Chamadas" (total) — a quebra por tipo já vive no gráfico.
const CALL_KEYS: (keyof ProcessingLogRow)[] = [
  "incoming",
  "outgoing",
  "answered_in_queue",
  "abandoned_in_queue",
  "abandoned_in_ivr",
  "internal_incoming",
  "internal_outgoing",
];
const callsTotal = (row: ProcessingLogRow): number =>
  CALL_KEYS.reduce((sum, k) => sum + ((row[k] as number) ?? 0), 0);

// Colunas Analítico/Sintético refletem a fonte selecionada no toggle (PBX | Call Center).
type ReportSource = "pbx" | "cc";
const analyticOf = (row: ProcessingLogRow, src: ReportSource): number =>
  src === "pbx" ? row.analytical_pbx : row.analytical_cc;
const syntheticOf = (row: ProcessingLogRow, src: ReportSource): number =>
  src === "pbx" ? row.synthetic_pbx : row.synthetic_cc;

// Data + Chamadas + Analítico + Sintético + SLA + Status + ação
const TOTAL_COLS = 7;

function Num({ v }: { v: number }) {
  return <span className={v === 0 ? "opacity-35" : ""}>{v}</span>;
}

export function ProcessingLogsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { points } = useProcessingSummary(30);
  const { data, isLoading, pagination, goToPage } = useProcessingLogs();
  const { reprocess } = useProcessingActions();

  const [confirmDate, setConfirmDate] = useState<string | null>(null);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [source, setSource] = useState<ReportSource>("pbx");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Recreate é só para datas FECHADAS — o dia corrente é mantido automaticamente pelo
  // tick (near-real-time). O backend recusa com 422; aqui evitamos o clique no dia de hoje.
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });

  const handleReprocess = async () => {
    if (!confirmDate) return;
    setIsReprocessing(true);
    try {
      const res = await reprocess(confirmDate);
      if (res && "error" in res && res.error) {
        toast(String(res.error), "error");
      } else {
        toast(
          `Reprocessamento iniciado para ${formatDateOnlyPtBR(confirmDate)}.`,
          "success",
        );
        setConfirmDate(null);
      }
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setIsReprocessing(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title="Logs do processamento"
        maxWidth="5xl"
      >
        <div className="mb-6">
          <ProcessingChart points={points} selectedDate={selectedDate} />
        </div>

        <DataTable.Root density="compact" variant="bare">
          <DataTable.Header>
            <DataTable.HeaderRow>
              <DataTable.HeaderCell rowSpan={2}>Data</DataTable.HeaderCell>
              <DataTable.HeaderCell rowSpan={2}>Chamadas</DataTable.HeaderCell>
              <DataTable.HeaderCell
                colSpan={2}
                align="center"
                className="normal-case"
              >
                <Tabs
                  value={source}
                  onValueChange={(v) => setSource(v as ReportSource)}
                  variant="pill"
                >
                  <Tabs.List>
                    <Tabs.Trigger value="pbx">PBX</Tabs.Trigger>
                    <Tabs.Trigger value="cc">Call Center</Tabs.Trigger>
                  </Tabs.List>
                </Tabs>
              </DataTable.HeaderCell>
              <DataTable.HeaderCell rowSpan={2}>SLA</DataTable.HeaderCell>
              <DataTable.HeaderCell rowSpan={2}>Status</DataTable.HeaderCell>
              <DataTable.HeaderCell rowSpan={2}> </DataTable.HeaderCell>
            </DataTable.HeaderRow>
            <DataTable.HeaderRow>
              <DataTable.HeaderCell>Analítico</DataTable.HeaderCell>
              <DataTable.HeaderCell>Sintético</DataTable.HeaderCell>
            </DataTable.HeaderRow>
          </DataTable.Header>
          <DataTable.Body>
            {isLoading && <DataTable.SkeletonRow colSpan={TOTAL_COLS} />}
            {!isLoading &&
              data.map((row) => (
                <DataTable.Row
                  key={row.date}
                  selected={selectedDate === row.date}
                  onClick={() =>
                    setSelectedDate((prev) =>
                      prev === row.date ? null : row.date,
                    )
                  }
                  className={`cursor-pointer${
                    row.status === "live" ? " bg-emerald-500/[0.04]" : ""
                  }`}
                >
                  <DataTable.Cell>
                    {formatDateOnlyPtBR(row.date)}
                  </DataTable.Cell>
                  {row.status === "no_records" ? (
                    <DataTable.Cell
                      colSpan={4}
                      className="text-muted-foreground italic"
                    >
                      sem registros para processar
                    </DataTable.Cell>
                  ) : (
                    <>
                      <DataTable.Cell>
                        <Num v={callsTotal(row)} />
                      </DataTable.Cell>
                      <DataTable.Cell>
                        <Num v={analyticOf(row, source)} />
                      </DataTable.Cell>
                      <DataTable.Cell>
                        <Num v={syntheticOf(row, source)} />
                      </DataTable.Cell>
                      <DataTable.Cell>
                        <Num v={row.sla} />
                      </DataTable.Cell>
                    </>
                  )}
                  <DataTable.Cell>
                    {row.status === "no_records" ? (
                      <Badge variant="secondary">sem registros</Badge>
                    ) : row.status === "live" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <span className="relative flex h-1.5 w-1.5">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        </span>
                        Hoje · ao vivo
                      </span>
                    ) : (
                      <Badge variant="primary">OK</Badge>
                    )}
                  </DataTable.Cell>
                  <DataTable.Cell onClick={(e) => e.stopPropagation()}>
                    <RowActionsMenu
                      actions={[
                        {
                          icon: RotateCw,
                          label: "Reprocessar",
                          onClick:
                            row.date >= today
                              ? () =>
                                  toast(
                                    "Hoje é mantido automaticamente pelo tick (near-real-time). Reprocesse apenas dias anteriores.",
                                    "warning",
                                  )
                              : () => setConfirmDate(row.date),
                        },
                      ]}
                    />
                  </DataTable.Cell>
                </DataTable.Row>
              ))}
          </DataTable.Body>
        </DataTable.Root>

        {pagination && (
          <Pagination pagination={pagination} onPageChange={goToPage} />
        )}
      </Dialog>

      <ConfirmWithAwareness
        open={!!confirmDate}
        onClose={() => setConfirmDate(null)}
        onConfirm={handleReprocess}
        title="Reprocessar dia"
        message={
          <>
            Reprocessar <strong>{formatDateOnlyPtBR(confirmDate ?? "")}</strong>{" "}
            apaga e regenera os dados
            deste dia. Se os dados do dia já foi purgado no servidor, o dia será{" "}
            <strong>zerado</strong>.
          </>
        }
        variant="danger"
        confirmText="Reprocessar"
        isLoading={isReprocessing}
      />
    </>
  );
}
