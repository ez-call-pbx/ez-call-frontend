/**
 * PBX Ramais — Resumo
 *
 * Página de detalhe de um RAMAL do PABX. Espelho enxuto do Resumo do Operador,
 * só com dados de chamada (o ramal não tem login/pausa/jornada):
 *  - Cabeçalho com nome/ramal/departamento + estado do dispositivo (device state)
 *  - KPI cards do dia (chamadas + tempos de atendimento)
 *  - Gráficos: chamadas por direção (BarChart), evolução por hora (AreaChart)
 *  - Mini-tabela "Por tipo de chamada"
 *  - Aba "Histórico" 7d / 30d / 60d / 90d (Volume + TMA — só-chamada)
 *
 * Status atual = device state via AMI (NOT_INUSE/INUSE/UNAVAILABLE/UNKNOWN),
 * NÃO status de agente. Sem seções Jornada/Eventos/Bloqueios.
 *
 * Stack de gráficos: recharts (padrão v2).
 *
 * @module views/PbxRamaisResumo
 */

"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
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
  Activity,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Timer,
  Hourglass,
  CheckCircle2,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Tabs } from "@/components/Tabs";
import { Button } from "@/components/Button";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { CHART_COLORS } from "@/lib/chart-colors";
import { sec2time } from "@/lib/formatters";
import {
  useExtensionSummaryOverview,
  useExtensionSummaryHourly,
  useExtensionSummaryHistoric7d,
  useExtensionSummaryHistoricWeeks,
} from "@/hooks/use-pbx-extension-summary";
import type {
  ExtensionDeviceState,
  ExtensionHourlyCall,
  ExtensionHistoricDay,
  ExtensionHistoricWeek,
} from "@/types/pbx";
import { CallTypeRecordsModal } from "@/modules/call-records/call-type-records-modal";
import type {
  CallTypeVariant,
  CallDisposition,
} from "@/hooks/use-call-type-records";

interface Props {
  extension: string;
}

// ─── helpers ────────────────────────────────────────────────────────────────

const DEVICE_STATE_LABEL: Record<ExtensionDeviceState, string> = {
  NOT_INUSE: "Disponível",
  INUSE: "Em uso",
  UNAVAILABLE: "Indisponível",
  UNKNOWN: "Desconhecido",
};

const DEVICE_STATE_DOT: Record<ExtensionDeviceState, string> = {
  NOT_INUSE: "bg-emerald-500",
  INUSE: "bg-blue-500",
  UNAVAILABLE: "bg-muted-foreground",
  UNKNOWN: "bg-muted-foreground",
};

const DEVICE_STATE_TEXT: Record<ExtensionDeviceState, string> = {
  NOT_INUSE: "text-emerald-600 dark:text-emerald-400",
  INUSE: "text-blue-600 dark:text-blue-400",
  UNAVAILABLE: "text-muted-foreground",
  UNKNOWN: "text-muted-foreground",
};

function normalizeDeviceState(s: string | undefined): ExtensionDeviceState {
  if (s === "NOT_INUSE" || s === "INUSE" || s === "UNAVAILABLE") return s;
  return "UNKNOWN";
}

// ─── Padronização visual recharts (espelha o resumo do operador) ────────────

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

// ─── Cabeçalho com device state ──────────────────────────────────────────────

function ExtensionStatusHeader({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryOverview(extension);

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

  const deviceState = normalizeDeviceState(data.status_now.device_state);

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Phone className="text-muted-foreground" size={28} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {data.extension.name ?? `Ramal ${data.extension.extension}`}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="font-mono">Ramal {data.extension.extension}</span>
              <span aria-hidden>•</span>
              {data.extension.department_id ? (
                <Link
                  href={`/pbx/departments/${data.extension.department_id}/summary`}
                  className="font-medium text-foreground underline-offset-2 outline-none hover:text-primary hover:underline focus-visible:text-primary focus-visible:underline"
                  title="Ver resumo do departamento"
                >
                  Depto {data.extension.department_name ?? data.extension.department_id}
                </Link>
              ) : (
                <span>Depto {data.extension.department_name ?? "—"}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex min-w-[15rem] items-center gap-3 rounded-lg border bg-muted/40 px-5 py-3.5">
          <span
            className={`inline-block h-3 w-3 shrink-0 rounded-full ${DEVICE_STATE_DOT[deviceState]}`}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Estado do dispositivo
            </p>
            <p
              className={`truncate text-base font-semibold leading-tight mt-0 ${DEVICE_STATE_TEXT[deviceState]}`}
            >
              {DEVICE_STATE_LABEL[deviceState]}
            </p>
          </div>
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

function KpiCalls({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryOverview(extension);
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

function KpiTimes({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryOverview(extension);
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
        icon={Clock}
        label="Falado"
        value={sec2time(data.calls.billsec_sum)}
        hint="Tempo em conversação"
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={Hourglass}
        label="Esperando"
        value={sec2time(data.calls.ringing_sec)}
        hint="Tempo em ring"
        iconClass="text-slate-600 dark:text-slate-400"
      />
      <KpiCard
        icon={Activity}
        label="Duração total"
        value={sec2time(data.calls.duration_sec)}
        hint="Wall-clock das chamadas"
        iconClass="text-violet-600 dark:text-violet-400"
      />
    </KpiSection>
  );
}

// ─── Direção das chamadas (Bar) ─────────────────────────────────────────────

function CallsByDirection({ extension }: { extension: string }) {
  const { data } = useExtensionSummaryOverview(extension);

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

// ─── Chamadas por hora (Area) ───────────────────────────────────────────────

interface HourPoint {
  hour: string;
  incoming: number;
  outgoing: number;
  internal: number;
}

function indexHourly(
  arr: ExtensionHourlyCall[] | undefined,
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

function HourlyArea({ extension }: { extension: string }) {
  const { data: incoming } = useExtensionSummaryHourly(extension, "incoming");
  const { data: outgoing } = useExtensionSummaryHourly(extension, "outgoing");
  const { data: internal } = useExtensionSummaryHourly(extension, "internal");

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
              <linearGradient id="grad-ext-hr-inbound" x1="0" y1="0" x2="0" y2="1">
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
              <linearGradient id="grad-ext-hr-outbound" x1="0" y1="0" x2="0" y2="1">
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
              <linearGradient id="grad-ext-hr-internal" x1="0" y1="0" x2="0" y2="1">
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
              fill="url(#grad-ext-hr-inbound)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="outgoing"
              name="Originadas"
              stroke={CHART_COLORS.outbound}
              fill="url(#grad-ext-hr-outbound)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="internal"
              name="Internas"
              stroke={CHART_COLORS.total}
              fill="url(#grad-ext-hr-internal)"
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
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

function CallsByTypeTable({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryOverview(extension);
  const byType = data?.calls.by_type;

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
          scope={{ kind: "extension", extension }}
          scopeLabel={`Ramal ${extension}`}
          date={data?.date ?? ""}
          disposition={modal.disposition}
        />
      )}
    </div>
  );
}

// ─── Histórico (só-chamada) ──────────────────────────────────────────────────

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

/** Linha normalizada de histórico — só-chamada (sem login/pausa/ocupação). */
interface HistoricRow {
  date: string;
  weekEnd?: string;
  total: number;
  answered: number;
  notAnswered: number;
  durationSec: number;
  ringingSec: number;
  billsecSec: number;
  tmaSec: number;
}

function makeTooltipLabelFormatter(rows: HistoricRow[]) {
  return (label: string) => {
    const row = rows.find((r) => r.date === label);
    if (row?.weekEnd)
      return `${fmtDayFull(label)} – ${fmtDayFull(row.weekEnd)}`;
    return fmtDayFull(label);
  };
}

function normalizeDay(r: ExtensionHistoricDay): HistoricRow {
  const total = Number(r.call_total_sum) || 0;
  const answered = Number(r.call_answered_sum) || 0;
  return {
    date: r.period_date,
    total,
    answered,
    notAnswered: Math.max(0, total - answered),
    durationSec: Number(r.duration_sum) || 0,
    ringingSec: Number(r.ringing_sum) || 0,
    billsecSec: Number(r.billsec_sum) || 0,
    tmaSec: Number(r.tma) || 0,
  };
}

function normalizeWeek(r: ExtensionHistoricWeek): HistoricRow {
  const total = Number(r.call_total_sum) || 0;
  const answered = Number(r.call_answered_sum) || 0;
  return {
    date: r.week_start_date,
    weekEnd: r.week_end_date,
    total,
    answered,
    notAnswered: Math.max(0, total - answered),
    durationSec: Number(r.duration_sum) || 0,
    ringingSec: Number(r.ringing_sum) || 0,
    billsecSec: Number(r.billsec_sum) || 0,
    tmaSec: Number(r.tma) || 0,
  };
}

function aggregateHistoric(rows: HistoricRow[]) {
  let total = 0;
  let answered = 0;
  let billsecSec = 0;
  for (const r of rows) {
    total += r.total;
    answered += r.answered;
    billsecSec += r.billsecSec;
  }
  return {
    total,
    answered,
    billsecSec,
    tmaSec: answered > 0 ? Math.round(billsecSec / answered) : 0,
    answerRate: total > 0 ? Math.round((answered * 100) / total) : 0,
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
        icon={CheckCircle2}
        label="Taxa de atendimento"
        value={`${agg.answerRate}%`}
        hint="atendidas / total"
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={Timer}
        label="TMA médio"
        value={sec2time(agg.tmaSec)}
        iconClass="text-emerald-600 dark:text-emerald-400"
      />
      <KpiCard
        icon={Clock}
        label="Tempo falado"
        value={sec2time(agg.billsecSec)}
        hint="soma do período"
        iconClass="text-blue-600 dark:text-blue-400"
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

/** Painel 1 — Volume de chamadas (LineChart). */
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

/** Painel 2 — TMA ao longo do tempo (LineChart). Substitui "Produtividade". */
function HistoricTmaPanel({
  rows,
  isLoading,
}: {
  rows: HistoricRow[];
  isLoading: boolean;
}) {
  const data = rows.map((r) => ({ date: r.date, TMA: r.tmaSec }));
  return (
    <HistoricChartShell
      title="Tempo médio de atendimento (TMA)"
      isLoading={isLoading}
      isEmpty={data.length === 0}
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
        <Line
          type="monotone"
          dataKey="TMA"
          stroke={CHART_COLORS.answered}
          strokeWidth={1.5}
          dot={{ r: 3 }}
        />
      </LineChart>
    </HistoricChartShell>
  );
}

function HistoricBucket({
  rows,
  isLoading,
}: {
  rows: HistoricRow[];
  isLoading: boolean;
}) {
  return (
    <div className="space-y-4">
      <HistoricKpis rows={rows} />
      <HistoricVolumePanel rows={rows} isLoading={isLoading} />
      <HistoricTmaPanel rows={rows} isLoading={isLoading} />
    </div>
  );
}

function Historic7d({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryHistoric7d(extension);
  const rows = useMemo(() => (data?.data ?? []).map(normalizeDay), [data]);
  return <HistoricBucket rows={rows} isLoading={isLoading} />;
}

function HistoricWeeks({
  extension,
  days,
}: {
  extension: string;
  days: number;
}) {
  const { data, isLoading } = useExtensionSummaryHistoricWeeks(extension, days);
  const rows = useMemo(() => (data?.data ?? []).map(normalizeWeek), [data]);
  return <HistoricBucket rows={rows} isLoading={isLoading} />;
}

// ─── View principal ─────────────────────────────────────────────────────────

export default function PbxRamaisResumo({ extension }: Props) {
  const router = useRouter();
  const [historicTab, setHistoricTab] = useState<"7d" | "30d" | "60d" | "90d">(
    "7d",
  );
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const prefix = `/pbx/extensions/${extension}/summary/`;
      await globalMutate(
        (key: unknown) => typeof key === "string" && key.startsWith(prefix),
      );
    } finally {
      setTimeout(() => setRefreshing(false), 400);
    }
  }, [extension]);

  return (
    <>
      <PageHeader
        title="Resumo do ramal"
        onBack={() => router.push("/pbx/extensions")}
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
        <ExtensionStatusHeader extension={extension} />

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
            <section className="space-y-4">
              <KpiCalls extension={extension} />
              <HourlyArea extension={extension} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <CallsByDirection extension={extension} />
                <CallsByTypeTable extension={extension} />
              </div>
              <KpiTimes extension={extension} />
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
            {historicTab === "7d" && <Historic7d extension={extension} />}
            {historicTab === "30d" && (
              <HistoricWeeks extension={extension} days={30} />
            )}
            {historicTab === "60d" && (
              <HistoricWeeks extension={extension} days={60} />
            )}
            {historicTab === "90d" && (
              <HistoricWeeks extension={extension} days={90} />
            )}
          </Tabs.Content>
        </Tabs>
      </div>
    </>
  );
}
