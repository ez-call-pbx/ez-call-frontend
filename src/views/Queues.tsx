/**
 * Filas Dashboard Page
 *
 * Visão consolidada do módulo Filas no dia atual.
 *
 * Layout (Honest UI — métricas ricas porque o backend `/dashboards/queue/`
 * é o único que entrega TMA/TME/taxa de abandono de verdade):
 *  1. Header com saudação + janela
 *  2. KpiRow cols=4: Total / Atendidas / TME / Taxa de Abandono
 *  3. TemporalCallChart full-width (séries: Total / Atendidas / Abandonadas)
 *  4. TopNGrid "Filas com atividade" — sub-métrica TME por fila
 *  5. Card "Performance por fila" — tabela com TMA, TME, % abandono
 *
 * Dados via `useQueuesOverview()`. Respeita flag `?mock=1`.
 *
 * @module views/Queues
 */

"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { PhoneCall, CheckCircle2, Timer, TrendingDown } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useQueuesOverview, useQueueOptions } from "@/hooks/use-queues";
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
import { DialerQueueBadge } from "@/modules/common";
import { withComparison } from "@/lib/dashboard-shape";
import type { RankedItem } from "@/types/dashboard";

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

/** Formata segundos em `m:ss` (ex: 75 → "1:15"). */
function formatSeconds(s: number): string {
  const total = Math.max(0, Math.round(s));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
}

export default function Queues() {
  const router = useRouter();
  const { user } = useAdminAuth();
  const { data, isLoading } = useQueuesOverview();
  const { data: queueOptions } = useQueueOptions();

  const firstName = (user?.name ?? "Usuário").split(" ")[0];

  /**
   * Nome real da fila por id. O dashboard `/dashboards/queue/` só traz o
   * id da fila (sem nome), então resolvemos via `/queues/list/`. Fallback
   * para o `name` do overview (`Fila {id}`) quando a fila não estiver na lista.
   */
  const queueNameById = useMemo(() => {
    return Object.fromEntries(
      (queueOptions ?? []).map((o) => [o.value, o.label]),
    ) as Record<string, string>;
  }, [queueOptions]);

  /**
   * Lookup `{id: {is_dialer, campaign_name}}` para marcar filas de suporte do
   * discador (sintéticas `9000*`) com o badge "Discador".
   */
  const dialerById = useMemo(() => {
    return Object.fromEntries(
      (queueOptions ?? [])
        .filter((o) => o.is_dialer)
        .map((o) => [o.value, o.campaign_name ?? null]),
    ) as Record<string, string | null>;
  }, [queueOptions]);

  /**
   * Adapta `QueueRow[]` para `RankedItem[]` consumido pelo `TopNGrid`.
   * Mapeamento: `received`=atendidas, `made`=abandonadas. Apenas
   * visual — TopNGrid não distingue semântica. `answered`/`noAnswered`
   * (linha do card) = atendidas/abandonadas da fila.
   */
  const rankedQueues: RankedItem[] = useMemo(() => {
    if (!data) return [];
    return data.queues.map((q) => ({
      id: q.id,
      name: queueNameById[q.id] ?? q.name,
      total: q.total,
      received: q.answered,
      made: q.abandoned,
      answered: q.answered,
      noAnswered: q.abandoned,
      sparkline: q.sparkline,
    }));
  }, [data, queueNameById]);

  /** Lookup `{id: TME(seg)}` para a sub-métrica do card. */
  const tmeById = useMemo(() => {
    if (!data) return {};
    return Object.fromEntries(
      data.queues.map((q) => [q.id, Math.round(q.avgHoldSeconds)]),
    );
  }, [data]);

  return (
    <>
      <PageHeader title="Filas" />

      <DashboardLayout>
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-foreground tracking-tight">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Filas · Hoje · atualizado {formatNow()}
          </p>
        </header>

        {isLoading || !data ? (
          <Loading />
        ) : (
          <>
            <KpiRow cols={4}>
              <KpiCard
                label="Total de chamadas"
                kpi={withComparison(data.totals.total)}
                icon={PhoneCall}
                tone="indigo"
              />
              <KpiCard
                label="Atendidas"
                kpi={withComparison(data.totals.answered)}
                icon={CheckCircle2}
                tone="emerald"
              />
              <KpiCard
                label="Tempo médio de espera"
                kpi={withComparison(data.totals.avgHoldSeconds)}
                icon={Timer}
                tone="sky"
                format={formatSeconds}
                suffix="m:ss"
              />
              <KpiCard
                label="Taxa de abandono"
                kpi={withComparison(
                  Math.round(data.totals.abandonmentRate * 10) / 10,
                )}
                suffix="%"
                icon={TrendingDown}
                tone="rose"
                goodDirection="down"
              />
            </KpiRow>

            <TemporalCallChart
              data={data.timeseries}
              height={320}
              title="Volume de chamadas"
              subtitle="Hoje · por hora"
              groupByHour
              seriesLabels={{
                total: "Total",
                received: "Atendidas",
                made: "Abandonadas",
              }}
            />

            <TopNGrid
              title="Filas com atividade"
              subtitle={`${data.queues.length} ativas`}
              items={rankedQueues}
              topCount={4}
              subMetric={{
                label: "seg TME",
                valueById: tmeById,
              }}
              linkFor={(item) => `/queues/${item.id}/summary`}
              badgeFor={(item) =>
                dialerById[item.id] !== undefined ? (
                  <DialerQueueBadge campaignName={dialerById[item.id]} />
                ) : null
              }
            />

            <Card className="p-5">
              <header className="mb-4">
                <h2 className="text-base font-semibold text-foreground tracking-tight">
                  Performance por fila
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Métricas weighted-average ponderadas por volume
                </p>
              </header>
              <DataTable.Root variant="bare" density="compact" className="px-0">
                <DataTable.Header>
                  <DataTable.HeaderRow className="border-b border-border">
                    <DataTable.HeaderCell className="px-0 py-2 text-[11px] font-medium">
                      Fila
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
                      Abandonadas
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      align="right"
                      className="px-0 py-2 text-[11px] font-medium"
                    >
                      TMA
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      align="right"
                      className="px-0 py-2 text-[11px] font-medium"
                    >
                      TME
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      align="right"
                      className="px-0 py-2 text-[11px] font-medium"
                    >
                      % Abandono
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      align="right"
                      className="px-0 py-2 text-[11px] font-medium"
                    >
                      SLA
                    </DataTable.HeaderCell>
                  </DataTable.HeaderRow>
                </DataTable.Header>
                <DataTable.Body>
                  {data.queues.map((q) => (
                    <DataTable.Row
                      key={q.id}
                      onClick={() => router.push(`/queues/${q.id}/summary`)}
                      className="cursor-pointer"
                    >
                      <DataTable.Cell className="px-0 py-2.5 text-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          {queueNameById[q.id] ?? q.name}
                          {q.id in dialerById && (
                            <DialerQueueBadge campaignName={dialerById[q.id]} />
                          )}
                        </span>
                      </DataTable.Cell>
                      <DataTable.Cell align="right" className="px-0 py-2.5 tabular-nums text-foreground">
                        {formatNumber(q.answered)}
                      </DataTable.Cell>
                      <DataTable.Cell align="right" className="px-0 py-2.5 tabular-nums text-foreground">
                        {formatNumber(q.abandoned)}
                      </DataTable.Cell>
                      <DataTable.Cell align="right" className="px-0 py-2.5 tabular-nums text-foreground">
                        {formatSeconds(q.avgBillsecSeconds)}
                      </DataTable.Cell>
                      <DataTable.Cell align="right" className="px-0 py-2.5 tabular-nums text-foreground">
                        {formatSeconds(q.avgHoldSeconds)}
                      </DataTable.Cell>
                      <DataTable.Cell align="right" className="px-0 py-2.5 tabular-nums text-foreground">
                        {q.abandonmentRate.toFixed(1).replace(".", ",")}%
                      </DataTable.Cell>
                      <DataTable.Cell align="right" className="px-0 py-2.5 tabular-nums text-foreground">
                        {q.sla === null
                          ? "—"
                          : `${q.sla.toFixed(1).replace(".", ",")}%`}
                      </DataTable.Cell>
                    </DataTable.Row>
                  ))}
                </DataTable.Body>
              </DataTable.Root>
            </Card>
          </>
        )}
      </DashboardLayout>
    </>
  );
}
