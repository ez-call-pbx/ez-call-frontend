/**
 * Início Page — dashboard executivo unificado.
 *
 * Layout:
 *  1. Greeting (saudação por horário) + hora atual
 *  2. Row de 4 KPIs (Chamadas / Taxa atendimento / Ramais ativos / Agentes)
 *  3. TemporalCallChart (volume consolidado, agrupado por hora)
 *  4. Seção "Departamentos · N ativos" — top 4 + modal "Ver todos"
 *  5. Seção "Projetos · N ativos" — top 4 + modal "Ver todos"
 *
 * Dados via `useHomeOverview()` — endpoints `/dashboards/home-*`.
 * Respeita flag `?mock=1`.
 *
 * @module views/Dashboard
 */

"use client";

import { useMemo } from "react";
import { PhoneCall, CheckCircle2, Headphones, Activity } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { PageHeader } from "@/components/PageHeader";
import {
  DashboardLayout,
  KpiRow,
  KpiCard,
  TemporalCallChart,
  TopNGrid,
  Loading,
} from "@/components";
import { useHomeOverview } from "@/hooks/use-home-dashboard";
import { useEnabledModules } from "@/hooks/use-modules";
import type { TemporalPoint } from "@/types/dashboard";

function mergeTimeseries(
  a: TemporalPoint[],
  b: TemporalPoint[],
): TemporalPoint[] {
  const byTs = new Map<string, TemporalPoint>();
  for (const p of [...a, ...b]) {
    const existing = byTs.get(p.timestamp);
    if (existing) {
      byTs.set(p.timestamp, {
        timestamp: p.timestamp,
        total: existing.total + p.total,
        received: existing.received + p.received,
        made: existing.made + p.made,
      });
    } else {
      byTs.set(p.timestamp, { ...p });
    }
  }
  return Array.from(byTs.values()).sort((x, y) =>
    x.timestamp.localeCompare(y.timestamp),
  );
}

function toCountById(
  counts: Record<string, { count: number }>,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(counts).map(([id, { count }]) => [id, count]),
  );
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

export function DashboardView() {
  const { user, hasModule } = useAdminAuth();
  const { data, isLoading } = useHomeOverview();

  // Módulos globais gateiam os elementos module-specific: pbx ⇔ "Ramais ativos"
  // + seção "Departamentos"; callcenter ⇔ "Agentes online" + seção "Projetos".
  // Fonte VIVA (poll + on-focus) com fallback ao snapshot do login enquanto não
  // resolve — mesmo padrão do Sidebar/monitoramento. As métricas transversais
  // (Chamadas hoje / Taxa de atendimento / Volume) permanecem consolidadas.
  const { modules: liveModules } = useEnabledModules();
  const isModuleEnabled = (m: string) =>
    liveModules ? liveModules.includes(m) : hasModule(m);
  const pbxEnabled = isModuleEnabled("pbx");
  const callcenterEnabled = isModuleEnabled("callcenter");
  // KPI row reflowa conforme os KPIs visíveis: 2 base + 1 por módulo ativo.
  const kpiCols = (2 + (pbxEnabled ? 1 : 0) + (callcenterEnabled ? 1 : 0)) as
    | 2
    | 3
    | 4;

  const combinedSeries = useMemo(() => {
    if (!data) return [];
    return mergeTimeseries(
      data.departments.timeseries,
      data.projects.timeseries,
    );
  }, [data]);

  const firstName = (user?.name ?? "Usuário").split(" ")[0];

  return (
    <>
      <PageHeader title="Início" />

      <DashboardLayout>
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-foreground tracking-tight">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Visão consolidada da operação · Hoje, {formatNow()}
          </p>
        </header>

        {isLoading || !data ? (
          <Loading />
        ) : (
          <>
            <KpiRow cols={kpiCols}>
              <KpiCard
                label="Chamadas hoje"
                kpi={data.kpis.totalCalls}
                icon={PhoneCall}
                tone="indigo"
                goodDirection="up"
              />
              <KpiCard
                label="Taxa de atendimento"
                kpi={data.kpis.answerRate}
                icon={CheckCircle2}
                tone="emerald"
                suffix="%"
                goodDirection="up"
              />
              {pbxEnabled && (
                <KpiCard
                  label="Ramais ativos"
                  kpi={data.kpis.activeExtensions}
                  icon={Activity}
                  tone="sky"
                />
              )}
              {callcenterEnabled && (
                <KpiCard
                  label="Agentes online"
                  kpi={data.kpis.activeAgents}
                  icon={Headphones}
                  tone="violet"
                  goodDirection="up"
                />
              )}
            </KpiRow>

            <TemporalCallChart
              data={combinedSeries}
              height={320}
              title="Volume de chamadas"
              subtitle="Consolidada · por hora"
              groupByHour
            />

            {pbxEnabled && (
              <TopNGrid
                title="Departamentos"
                subtitle={`${data.departments.items.length} ativos`}
                items={data.departments.items}
                topCount={4}
                subMetric={{
                  label: "ramais",
                  valueById: toCountById(data.deptCounts),
                }}
                linkFor={(item) => `/pbx/departments/${item.id}/summary`}
              />
            )}

            {callcenterEnabled && (
              <TopNGrid
                title="Projetos"
                subtitle={`${data.projects.items.length} ativos`}
                items={data.projects.items}
                topCount={4}
                subMetric={{
                  label: "agentes",
                  valueById: toCountById(data.projCounts),
                }}
                linkFor={(item) => `/call-center/projects/${item.id}/summary`}
              />
            )}
          </>
        )}
      </DashboardLayout>
    </>
  );
}

export default DashboardView;
