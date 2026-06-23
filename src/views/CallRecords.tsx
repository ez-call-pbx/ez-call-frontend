/**
 * Registros de Chamadas Dashboard Page
 *
 * Visão consolidada dos registros (CDR) no dia atual.
 *
 * Layout (Honest UI):
 *  1. Header com saudação + janela
 *  2. KpiRow cols=4: Recebidas / Realizadas / Atendidas / Não Atendidas
 *     (o abandono na URA — ABANDONEDINIVR — é uma chamada recebida e não
 *     atendida; soma naturalmente em Recebidas e em Não Atendidas, sem
 *     destaque próprio)
 *  3. TemporalCallChart full-width (dia atual, agrupado por hora)
 *  4. Linha 2-col: DonutSummary "% por tipo" + Card "Atendidas vs não"
 *
 * Dados via `useCallRecordsOverview()`. Respeita flag `?mock=1`.
 *
 * Diferença vs PBX/Call Center: KPIs aqui são totais granulares
 * (Recebidas/Realizadas/Atendidas/Não Atendidas) porque a tabela
 * espera o detalhe. O backend de `/dashboards/record/` retorna
 * `total_answered_calls`/`total_no_answered_calls` granulares —
 * preservados em `data.totals`.
 *
 * @module views/CallRecords
 */

"use client";

import { useMemo } from "react";
import {
  PhoneIncoming,
  PhoneOutgoing,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useCallRecordsOverview } from "@/hooks/use-call-records";
import { PageHeader } from "@/components/PageHeader";
import {
  Card,
  DashboardLayout,
  DataTable,
  KpiRow,
  KpiCard,
  TemporalCallChart,
  DonutSummary,
  Loading,
} from "@/components";
import { withComparison } from "@/lib/dashboard-shape";
import type { DonutSlice } from "@/types/dashboard";

function formatNow(): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat("pt-BR").format(n);
}

export default function CallRecords() {
  const { user } = useAdminAuth();
  const { data, isLoading } = useCallRecordsOverview();

  const firstName = (user?.name ?? "Usuário").split(" ")[0];

  /** Distribuição Recebidas vs Realizadas para o donut (2 fatias). */
  const donutSlices = useMemo<DonutSlice[]>(() => {
    if (!data) return [];
    const { received, made } = data.totals;
    const total = received + made;
    if (total === 0) return [];
    return [
      {
        label: "Realizadas",
        value: made,
        percent: (made / total) * 100,
      },
      {
        label: "Recebidas",
        value: received,
        percent: (received / total) * 100,
      },
    ];
  }, [data]);

  return (
    <>
      <PageHeader title="Registros de Chamadas" />

      <DashboardLayout>
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-foreground tracking-tight">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Registros · Hoje · atualizado {formatNow()}
          </p>
        </header>

        {isLoading || !data ? (
          <Loading />
        ) : (
          <>
            <KpiRow cols={4}>
              <KpiCard
                label="Recebidas"
                kpi={withComparison(data.totals.received)}
                icon={PhoneIncoming}
                tone="sky"
              />
              <KpiCard
                label="Realizadas"
                kpi={withComparison(data.totals.made)}
                icon={PhoneOutgoing}
                tone="emerald"
              />
              <KpiCard
                label="Atendidas"
                kpi={withComparison(data.totals.atendidas)}
                icon={CheckCircle2}
                tone="indigo"
              />
              <KpiCard
                label="Não atendidas"
                kpi={withComparison(data.totals.naoAtendidas)}
                icon={XCircle}
                tone="rose"
              />
            </KpiRow>

            <TemporalCallChart
              data={data.timeseries}
              height={320}
              title="Volume de chamadas"
              subtitle="Hoje · por hora"
              groupByHour
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="p-5">
                <header className="mb-3">
                  <h2 className="text-base font-semibold text-foreground tracking-tight">
                    Distribuição por tipo
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Recebidas vs Realizadas
                  </p>
                </header>
                <DonutSummary data={donutSlices} height={260} />
              </Card>

              <Card className="p-5">
                <header className="mb-4">
                  <h2 className="text-base font-semibold text-foreground tracking-tight">
                    Chamadas atendidas vs não atendidas
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Totais da janela atual
                  </p>
                </header>
                <DataTable.Root
                  variant="bare"
                  density="compact"
                  className="px-0"
                >
                  <DataTable.Header>
                    <DataTable.HeaderRow className="border-b border-border">
                      <DataTable.HeaderCell className="px-0 py-2 text-[11px] font-medium">
                        Tipo
                      </DataTable.HeaderCell>
                      <DataTable.HeaderCell
                        align="right"
                        className="px-0 py-2 text-[11px] font-medium"
                      >
                        Quantidade
                      </DataTable.HeaderCell>
                    </DataTable.HeaderRow>
                  </DataTable.Header>
                  <DataTable.Body>
                    <DataTable.Row className="hover:bg-transparent cursor-default">
                      <DataTable.Cell className="px-0 py-2.5 text-foreground">
                        Atendidas
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-medium text-foreground"
                      >
                        {formatNumber(data.totals.atendidas)}
                      </DataTable.Cell>
                    </DataTable.Row>
                    <DataTable.Row className="hover:bg-transparent cursor-default">
                      <DataTable.Cell className="px-0 py-2.5 text-foreground">
                        Não atendidas
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-medium text-foreground"
                      >
                        {formatNumber(data.totals.naoAtendidas)}
                      </DataTable.Cell>
                    </DataTable.Row>
                    <DataTable.Row className="hover:bg-transparent cursor-default border-t-2 border-border">
                      <DataTable.Cell className="px-0 py-2.5 font-semibold text-foreground">
                        Total
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-semibold text-foreground"
                      >
                        {formatNumber(data.totals.total)}
                      </DataTable.Cell>
                    </DataTable.Row>
                  </DataTable.Body>
                </DataTable.Root>
                <div className="mt-4 flex items-baseline gap-2 justify-end">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                    Taxa de atendimento
                  </span>
                  <span className="text-2xl font-bold text-foreground tabular-nums tracking-tight">
                    {data.totals.taxa.toFixed(1).replace(".", ",")}
                  </span>
                  <span className="text-base text-muted-foreground font-medium">
                    %
                  </span>
                </div>
              </Card>
            </div>
          </>
        )}
      </DashboardLayout>
    </>
  );
}
