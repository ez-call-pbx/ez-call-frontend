/**
 * Call Center Projetos — Resumo
 *
 * Página de detalhe de um projeto (grupo de agentes). Mostra:
 *  - Cabeçalho com nome do projeto + roll-up de status dos agentes
 *    (total / logados / disponíveis / em pausa / offline)
 *  - KPI cards do dia (chamadas, TMA, tempo logado, ocupação)
 *  - Gráficos: chamadas atendidas vs não-atendidas (BarChart),
 *    evolução por hora (AreaChart), pausas (DonutSummary)
 *  - Seção "Agentes" com ranking de membros (MembersRankingTable)
 *  - Tabela "Bloqueios do dia" (com coluna de agente)
 *  - Aba "Histórico" com sub-abas 7d / 30d / 60d / 90d
 *
 * Stack de gráficos: recharts (padrão v2). NÃO usa apexcharts.
 *
 * @module views/CallCenterProjetosResumo
 */

"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { mutate as globalMutate } from "swr";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
  LineChart,
  Line,
} from "recharts";
import {
  Phone,
  PhoneCall,
  PhoneMissed,
  Clock,
  KeyRound,
  Activity,
  PhoneIncoming,
  PhoneOutgoing,
  Coffee,
  RefreshCw,
  Timer,
  Hourglass,
  Percent,
  TrendingUp,
  Briefcase,
  Lock,
  ShieldAlert,
  Users,
  CheckCircle2,
  Zap,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Tabs } from "@/components/Tabs";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { DataTable } from "@/components/DataTable";
import { DonutSummary } from "@/components/dashboard/DonutSummary";
import { EmptyState, MembersRankingTable, StatCard } from "@/modules/common";
import type { MemberRankRow } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { CHART_COLORS } from "@/lib/chart-colors";
import { sec2time } from "@/lib/formatters";
import {
  useProjectSummaryOverview,
  useProjectSummaryMembers,
  useProjectSummaryHourly,
  useProjectSummaryHistoric7d,
  useProjectSummaryHistoricWeeks,
  useProjectSummaryLocksToday,
  useProjectSummaryHistoricLocks,
} from "@/hooks/use-call-center-project-summary";
import type {
  AgentHourlyCall,
  AgentHistoricDay,
  AgentHistoricWeek,
} from "@/types/call-center";
import { CallTypeRecordsModal } from "@/modules/call-records/call-type-records-modal";
import type { CallTypeVariant, CallDisposition } from "@/hooks/use-call-type-records";

interface Props {
  projectId: string;
}

// ─── helpers ────────────────────────────────────────────────────────────────

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  return iso.slice(11, 19);
}

// ─── Padronização visual recharts ─────────────────────────────────────────────

const CHART_TOOLTIP_PROPS = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
    padding: "8px 12px",
  } as const,
  labelClassName: "font-semibold text-foreground text-xs mb-1",
  itemStyle: { padding: "2px 0" },
  cursor: {
    stroke: "hsl(var(--muted-foreground))",
    strokeOpacity: 0.4,
    strokeWidth: 1,
    strokeDasharray: "4 2",
  } as const,
};

const CHART_AXIS_TICK = {
  fontSize: 11,
  style: { fill: "hsl(var(--muted-foreground))" },
};

const CHART_LEGEND_STYLE = {
  fontSize: 12,
  paddingTop: 12,
  color: "hsl(var(--muted-foreground))",
} as const;

const CHART_GRID = {
  strokeDasharray: "1 4",
  stroke: "hsl(var(--border))",
  vertical: false,
  opacity: 0.5,
} as const;

// ─── KPI card ───────────────────────────────────────────────────────────────

interface KpiCardProps {
  icon: typeof Phone;
  label: string;
  value: string | number;
  hint?: string;
  iconClass?: string;
}

function KpiCard({ icon: Icon, label, value, hint, iconClass }: KpiCardProps) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg bg-muted ${iconClass ?? "text-foreground"}`}
        >
          <Icon size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-0.5 truncate text-2xl font-semibold text-foreground">
            {value}
          </p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

// ─── Cabeçalho do projeto com roll-up de status ──────────────────────────────

function ProjectStatusHeader({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);

  if (isLoading || !data) {
    return (
      <div className="rounded-xl border bg-card p-6">
        <div className="flex items-center gap-4">
          <SkeletonBar className="h-14 w-14 rounded-full" />
          <div className="flex-1 space-y-2">
            <SkeletonBar className="h-5 w-48" />
            <SkeletonBar className="h-4 w-64" />
          </div>
        </div>
      </div>
    );
  }

  const { project, status_now } = data;

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Users className="text-muted-foreground" size={28} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {project.name ?? `Projeto ${project.id}`}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>
                {status_now.agents_total}{" "}
                {status_now.agents_total !== 1 ? "agentes" : "agente"} no total
              </span>
            </div>
          </div>
        </div>

        {/* Roll-up mini-cards de status dos agentes */}
        <div className="flex flex-wrap gap-2">
          <StatCard label="Logados" value={status_now.logged} dotClass="bg-blue-500" valueClass="text-blue-600 dark:text-blue-400" />
          <StatCard label="Disponíveis" value={status_now.available} dotClass="bg-emerald-500" valueClass="text-emerald-600 dark:text-emerald-400" />
          <StatCard label="Em pausa" value={status_now.on_pause} dotClass="bg-amber-500" valueClass="text-amber-600 dark:text-amber-400" />
          {status_now.offline > 0 && (
            <StatCard label="Offline" value={status_now.offline} dotClass="bg-muted-foreground" valueClass="text-muted-foreground" />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── KPIs do dia ────────────────────────────────────────────────────────────

function KpiSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{children}</div>
    </div>
  );
}

function KpiSectionSkeleton({ title }: { title: string }) {
  return (
    <KpiSection title={title}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-xl border bg-card p-4">
          <SkeletonBar className="h-12 w-full" />
        </div>
      ))}
    </KpiSection>
  );
}

function KpiCalls({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);
  if (isLoading || !data) return <KpiSectionSkeleton title="Chamadas" />;
  return (
    <KpiSection title="Chamadas">
      <KpiCard
        icon={Phone}
        label="Total"
        value={data.calls.total}
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={PhoneCall}
        label="Atendidas"
        value={data.calls.answered}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={PhoneMissed}
        label="Não atendidas"
        value={data.calls.not_answered}
        iconClass="text-rose-600 dark:text-rose-400"
      />
      <KpiCard
        icon={CheckCircle2}
        label="Taxa de Atendimento"
        value={`${data.calls.answer_rate.toFixed(0)}%`}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
    </KpiSection>
  );
}

function KpiTimes({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);
  if (isLoading || !data)
    return <KpiSectionSkeleton title="Tempos de Atendimento" />;
  return (
    <KpiSection title="Tempos de Atendimento">
      <KpiCard
        icon={Timer}
        label="TMA"
        value={sec2time(data.calls.tma_sec)}
        hint="Tempo médio de atendimento"
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={Zap}
        label="TMO"
        value={sec2time(data.tmo_sec)}
        hint="Tempo médio operacional"
        iconClass="text-violet-600 dark:text-violet-400"
      />
      <KpiCard
        icon={Clock}
        label="Falado"
        value={sec2time(data.calls.billsec_sum)}
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={Hourglass}
        label="Esperando"
        value={sec2time(data.calls.ringing_sec)}
        hint="Tempo em ring"
        iconClass="text-slate-600 dark:text-slate-400"
      />
    </KpiSection>
  );
}

function KpiJourney({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);
  if (isLoading || !data) return <KpiSectionSkeleton title="Jornada" />;
  return (
    <KpiSection title="Jornada">
      <KpiCard
        icon={KeyRound}
        label="Logado"
        value={sec2time(data.login_sec)}
        hint="soma de todos os agentes"
        iconClass="text-purple-600 dark:text-purple-400"
      />
      <KpiCard
        icon={Activity}
        label="Livre"
        value={sec2time(data.free_sec)}
        hint="Logado − ocupado"
        iconClass="text-slate-600 dark:text-slate-400"
      />
      <KpiCard
        icon={Coffee}
        label="Pausa Produtiva"
        value={sec2time(data.pause_productive_sec)}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={Coffee}
        label="Pausa Improdutiva"
        value={sec2time(data.pause_unproductive_sec)}
        iconClass="text-amber-600 dark:text-amber-400"
      />
    </KpiSection>
  );
}

function KpiIndices({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);
  if (isLoading || !data) return <KpiSectionSkeleton title="Índices" />;
  return (
    <KpiSection title="Índices">
      <KpiCard
        icon={Percent}
        label="% Logado"
        value={`${data.occupation_logged_pct.toFixed(0)}%`}
        hint="Tempo em chamada / logado"
        iconClass="text-amber-600 dark:text-amber-400"
      />
      <KpiCard
        icon={TrendingUp}
        label="% Produtivo"
        value={`${data.occupation_productive_pct.toFixed(0)}%`}
        hint="Tempo em chamada / produtivo"
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={Briefcase}
        label="Pausa Total"
        value={sec2time(data.pause_total_sec)}
        iconClass="text-slate-600 dark:text-slate-400"
      />
      <KpiCard
        icon={Users}
        label="Agentes Logados"
        value={data.status_now.logged}
        hint={`de ${data.status_now.agents_total} no projeto`}
        iconClass="text-blue-600 dark:text-blue-400"
      />
    </KpiSection>
  );
}

// ─── Direção das chamadas (Bar) ─────────────────────────────────────────────

function CallsByDirection({ projectId }: { projectId: string }) {
  const { data } = useProjectSummaryOverview(projectId);

  const rows = useMemo(() => {
    if (!data) return [];
    return [
      {
        name: "Recebidas",
        Atendidas: data.calls.incoming.answered,
        "Não atendidas":
          data.calls.incoming.total - data.calls.incoming.answered,
      },
      {
        name: "Originadas",
        Atendidas: data.calls.outgoing.answered,
        "Não atendidas":
          data.calls.outgoing.total - data.calls.outgoing.answered,
      },
      {
        name: "Internas",
        Atendidas: data.calls.internal.answered,
        "Não atendidas":
          data.calls.internal.total - data.calls.internal.answered,
      },
    ];
  }, [data]);

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold text-foreground">
        Chamadas por direção
      </h3>
      {rows.length === 0 ? (
        <SkeletonBar className="h-48 w-full" />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart
            data={rows}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid {...CHART_GRID} />
            <XAxis
              dataKey="name"
              stroke="transparent"
              tick={CHART_AXIS_TICK}
              tickLine={false}
              axisLine={false}
              dy={6}
            />
            <YAxis
              stroke="transparent"
              tick={CHART_AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={36}
              allowDecimals={false}
            />
            <Tooltip {...CHART_TOOLTIP_PROPS} />
            <Legend
              wrapperStyle={CHART_LEGEND_STYLE}
              iconType="circle"
              iconSize={8}
            />
            <Bar
              dataKey="Atendidas"
              stackId="a"
              fill={CHART_COLORS.answered_strong}
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="Não atendidas"
              stackId="a"
              fill={CHART_COLORS.attention}
              radius={[0, 0, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// ─── Pausas (Donut) ─────────────────────────────────────────────────────────

function PausesPie({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);

  const slices = useMemo(() => {
    if (!data) return [];
    const prod = data.pause_productive_sec;
    const improd = data.pause_unproductive_sec;
    if (prod === 0 && improd === 0) return [];
    return [
      { label: "Produtivas", value: prod },
      { label: "Improdutivas", value: improd },
    ];
  }, [data]);

  const totalSec =
    (data?.pause_productive_sec ?? 0) + (data?.pause_unproductive_sec ?? 0);

  return (
    <div className="rounded-xl border bg-card p-4 h-full">
      <h3 className="mb-3 font-semibold text-foreground">Pausas do dia</h3>
      {isLoading ? (
        <SkeletonBar className="mx-auto h-40 w-40 rounded-full" />
      ) : slices.length === 0 ? (
        <EmptyState
          icon={Coffee}
          className="border-none"
          title="Sem pausas registradas"
          description="Os agentes ainda não tiveram pausas hoje."
        />
      ) : (
        <DonutSummary
          data={slices}
          height={180}
          innerRadiusPct={62}
          centerLabel={
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Total
              </div>
              <div className="text-base font-semibold tabular-nums text-foreground">
                {sec2time(totalSec)}
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}

// ─── Por tipo (mini-tabela) ─────────────────────────────────────────────────

const BY_TYPE_LABEL: Record<"INCOMING" | "OUTGOING" | "INTERNAL", string> = {
  INCOMING: "Recebidas",
  OUTGOING: "Originadas",
  INTERNAL: "Internas",
};

const BY_TYPE_ORDER: Array<"incoming" | "outgoing" | "internal"> = [
  "incoming",
  "outgoing",
  "internal",
];

function CallsByTypeTable({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryOverview(projectId);
  const byType = data?.calls.by_type;
  const projectName = data?.project.name ?? `Projeto ${projectId}`;

  const [modal, setModal] = useState<{
    variant: CallTypeVariant;
    disposition?: CallDisposition;
  } | null>(null);

  const open = (variant: CallTypeVariant, disposition?: CallDisposition) =>
    setModal({ variant, disposition });

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold text-foreground">
        Por tipo de chamada
      </h3>
      <DataTable.Root>
        <DataTable.Header>
          <DataTable.HeaderRow>
            <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Total</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Atendidas</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">
              Não Atendidas
            </DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">TMA</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Falado</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Esperando</DataTable.HeaderCell>
          </DataTable.HeaderRow>
        </DataTable.Header>
        <DataTable.Body>
          {isLoading || !byType
            ? BY_TYPE_ORDER.map((dir) => (
                <DataTable.Row key={`skel-${dir}`}>
                  {Array.from({ length: 7 }).map((_, j) => (
                    <DataTable.Cell key={j}>
                      <SkeletonBar className="h-4 w-16" />
                    </DataTable.Cell>
                  ))}
                </DataTable.Row>
              ))
            : BY_TYPE_ORDER.map((dir) => {
                const row = byType[dir];
                return (
                  <DataTable.Row
                    key={dir}
                    onClick={() => open(dir)}
                    className="cursor-pointer"
                  >
                    <DataTable.Cell>
                      <span className="text-sm font-medium">
                        {BY_TYPE_LABEL[row.type]}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell align="right">
                      <span className="text-sm font-medium">{row.total}</span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(dir, "ANSWERED");
                      }}
                    >
                      <span className="text-sm text-emerald-700 dark:text-emerald-400">
                        {row.answered}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(dir, "NO ANSWER");
                      }}
                    >
                      <span className="text-sm text-rose-600 dark:text-rose-400">
                        {row.not_answered}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-default"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-mono">
                        {sec2time(row.tma_sec)}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-default"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-mono">
                        {sec2time(row.billsec_sum)}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-default"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-mono">
                        {sec2time(row.ringing_sec)}
                      </span>
                    </DataTable.Cell>
                  </DataTable.Row>
                );
              })}
        </DataTable.Body>
      </DataTable.Root>
      {modal && (
        <CallTypeRecordsModal
          open={modal !== null}
          onOpenChange={(o) => {
            if (!o) setModal(null);
          }}
          variant={modal.variant}
          scope={{ kind: "project", projectId }}
          scopeLabel={projectName}
          date={data?.date ?? ""}
          disposition={modal.disposition}
        />
      )}
    </div>
  );
}

// ─── Chamadas por hora (Area) ───────────────────────────────────────────────

interface HourPoint {
  hour: string;
  incoming: number;
  outgoing: number;
  internal: number;
}

function indexHourly(
  arr: AgentHourlyCall[] | undefined,
): Record<string, number> {
  if (!arr) return {};
  const out: Record<string, number> = {};
  for (const row of arr) {
    const raw = String(row.hour);
    const match = raw.match(/(\d{2}):\d{2}:\d{2}$/);
    const h = match ? match[1] : raw;
    out[h] = (out[h] ?? 0) + (row.total_calls ?? 0);
  }
  return out;
}

function HourlyArea({ projectId }: { projectId: string }) {
  const { data: incoming } = useProjectSummaryHourly(projectId, "incoming");
  const { data: outgoing } = useProjectSummaryHourly(projectId, "outgoing");
  const { data: internal } = useProjectSummaryHourly(projectId, "internal");

  const rows: HourPoint[] = useMemo(() => {
    const inc = indexHourly(incoming);
    const out = indexHourly(outgoing);
    const intr = indexHourly(internal);
    const hours = new Set<string>([
      ...Object.keys(inc),
      ...Object.keys(out),
      ...Object.keys(intr),
    ]);
    return Array.from(hours)
      .sort()
      .map((h) => ({
        hour: `${String(h).padStart(2, "0")}:00`,
        incoming: inc[h] ?? 0,
        outgoing: out[h] ?? 0,
        internal: intr[h] ?? 0,
      }));
  }, [incoming, outgoing, internal]);

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold text-foreground">
        Chamadas por hora do dia
      </h3>
      {rows.length === 0 ? (
        <EmptyState
          icon={Phone}
          className="border-none"
          title="Sem chamadas hoje"
          description="Quando houver atividade, o gráfico aparecerá aqui."
        />
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart
            data={rows}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="grad-proj-hr-inbound" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.inbound}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.inbound}
                  stopOpacity={0}
                />
              </linearGradient>
              <linearGradient id="grad-proj-hr-outbound" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.outbound}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.outbound}
                  stopOpacity={0}
                />
              </linearGradient>
              <linearGradient id="grad-proj-hr-internal" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={CHART_COLORS.total}
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor={CHART_COLORS.total}
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid {...CHART_GRID} />
            <XAxis
              dataKey="hour"
              stroke="transparent"
              tick={CHART_AXIS_TICK}
              tickLine={false}
              axisLine={false}
              dy={6}
            />
            <YAxis
              stroke="transparent"
              tick={CHART_AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={36}
              allowDecimals={false}
            />
            <Tooltip {...CHART_TOOLTIP_PROPS} />
            <Legend
              wrapperStyle={CHART_LEGEND_STYLE}
              iconType="circle"
              iconSize={8}
            />
            <Area
              type="monotone"
              dataKey="incoming"
              name="Recebidas"
              stroke={CHART_COLORS.inbound}
              fill="url(#grad-proj-hr-inbound)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="outgoing"
              name="Originadas"
              stroke={CHART_COLORS.outbound}
              fill="url(#grad-proj-hr-outbound)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="internal"
              name="Internas"
              stroke={CHART_COLORS.total}
              fill="url(#grad-proj-hr-internal)"
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// ─── Bloqueios do dia (com coluna Agente) ───────────────────────────────────

function LocksTable({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryLocksToday(projectId);
  const rows = data?.data ?? [];
  const inProgressCount = data?.in_progress ?? 0;

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-foreground">Bloqueios do dia</h3>
        {inProgressCount > 0 && (
          <Badge variant="destructive">{inProgressCount} em curso</Badge>
        )}
      </div>
      {!isLoading && rows.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          className="border-none"
          title="Sem bloqueios hoje"
          description="Pausas dentro do limite + tolerância não geram bloqueios."
        />
      ) : (
        <DataTable.Root>
          <DataTable.Header>
            <DataTable.HeaderRow>
              <DataTable.HeaderCell>Agente</DataTable.HeaderCell>
              <DataTable.HeaderCell>Pausa</DataTable.HeaderCell>
              <DataTable.HeaderCell>Início</DataTable.HeaderCell>
              <DataTable.HeaderCell align="right">Duração</DataTable.HeaderCell>
              <DataTable.HeaderCell>Status</DataTable.HeaderCell>
              <DataTable.HeaderCell>Supervisor</DataTable.HeaderCell>
            </DataTable.HeaderRow>
          </DataTable.Header>
          <DataTable.Body>
            {isLoading
              ? Array.from({ length: 3 }).map((_, i) => (
                  <DataTable.Row key={`skel-${i}`}>
                    {Array.from({ length: 6 }).map((__, j) => (
                      <DataTable.Cell key={j}>
                        <SkeletonBar className="h-4 w-20" />
                      </DataTable.Cell>
                    ))}
                  </DataTable.Row>
                ))
              : rows.map((lock) => (
                  <DataTable.Row key={lock.id}>
                    <DataTable.Cell>
                      <span className="text-sm font-medium text-foreground">
                        {lock.agent_name ?? "—"}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <span className="text-sm font-medium text-foreground">
                        {lock.pause_name ?? "—"}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <span className="font-mono text-sm">
                        {fmtDateTime(lock.pause_start)}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell align="right">
                      <span className="font-mono text-sm">
                        {lock.duration_sec !== null
                          ? sec2time(lock.duration_sec)
                          : "—"}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      {lock.kind === "IN_PROGRESS" ? (
                        <Badge variant="destructive">Em curso</Badge>
                      ) : (
                        <Badge variant="secondary">Resolvido</Badge>
                      )}
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <span className="text-sm text-muted-foreground">
                        {lock.supervisor_name ?? "—"}
                      </span>
                    </DataTable.Cell>
                  </DataTable.Row>
                ))}
          </DataTable.Body>
        </DataTable.Root>
      )}
    </div>
  );
}

// ─── Histórico ──────────────────────────────────────────────────────────────

function parseISODateLocal(iso: string): Date | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fmtDayShort(iso: string): string {
  const d = parseISODateLocal(iso);
  if (!d) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function fmtDayFull(iso: string): string {
  const d = parseISODateLocal(iso);
  if (!d) return iso;
  return d.toLocaleDateString("pt-BR");
}

interface HistoricRow {
  date: string;
  weekEnd?: string;
  total: number;
  answered: number;
  notAnswered: number;
  loginSec: number;
  freeSec: number;
  pauseProdSec: number;
  pauseImprodSec: number;
  durationSec: number;
  ringingSec: number;
  billsecSec: number;
  tmaSec: number;
  tmoSec: number;
  occLoggedPct: number;
  occProductivePct: number;
}

function makeTooltipLabelFormatter(rows: HistoricRow[]) {
  return (label: string) => {
    const row = rows.find((r) => r.date === label);
    if (row?.weekEnd)
      return `${fmtDayFull(label)} – ${fmtDayFull(row.weekEnd)}`;
    return fmtDayFull(label);
  };
}

function aggregateHistoric(rows: HistoricRow[]) {
  if (rows.length === 0) {
    return {
      total: 0,
      answered: 0,
      loginSec: 0,
      tmaSec: 0,
      occLoggedAvg: 0,
    };
  }
  let total = 0;
  let answered = 0;
  let loginSec = 0;
  let billsecSec = 0;
  let occLoggedSum = 0;
  for (const r of rows) {
    total += r.total;
    answered += r.answered;
    loginSec += r.loginSec;
    billsecSec += r.billsecSec;
    occLoggedSum += r.occLoggedPct;
  }
  return {
    total,
    answered,
    loginSec,
    tmaSec: answered > 0 ? Math.round(billsecSec / answered) : 0,
    occLoggedAvg: rows.length > 0 ? Math.round(occLoggedSum / rows.length) : 0,
  };
}

function HistoricKpis({ rows }: { rows: HistoricRow[] }) {
  const agg = aggregateHistoric(rows);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <KpiCard
        icon={Phone}
        label="Chamadas (total)"
        value={agg.total}
        hint={`${agg.answered} atendidas`}
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={Timer}
        label="TMA médio"
        value={sec2time(agg.tmaSec)}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={KeyRound}
        label="Tempo Logado"
        value={sec2time(agg.loginSec)}
        hint="soma do período"
        iconClass="text-purple-600 dark:text-purple-400"
      />
      <KpiCard
        icon={Percent}
        label="Ocupação média"
        value={`${agg.occLoggedAvg}%`}
        hint="média de % Logado"
        iconClass="text-amber-600 dark:text-amber-400"
      />
    </div>
  );
}

function HistoricChartShell({
  title,
  isLoading,
  isEmpty,
  children,
}: {
  title: string;
  isLoading: boolean;
  isEmpty: boolean;
  labelFormatter?: (label: string) => string;
  children: React.ReactElement;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold text-foreground">{title}</h3>
      {isLoading ? (
        <SkeletonBar className="h-64 w-full" />
      ) : isEmpty ? (
        <EmptyState
          className="border-none"
          icon={Activity}
          title="Sem dados no período"
          description="O pipeline de relatórios ainda não consolidou dados para este intervalo."
        />
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          {children}
        </ResponsiveContainer>
      )}
    </div>
  );
}

function HistoricVolumePanel({
  rows,
  isLoading,
}: {
  rows: HistoricRow[];
  isLoading: boolean;
}) {
  const data = rows.map((r) => ({
    date: r.date,
    Total: r.total,
    Atendidas: r.answered,
  }));
  return (
    <HistoricChartShell
      title="Volume de chamadas"
      isLoading={isLoading}
      isEmpty={data.length === 0}
      labelFormatter={makeTooltipLabelFormatter(rows)}
    >
      <LineChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...CHART_GRID} />
        <XAxis
          dataKey="date"
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          dy={6}
          tickFormatter={fmtDayShort}
        />
        <YAxis
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={36}
          allowDecimals={false}
        />
        <Tooltip
          {...CHART_TOOLTIP_PROPS}
          labelFormatter={makeTooltipLabelFormatter(rows)}
        />
        <Legend
          wrapperStyle={CHART_LEGEND_STYLE}
          iconType="circle"
          iconSize={8}
        />
        <Line
          type="monotone"
          dataKey="Total"
          stroke={CHART_COLORS.total}
          strokeWidth={1.5}
          dot={{ r: 3 }}
        />
        <Line
          type="monotone"
          dataKey="Atendidas"
          stroke={CHART_COLORS.answered}
          strokeWidth={1.5}
          dot={{ r: 3 }}
        />
      </LineChart>
    </HistoricChartShell>
  );
}

function HistoricJourneyPanel({
  rows,
  isLoading,
}: {
  rows: HistoricRow[];
  isLoading: boolean;
}) {
  const data = rows.map((r) => ({
    date: r.date,
    "Em chamada": r.billsecSec,
    "Pausa produtiva": r.pauseProdSec,
    "Pausa improdutiva": r.pauseImprodSec,
    Livre: r.freeSec,
  }));
  return (
    <HistoricChartShell
      title="Jornada (composição do tempo logado)"
      isLoading={isLoading}
      isEmpty={data.length === 0}
      labelFormatter={makeTooltipLabelFormatter(rows)}
    >
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...CHART_GRID} />
        <XAxis
          dataKey="date"
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          dy={6}
          tickFormatter={fmtDayShort}
        />
        <YAxis
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(v) => sec2time(Number(v))}
        />
        <Tooltip
          {...CHART_TOOLTIP_PROPS}
          labelFormatter={makeTooltipLabelFormatter(rows)}
          formatter={(value: number) => sec2time(value)}
        />
        <Legend
          wrapperStyle={CHART_LEGEND_STYLE}
          iconType="circle"
          iconSize={8}
        />
        <Bar dataKey="Em chamada" stackId="j" fill={CHART_COLORS.inbound} />
        <Bar
          dataKey="Pausa produtiva"
          stackId="j"
          fill={CHART_COLORS.answered_strong}
        />
        <Bar
          dataKey="Pausa improdutiva"
          stackId="j"
          fill={CHART_COLORS.attention}
        />
        <Bar dataKey="Livre" stackId="j" fill={CHART_COLORS.muted} />
      </BarChart>
    </HistoricChartShell>
  );
}

function HistoricProductivityPanel({
  rows,
  isLoading,
}: {
  rows: HistoricRow[];
  isLoading: boolean;
}) {
  const data = rows.map((r) => ({
    date: r.date,
    TMA: r.tmaSec,
    TMO: r.tmoSec,
    "% Logado": r.occLoggedPct,
  }));
  return (
    <HistoricChartShell
      title="Produtividade"
      isLoading={isLoading}
      isEmpty={data.length === 0}
      labelFormatter={makeTooltipLabelFormatter(rows)}
    >
      <LineChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...CHART_GRID} />
        <XAxis
          dataKey="date"
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          dy={6}
          tickFormatter={fmtDayShort}
        />
        <YAxis
          yAxisId="time"
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(v) => sec2time(Number(v))}
        />
        <YAxis
          yAxisId="pct"
          orientation="right"
          stroke="transparent"
          tick={CHART_AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={48}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          {...CHART_TOOLTIP_PROPS}
          labelFormatter={makeTooltipLabelFormatter(rows)}
          formatter={(value: number, name: string) =>
            name === "% Logado" ? `${value}%` : sec2time(value)
          }
        />
        <Legend
          wrapperStyle={CHART_LEGEND_STYLE}
          iconType="circle"
          iconSize={8}
        />
        <Line
          yAxisId="time"
          type="monotone"
          dataKey="TMA"
          stroke={CHART_COLORS.answered}
          strokeWidth={1.5}
          dot={{ r: 3 }}
        />
        <Line
          yAxisId="time"
          type="monotone"
          dataKey="TMO"
          stroke={CHART_COLORS.total}
          strokeWidth={1.5}
          dot={{ r: 3 }}
        />
        <Line
          yAxisId="pct"
          type="monotone"
          dataKey="% Logado"
          stroke={CHART_COLORS.inbound}
          strokeWidth={1.5}
          dot={{ r: 3 }}
          strokeDasharray="4 2"
        />
      </LineChart>
    </HistoricChartShell>
  );
}

function HistoricLocksPanel({
  projectId,
  days,
}: {
  projectId: string;
  days: number;
}) {
  const { data, isLoading } = useProjectSummaryHistoricLocks(projectId, days);

  if (isLoading || !data) {
    return (
      <div className="rounded-xl border bg-card p-4 space-y-4">
        <h3 className="font-semibold text-foreground">Bloqueios no período</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border bg-card p-4">
              <SkeletonBar className="h-12 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const topPause = data.top_pauses[0];
  return (
    <div className="rounded-xl border bg-card p-4 space-y-4">
      <h3 className="font-semibold text-foreground">Bloqueios no período</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          icon={Lock}
          label="Bloqueios"
          value={data.total}
          hint={`em ${data.days} dias`}
          iconClass="text-rose-600 dark:text-rose-400"
        />
        <KpiCard
          icon={Hourglass}
          label="Tempo bloqueado"
          value={sec2time(data.total_locked_sec)}
          iconClass="text-amber-600 dark:text-amber-400"
        />
        <KpiCard
          icon={Timer}
          label="Tempo médio"
          value={sec2time(data.avg_locked_sec)}
          hint="por bloqueio"
          iconClass="text-blue-600 dark:text-blue-400"
        />
        <KpiCard
          icon={ShieldAlert}
          label="Pausa mais frequente"
          value={topPause?.pause_name ?? "—"}
          hint={topPause ? `${topPause.count} ocorrências` : undefined}
          iconClass="text-violet-600 dark:text-violet-400"
        />
      </div>

      {data.top_pauses.length > 1 && (
        <DataTable.Root>
          <DataTable.Header>
            <DataTable.HeaderRow>
              <DataTable.HeaderCell>Pausa</DataTable.HeaderCell>
              <DataTable.HeaderCell align="right">
                Ocorrências
              </DataTable.HeaderCell>
              <DataTable.HeaderCell align="right">
                Tempo bloqueado
              </DataTable.HeaderCell>
            </DataTable.HeaderRow>
          </DataTable.Header>
          <DataTable.Body>
            {data.top_pauses.map((p) => (
              <DataTable.Row key={p.pause_id ?? p.pause_name ?? "—"}>
                <DataTable.Cell>
                  <span className="text-sm font-medium">
                    {p.pause_name ?? "—"}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="text-sm">{p.count}</span>
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <span className="font-mono text-sm">
                    {sec2time(p.total_sec)}
                  </span>
                </DataTable.Cell>
              </DataTable.Row>
            ))}
          </DataTable.Body>
        </DataTable.Root>
      )}
    </div>
  );
}

function normalizeDay(r: AgentHistoricDay): HistoricRow {
  const total = Number(r.call_total_sum) || 0;
  const answered = Number(r.call_answered_sum) || 0;
  return {
    date: r.period_date,
    total,
    answered,
    notAnswered: Math.max(0, total - answered),
    loginSec: Number(r.login_time_sum) || 0,
    freeSec: Number(r.free_time_sum) || 0,
    pauseProdSec: Number(r.pause_time_productive_sum) || 0,
    pauseImprodSec: Number(r.pause_time_unproductive_sum) || 0,
    durationSec: Number(r.duration_sum) || 0,
    ringingSec: Number(r.ringing_sum) || 0,
    billsecSec: Number(r.billsec_sum) || 0,
    tmaSec: Number(r.tma) || 0,
    tmoSec: Number(r.tmo_sec) || 0,
    occLoggedPct: Number(r.occupation_logged_pct) || 0,
    occProductivePct: Number(r.occupation_productive_pct) || 0,
  };
}

function normalizeWeek(r: AgentHistoricWeek): HistoricRow {
  const total = Number(r.call_total_sum) || 0;
  const answered = Number(r.call_answered_sum) || 0;
  return {
    date: r.week_start_date,
    weekEnd: r.week_end_date,
    total,
    answered,
    notAnswered: Math.max(0, total - answered),
    loginSec: Number(r.login_time_sum) || 0,
    freeSec: Number(r.free_time_sum) || 0,
    pauseProdSec: Number(r.pause_time_productive_sum) || 0,
    pauseImprodSec: Number(r.pause_time_unproductive_sum) || 0,
    durationSec: Number(r.duration_sum) || 0,
    ringingSec: Number(r.ringing_sum) || 0,
    billsecSec: Number(r.billsec_sum) || 0,
    tmaSec: Number(r.tma) || 0,
    tmoSec: Number(r.tmo_sec) || 0,
    occLoggedPct: Number(r.occupation_logged_pct) || 0,
    occProductivePct: Number(r.occupation_productive_pct) || 0,
  };
}

function HistoricBucket({
  projectId,
  days,
  rows,
  isLoading,
}: {
  projectId: string;
  days: number;
  rows: HistoricRow[];
  isLoading: boolean;
}) {
  return (
    <div className="space-y-4">
      <HistoricKpis rows={rows} />
      <HistoricVolumePanel rows={rows} isLoading={isLoading} />
      <HistoricJourneyPanel rows={rows} isLoading={isLoading} />
      <HistoricProductivityPanel rows={rows} isLoading={isLoading} />
      <HistoricLocksPanel projectId={projectId} days={days} />
    </div>
  );
}

function Historic7d({ projectId }: { projectId: string }) {
  const { data, isLoading } = useProjectSummaryHistoric7d(projectId);
  const rows = useMemo(() => (data?.data ?? []).map(normalizeDay), [data]);
  return (
    <HistoricBucket
      projectId={projectId}
      days={7}
      rows={rows}
      isLoading={isLoading}
    />
  );
}

function HistoricWeeks({ projectId, days }: { projectId: string; days: number }) {
  const { data, isLoading } = useProjectSummaryHistoricWeeks(projectId, days);
  const rows = useMemo(() => (data?.data ?? []).map(normalizeWeek), [data]);
  return (
    <HistoricBucket
      projectId={projectId}
      days={days}
      rows={rows}
      isLoading={isLoading}
    />
  );
}

// ─── View principal ─────────────────────────────────────────────────────────

export default function CallCenterProjetosResumo({ projectId }: Props) {
  const router = useRouter();
  const [historicTab, setHistoricTab] = useState<"7d" | "30d" | "60d" | "90d">(
    "7d",
  );
  const [refreshing, setRefreshing] = useState(false);

  const { data: membersData, isLoading: membersLoading } =
    useProjectSummaryMembers(projectId);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const prefix = `/callcenter/projects/${projectId}/summary/`;
      await globalMutate(
        (key: unknown) => typeof key === "string" && key.startsWith(prefix),
      );
    } finally {
      setTimeout(() => setRefreshing(false), 400);
    }
  }, [projectId]);

  return (
    <>
      <PageHeader
        title="Resumo do projeto"
        onBack={() => router.push("/call-center/projects")}
        actions={
          <Button
            variant="ghost"
            size="icon"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-label="Atualizar dados"
            title="Atualizar dados"
          >
            <RefreshCw
              size={16}
              className={refreshing ? "animate-spin" : undefined}
            />
          </Button>
        }
      />

      <div className="space-y-6">
        <ProjectStatusHeader projectId={projectId} />

        <Tabs defaultValue="daily" variant="pill">
          <Tabs.List className="w-full justify-start">
            <Tabs.Trigger value="daily">
              <PhoneIncoming size={16} className="mr-2" /> Dados do Dia
            </Tabs.Trigger>
            <Tabs.Trigger value="historic">
              <PhoneOutgoing size={16} className="mr-2" /> Histórico
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="daily" className="space-y-8 pt-4">
            {/* Índices — leitura executiva do dia, sem aderência ao turno (campo não existe no projeto). */}
            <KpiIndices projectId={projectId} />

            {/* Bloco Chamadas */}
            <section className="space-y-4">
              <KpiCalls projectId={projectId} />
              <HourlyArea projectId={projectId} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <CallsByDirection projectId={projectId} />
                <CallsByTypeTable projectId={projectId} />
              </div>
              <KpiTimes projectId={projectId} />
            </section>

            {/* Bloco Jornada */}
            <section className="space-y-4">
              <KpiJourney projectId={projectId} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  {/* Seção Agentes em vez de Eventos do dia (que é por-agente) */}
                  <section className="space-y-3 h-full">
                    <h2 className="text-sm font-semibold text-foreground">
                      Agentes com chamadas
                    </h2>
                    <MembersRankingTable
                      identityLabel="Agente"
                      isLoading={membersLoading}
                      members={
                        (membersData?.members ?? []) as unknown as MemberRankRow[]
                      }
                      topN={5}
                      dialogTitle="Agentes com chamadas"
                      itemNoun="agentes"
                      emptyMessage="Nenhum agente com chamadas hoje."
                      metrics={[
                        { label: "Total", value: (r) => Number(r.total) },
                        {
                          label: "Atendidas",
                          value: (r) => Number(r.answered),
                        },
                        {
                          label: "Taxa",
                          value: (r) => `${Number(r.answer_rate)}%`,
                        },
                        {
                          label: "TMA",
                          value: (r) => sec2time(Number(r.tma_sec)),
                        },
                      ]}
                    />
                  </section>
                </div>
                <PausesPie projectId={projectId} />
              </div>
              <LocksTable projectId={projectId} />
            </section>
          </Tabs.Content>

          <Tabs.Content value="historic" className="space-y-4 pt-4">
            <div className="flex gap-2">
              {(["7d", "30d", "60d", "90d"] as const).map((v) => (
                <Button
                  key={v}
                  variant={historicTab === v ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => setHistoricTab(v)}
                >
                  {v === "7d"
                    ? "7 dias"
                    : v === "30d"
                      ? "30 dias"
                      : v === "60d"
                        ? "60 dias"
                        : "90 dias"}
                </Button>
              ))}
            </div>
            {historicTab === "7d" && <Historic7d projectId={projectId} />}
            {historicTab === "30d" && (
              <HistoricWeeks projectId={projectId} days={30} />
            )}
            {historicTab === "60d" && (
              <HistoricWeeks projectId={projectId} days={60} />
            )}
            {historicTab === "90d" && (
              <HistoricWeeks projectId={projectId} days={90} />
            )}
          </Tabs.Content>
        </Tabs>
      </div>
    </>
  );
}
