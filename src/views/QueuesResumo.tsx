/**
 * QueuesResumo — Resumo da Fila
 *
 * Página de detalhe de uma FILA do EzCall. View bespoke (fluxo de fila):
 *  - Cabeçalho ao vivo com nome da fila e status de membros/aguardando
 *  - KPIs do dia: Volume (recebidas/atendidas/abandonadas/taxa de abandono)
 *  - KPIs de Nível de Serviço & Tempos (SLA%, TMA, espera, abandono médio)
 *  - Gráfico de distribuição por faixas de espera (BarChart)
 *  - Chamadas por hora (BarChart com 3 séries)
 *  - "Aguardando agora" (DataTable ao vivo)
 *  - Ranking de membros (MembersRankingTable)
 *  - Aba Histórico 7d / 30d / 60d / 90d (Volume + SLA %)
 *
 * Stack de gráficos: recharts (padrão v2).
 *
 * @module views/QueuesResumo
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
  LineChart,
  Line,
} from "recharts";
import {
  Phone,
  PhoneCall,
  PhoneMissed,
  Clock,
  Activity,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Timer,
  Hourglass,
  CheckCircle2,
  Users,
  Megaphone,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Tabs } from "@/components/Tabs";
import { Button } from "@/components/Button";
import {
  EmptyState,
  MembersRankingTable,
  StatCard,
  WaitingCallsSection,
} from "@/modules/common";
import type { MemberRankRow, WaitingCallEntry } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { CHART_COLORS } from "@/lib/chart-colors";
import { sec2time } from "@/lib/formatters";
import {
  useQueueSummaryOverview,
  useQueueSummaryLive,
  useQueueSummaryMembers,
  useQueueSummaryHourly,
  useQueueSummaryHistoric7d,
  useQueueSummaryHistoricWeeks,
} from "@/hooks/use-queue-summary";
import type {
  QueueSlaDistributionBands,
  QueueHistoricRow,
} from "@/types/queues";

interface Props {
  queueExtension: string;
}

// ─── Padronização visual recharts ────────────────────────────────────────────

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

// ─── KPI card ────────────────────────────────────────────────────────────────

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

// ─── KpiSection ──────────────────────────────────────────────────────────────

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

// ─── 2a: Cabeçalho da fila (nome + status ao vivo) ───────────────────────────

function QueueStatusHeader({ queueExtension }: { queueExtension: string }) {
  const { data: overview, isLoading } = useQueueSummaryOverview(queueExtension);

  if (isLoading || !overview) {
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

  const { queue, status_now } = overview;

  // Filas de campanha de discador são sintéticas (`9000*`), geridas pela
  // campanha. O endpoint de overview não devolve `is_dialer`, então detectamos
  // pelo prefixo — mesma regra usada em `sla-table.tsx`.
  const isDialerQueue = queue.extension?.startsWith("9000") ?? false;

  const miniStats = [
    {
      label: "Aguardando",
      value: status_now.waiting,
      color: "text-amber-600 dark:text-amber-400",
      dot: "bg-amber-500",
    },
    {
      label: "Membros",
      value: status_now.members_total,
      color: "text-foreground",
      dot: "bg-slate-400",
    },
    {
      label: "Disponíveis",
      value: status_now.members_available,
      color: "text-emerald-600 dark:text-emerald-400",
      dot: "bg-emerald-500",
    },
    {
      label: "Em pausa",
      value: status_now.members_on_pause,
      color: "text-blue-600 dark:text-blue-400",
      dot: "bg-blue-500",
    },
    {
      label: "Em ligação",
      value: status_now.members_in_call,
      color: "text-violet-600 dark:text-violet-400",
      dot: "bg-violet-500",
    },
  ];

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full bg-muted"
            title={isDialerQueue ? "Fila de campanha de discador" : undefined}
          >
            {isDialerQueue ? (
              <Megaphone
                className="text-muted-foreground"
                size={28}
                aria-label="Fila de campanha de discador"
              />
            ) : (
              <Users className="text-muted-foreground" size={28} />
            )}
          </div>
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {queue.name ?? `Fila ${queue.extension}`}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>Fila {queue.extension}</span>
              <span>•</span>
              <span>
                {queue.members_count} membro
                {queue.members_count !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {miniStats.map((s) => (
            <StatCard
              key={s.label}
              label={s.label}
              value={s.value}
              dotClass={s.dot}
              valueClass={s.color}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── 2b: KPIs de Volume ───────────────────────────────────────────────────────

function KpiVolume({ queueExtension }: { queueExtension: string }) {
  const { data, isLoading } = useQueueSummaryOverview(queueExtension);
  if (isLoading || !data) return <KpiSectionSkeleton title="Volume" />;
  return (
    <KpiSection title="Volume">
      <KpiCard
        icon={Phone}
        label="Recebidas"
        value={data.offered}
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={PhoneCall}
        label="Atendidas"
        value={data.answered}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={PhoneMissed}
        label="Abandonadas"
        value={data.abandoned}
        iconClass="text-rose-600 dark:text-rose-400"
      />
      <KpiCard
        icon={Activity}
        label="Taxa de abandono"
        value={`${Number(data.abandonment_rate).toFixed(1)}%`}
        iconClass="text-amber-600 dark:text-amber-400"
      />
    </KpiSection>
  );
}

// ─── 2c: KPIs de Nível de Serviço & Tempos ────────────────────────────────────

function KpiSla({ queueExtension }: { queueExtension: string }) {
  const { data, isLoading } = useQueueSummaryOverview(queueExtension);
  if (isLoading || !data)
    return <KpiSectionSkeleton title="Nível de Serviço & Tempos" />;
  return (
    <KpiSection title="Nível de Serviço & Tempos">
      <KpiCard
        icon={ShieldCheck}
        label="SLA"
        value={`${Number(data.sla.service_level_pct).toFixed(1)}%`}
        hint={`atendidas em ≤${data.sla.threshold_sec}s`}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={Timer}
        label="TMA"
        value={sec2time(data.tma_sec)}
        hint="Tempo médio de atendimento"
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={Clock}
        label="Espera média"
        value={sec2time(data.avg_wait_sec)}
        hint="Tempo médio na fila"
        iconClass="text-violet-600 dark:text-violet-400"
      />
      <KpiCard
        icon={Hourglass}
        label="Abandono médio"
        value={sec2time(data.avg_abandon_sec)}
        hint="Espera até abandonar"
        iconClass="text-amber-600 dark:text-amber-400"
      />
    </KpiSection>
  );
}

// ─── 2d: Distribuição de atendimento por faixas (BarChart) ───────────────────

const BANDS: { key: keyof QueueSlaDistributionBands; label: string }[] = [
  { key: "upto_10", label: "≤10s" },
  { key: "upto_20", label: "≤20s" },
  { key: "upto_30", label: "≤30s" },
  { key: "upto_40", label: "≤40s" },
  { key: "upto_50", label: "≤50s" },
  { key: "upto_60", label: "≤60s" },
  { key: "above_60", label: ">60s" },
];

function DistributionChart({ queueExtension }: { queueExtension: string }) {
  const { data: overview, isLoading } = useQueueSummaryOverview(queueExtension);

  const distData = useMemo(() => {
    if (!overview) return [];
    return BANDS.map((b) => ({
      faixa: b.label,
      Atendidas: Number(overview.distribution.answered[b.key] ?? 0),
      Abandonadas: Number(overview.distribution.abandoned[b.key] ?? 0),
    }));
  }, [overview]);

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold text-foreground">
        Distribuição de atendimento
      </h3>
      {isLoading ? (
        <SkeletonBar className="h-56 w-full" />
      ) : !overview || overview.offered === 0 ? (
        <EmptyState
          icon={Phone}
          className="border-none"
          title="Sem chamadas hoje"
          description="A distribuição aparecerá quando houver chamadas no dia."
        />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart
            data={distData}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid {...CHART_GRID} />
            <XAxis
              dataKey="faixa"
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
              dataKey="Abandonadas"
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

// ─── 2e: Chamadas por hora (BarChart 3 séries) ────────────────────────────────

function HourlyChart({ queueExtension }: { queueExtension: string }) {
  const { data: hourly, isLoading } = useQueueSummaryHourly(queueExtension);

  const rows = useMemo(() => {
    if (!hourly) return [];
    return hourly.map((p) => {
      const raw = String(p.hour);
      // Aceita "YYYY-MM-DD HH:00:00", "HH:mm:ss" ou apenas "HH".
      // Âncora no FIM (`$`) p/ pegar o HH do horário — sem isso o `^\d{2}`
      // capturaria os 2 primeiros dígitos do ANO (ex.: "2026" → "20:00").
      const match = raw.match(/(\d{2}):\d{2}:\d{2}$/);
      const h = match ? match[1] : raw;
      return {
        hour: `${String(h).padStart(2, "0")}:00`,
        Recebidas: Number(p.offered),
        Atendidas: Number(p.answered),
        Abandonadas: Number(p.abandoned),
      };
    });
  }, [hourly]);

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold text-foreground">Chamadas por hora</h3>
      {isLoading ? (
        <SkeletonBar className="h-56 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={PhoneIncoming}
          className="border-none"
          title="Sem chamadas hoje"
          description="O gráfico aparecerá quando houver atividade no dia."
        />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart
            data={rows}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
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
            <Bar
              dataKey="Recebidas"
              fill={CHART_COLORS.inbound}
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="Atendidas"
              fill={CHART_COLORS.answered_strong}
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="Abandonadas"
              fill={CHART_COLORS.attention}
              radius={[0, 0, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// ─── 2f: Aguardando agora (DataTable ao vivo) ─────────────────────────────────

function WaitingNow({ queueExtension }: { queueExtension: string }) {
  const { data: live, isLoading } = useQueueSummaryLive(queueExtension);

  // Estrutura espelha o painel de Monitoramento de Filas (timer ao vivo + alerta
  // de espera longa), mas via REST (refresh ~10s). Ver `WaitingCallsSection`.
  const entries: WaitingCallEntry[] = (live?.entries ?? []).map((e, i) => ({
    position: Number(e.position ?? i + 1),
    callerId: e.calleridname || e.calleridnum || "—",
    waitSeconds: Number(e.wait ?? 0),
  }));

  return (
    <WaitingCallsSection
      title="Aguardando agora"
      entries={entries}
      isLoading={isLoading}
    />
  );
}

// ─── Helpers histórico ────────────────────────────────────────────────────────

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

interface HistoricNorm {
  date: string;
  weekEnd?: string;
  offered: number;
  answered: number;
  abandoned: number;
  sla: number;
}

function normalizeHistoricRow(
  r: QueueHistoricRow,
  isWeek?: boolean,
): HistoricNorm {
  return {
    date: isWeek
      ? (r.week_start_date ?? r.period_date ?? "")
      : (r.period_date ?? ""),
    weekEnd: isWeek ? r.week_end_date : undefined,
    offered: Number(r.offered) || 0,
    answered: Number(r.answered) || 0,
    abandoned: Number(r.abandoned) || 0,
    sla: Number(r.service_level_pct) || 0,
  };
}

function makeTooltipLabelFormatter(rows: HistoricNorm[]) {
  return (label: string) => {
    const row = rows.find((r) => r.date === label);
    if (row?.weekEnd)
      return `${fmtDayFull(label)} – ${fmtDayFull(row.weekEnd)}`;
    return fmtDayFull(label);
  };
}

// ─── Aba Histórico ────────────────────────────────────────────────────────────

function HistoricChartShell({
  title,
  isLoading,
  isEmpty,
  children,
}: {
  title: string;
  isLoading: boolean;
  isEmpty: boolean;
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

function HistoricBucket({
  rows,
  isLoading,
}: {
  rows: HistoricNorm[];
  isLoading: boolean;
}) {
  // KPIs agregados
  let offeredSum = 0;
  let answeredSum = 0;
  let abandonedSum = 0;
  let slaSum = 0;
  for (const r of rows) {
    offeredSum += r.offered;
    answeredSum += r.answered;
    abandonedSum += r.abandoned;
    slaSum += r.sla;
  }
  const slaAvg = rows.length > 0 ? slaSum / rows.length : 0;

  const volumeData = rows.map((r) => ({
    date: r.date,
    Recebidas: r.offered,
    Atendidas: r.answered,
    Abandonadas: r.abandoned,
  }));

  const slaData = rows.map((r) => ({
    date: r.date,
    "SLA (%)": r.sla,
  }));

  const tooltipLabelFormatter = makeTooltipLabelFormatter(rows);

  return (
    <div className="space-y-4">
      {/* KPIs agregados */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          icon={Phone}
          label="Recebidas (total)"
          value={offeredSum}
          iconClass="text-blue-600 dark:text-blue-400"
        />
        <KpiCard
          icon={PhoneCall}
          label="Atendidas (total)"
          value={answeredSum}
          iconClass="text-emerald-600 dark:text-emerald-400"
        />
        <KpiCard
          icon={PhoneMissed}
          label="Abandonadas (total)"
          value={abandonedSum}
          iconClass="text-rose-600 dark:text-rose-400"
        />
        <KpiCard
          icon={ShieldCheck}
          label="SLA médio"
          value={`${slaAvg.toFixed(1)}%`}
          hint="Média de nível de serviço"
          iconClass="text-emerald-600 dark:text-emerald-400"
        />
      </div>

      {/* LineChart Volume */}
      <HistoricChartShell
        title="Volume de chamadas"
        isLoading={isLoading}
        isEmpty={volumeData.length === 0}
      >
        <LineChart
          data={volumeData}
          margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
        >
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
            labelFormatter={tooltipLabelFormatter}
          />
          <Legend
            wrapperStyle={CHART_LEGEND_STYLE}
            iconType="circle"
            iconSize={8}
          />
          <Line
            type="monotone"
            dataKey="Recebidas"
            stroke={CHART_COLORS.inbound}
            strokeWidth={1.5}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="Atendidas"
            stroke={CHART_COLORS.answered_strong}
            strokeWidth={1.5}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="Abandonadas"
            stroke={CHART_COLORS.attention}
            strokeWidth={1.5}
            dot={{ r: 3 }}
          />
        </LineChart>
      </HistoricChartShell>

      {/* LineChart SLA */}
      <HistoricChartShell
        title="Nível de Serviço (%)"
        isLoading={isLoading}
        isEmpty={slaData.length === 0}
      >
        <LineChart
          data={slaData}
          margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
        >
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
            width={40}
            tickFormatter={(v: number) => `${v}%`}
            domain={[0, 100]}
          />
          <Tooltip
            {...CHART_TOOLTIP_PROPS}
            labelFormatter={tooltipLabelFormatter}
            formatter={(v: number) => `${Number(v).toFixed(1)}%`}
          />
          <Legend
            wrapperStyle={CHART_LEGEND_STYLE}
            iconType="circle"
            iconSize={8}
          />
          <Line
            type="monotone"
            dataKey="SLA (%)"
            stroke={CHART_COLORS.inbound}
            strokeWidth={1.5}
            dot={{ r: 3 }}
          />
        </LineChart>
      </HistoricChartShell>
    </div>
  );
}

function Historic7d({ queueExtension }: { queueExtension: string }) {
  const { data, isLoading } = useQueueSummaryHistoric7d(queueExtension);
  const rows = useMemo(
    () => (data?.data ?? []).map((r) => normalizeHistoricRow(r, false)),
    [data],
  );
  return <HistoricBucket rows={rows} isLoading={isLoading} />;
}

function HistoricWeeks({
  queueExtension,
  days,
}: {
  queueExtension: string;
  days: number;
}) {
  const { data, isLoading } = useQueueSummaryHistoricWeeks(
    queueExtension,
    days,
  );
  const rows = useMemo(
    () => (data?.data ?? []).map((r) => normalizeHistoricRow(r, true)),
    [data],
  );
  return <HistoricBucket rows={rows} isLoading={isLoading} />;
}

// ─── View principal ───────────────────────────────────────────────────────────

export default function QueuesResumo({ queueExtension }: Props) {
  const router = useRouter();
  const [historicTab, setHistoricTab] = useState<"7d" | "30d" | "60d" | "90d">(
    "7d",
  );
  const [refreshing, setRefreshing] = useState(false);

  const { data: membersData, isLoading: membersLoading } =
    useQueueSummaryMembers(queueExtension);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const prefix = `/queues/${queueExtension}/summary/`;
      await globalMutate(
        (key: unknown) => typeof key === "string" && key.startsWith(prefix),
      );
    } finally {
      setTimeout(() => setRefreshing(false), 400);
    }
  }, [queueExtension]);

  return (
    <>
      <PageHeader
        title="Resumo da fila"
        onBack={() => router.push("/queues")}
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
        <QueueStatusHeader queueExtension={queueExtension} />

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
            {/* 2b: Volume */}
            <KpiVolume queueExtension={queueExtension} />

            {/* 2c: SLA & Tempos */}
            <KpiSla queueExtension={queueExtension} />

            {/* 2d: Distribuição */}
            <DistributionChart queueExtension={queueExtension} />

            {/* 2e: Chamadas por hora */}
            <HourlyChart queueExtension={queueExtension} />

            {/* 2f: Aguardando agora */}
            <WaitingNow queueExtension={queueExtension} />

            {/* 2g: Membros — produção (quem atendeu hoje), top 5 + Ver todos */}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Membros com chamadas
              </h2>
              <MembersRankingTable
                identityLabel="Membro"
                isLoading={membersLoading}
                members={
                  (membersData?.members ?? []) as unknown as MemberRankRow[]
                }
                topN={5}
                dialogTitle="Membros com chamadas"
                itemNoun="membros"
                emptyMessage="Nenhum membro atendeu chamadas hoje."
                metrics={[
                  { label: "Atendidas", value: (r) => Number(r.answered) },
                  { label: "TMA", value: (r) => sec2time(Number(r.tma_sec)) },
                ]}
              />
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
            {historicTab === "7d" && (
              <Historic7d queueExtension={queueExtension} />
            )}
            {historicTab === "30d" && (
              <HistoricWeeks queueExtension={queueExtension} days={30} />
            )}
            {historicTab === "60d" && (
              <HistoricWeeks queueExtension={queueExtension} days={60} />
            )}
            {historicTab === "90d" && (
              <HistoricWeeks queueExtension={queueExtension} days={90} />
            )}
          </Tabs.Content>
        </Tabs>
      </div>
    </>
  );
}
