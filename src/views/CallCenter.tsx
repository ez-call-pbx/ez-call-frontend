/**
 * Call Center Dashboard Page
 *
 * Visão consolidada do módulo Call Center no dia atual.
 *
 * Layout (Honest UI — espelho do PBX, trocando departamentos→projetos e
 * ramais→agentes):
 *  1. Header com saudação + janela ("Hoje · atualizado HH:MM")
 *  2. KpiRow cols=4: Total / Recebidas / Realizadas / Taxa Atendimento
 *  3. TemporalCallChart full-width (dia atual, agrupado por hora)
 *  4. TopNGrid "Projetos" com sub-métrica "X agentes"
 *  5. Card com tabela "Atendidas vs Não atendidas"
 *
 * Dados via `useCallCenterOverview()` (endpoint `/dashboards/callcenter/`).
 * Respeita flag `?mock=1`.
 *
 * @module views/CallCenter
 */

"use client";

import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  CheckCircle2,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useCallCenterOverview } from "@/hooks/use-call-center";
import { PageHeader } from "@/components/PageHeader";
import {
  Card,
  DashboardLayout,
  DataTable,
  KpiRow,
  KpiCard,
  TemporalCallChart,
  TopNGrid,
  Loading,
} from "@/components";
import { withComparison } from "@/lib/dashboard-shape";

function countActive(counts: Record<string, number>): number {
  return Object.values(counts).filter((c) => c > 0).length;
}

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

export default function CallCenter() {
  const { user } = useAdminAuth();
  const { data, isLoading } = useCallCenterOverview();

  const firstName = (user?.name ?? "Usuário").split(" ")[0];

  /**
   * Breakdown "atendidas vs não atendidas" — dados granulares vindos
   * direto do `data.dashboard.breakdown` (sem aproximação proporcional).
   */
  const breakdown = data?.dashboard.breakdown;
  const taxa = data?.dashboard.kpis.answeredRate.value ?? 0;

  return (
    <>
      <PageHeader title="Call Center" />

      <DashboardLayout>
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-foreground tracking-tight">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Call Center · Hoje · atualizado {formatNow()}
          </p>
        </header>

        {isLoading || !data ? (
          <Loading />
        ) : (
          <>
            <KpiRow cols={4}>
              <KpiCard
                label="Total de chamadas"
                kpi={data.dashboard.kpis.totalCalls}
                icon={PhoneCall}
                tone="indigo"
              />
              <KpiCard
                label="Recebidas"
                kpi={withComparison(
                  data.dashboard.items.reduce((s, i) => s + i.received, 0),
                )}
                icon={PhoneIncoming}
                tone="sky"
              />
              <KpiCard
                label="Realizadas"
                kpi={withComparison(
                  data.dashboard.items.reduce((s, i) => s + i.made, 0),
                )}
                icon={PhoneOutgoing}
                tone="emerald"
              />
              <KpiCard
                label="Taxa de atendimento"
                kpi={data.dashboard.kpis.answeredRate}
                suffix="%"
                icon={CheckCircle2}
                tone="violet"
              />
            </KpiRow>

            <TemporalCallChart
              data={data.dashboard.timeseries}
              height={320}
              title="Volume de chamadas"
              subtitle="Hoje · por hora"
              groupByHour
            />

            <TopNGrid
              title="Projetos"
              subtitle={`${countActive(data.agentCounts)} com atividade`}
              items={data.dashboard.items}
              topCount={4}
              subMetric={{
                label: "agentes",
                valueById: data.agentCounts,
              }}
              linkFor={(item) => `/call-center/projects/${item.id}/summary`}
            />

            {breakdown ? (
              <Card className="p-5">
                <header className="mb-4">
                  <h2 className="text-base font-semibold text-foreground tracking-tight">
                    Chamadas atendidas vs não atendidas
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Distribuição da janela atual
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
                        Atendidas
                      </DataTable.HeaderCell>
                      <DataTable.HeaderCell
                        align="right"
                        className="px-0 py-2 text-[11px] font-medium"
                      >
                        Não atendidas
                      </DataTable.HeaderCell>
                      <DataTable.HeaderCell
                        align="right"
                        className="px-0 py-2 text-[11px] font-medium"
                      >
                        Total
                      </DataTable.HeaderCell>
                    </DataTable.HeaderRow>
                  </DataTable.Header>
                  <DataTable.Body>
                    <DataTable.Row className="hover:bg-transparent cursor-default">
                      <DataTable.Cell className="px-0 py-2.5 text-foreground">
                        Recebidas
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums text-foreground"
                      >
                        {formatNumber(breakdown.received.atendidas)}
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums text-foreground"
                      >
                        {formatNumber(breakdown.received.naoAtendidas)}
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-medium text-foreground"
                      >
                        {formatNumber(breakdown.received.total)}
                      </DataTable.Cell>
                    </DataTable.Row>
                    <DataTable.Row className="hover:bg-transparent cursor-default">
                      <DataTable.Cell className="px-0 py-2.5 text-foreground">
                        Realizadas
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums text-foreground"
                      >
                        {formatNumber(breakdown.made.atendidas)}
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums text-foreground"
                      >
                        {formatNumber(breakdown.made.naoAtendidas)}
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-medium text-foreground"
                      >
                        {formatNumber(breakdown.made.total)}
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
                        {formatNumber(breakdown.totalAtendidas)}
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-semibold text-foreground"
                      >
                        {formatNumber(breakdown.totalNaoAtendidas)}
                      </DataTable.Cell>
                      <DataTable.Cell
                        align="right"
                        className="px-0 py-2.5 tabular-nums font-semibold text-foreground"
                      >
                        {formatNumber(breakdown.total)}
                      </DataTable.Cell>
                    </DataTable.Row>
                  </DataTable.Body>
                </DataTable.Root>
                <div className="mt-4 flex items-baseline gap-2 justify-end">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                    Taxa de atendimento
                  </span>
                  <span className="text-2xl font-bold text-foreground tabular-nums tracking-tight">
                    {taxa.toFixed(1).replace(".", ",")}
                  </span>
                  <span className="text-base text-muted-foreground font-medium">
                    %
                  </span>
                </div>
              </Card>
            ) : null}
          </>
        )}
      </DashboardLayout>
    </>
  );
}
