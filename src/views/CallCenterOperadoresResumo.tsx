/**
 * Call Center Operadores — Resumo
 *
 * Página de detalhe de um operador (agente). Mostra:
 *  - Cabeçalho com nome/ramal/projeto + status atual (Disponível/Em Pausa)
 *  - KPI cards do dia (chamadas, TMA, tempo logado, ocupação)
 *  - Gráficos: chamadas atendidas vs não-atendidas (BarChart),
 *    pausas produtivas vs improdutivas (PieChart), evolução por hora (AreaChart)
 *  - Tabela "Eventos do Dia" (LOGIN + PAUSAs)
 *  - Aba "Histórico" com sub-abas 7d / 30d / 6m
 *
 * Stack de gráficos: recharts (padrão v2). NÃO usa apexcharts (legado v1).
 *
 * @module views/CallCenterOperadoresResumo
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
  KeyRound,
  Activity,
  PhoneIncoming,
  PhoneOutgoing,
  Coffee,
  User,
  RefreshCw,
  Timer,
  Hourglass,
  Percent,
  Target,
  Zap,
  CheckCircle2,
  TrendingUp,
  Briefcase,
  Lock,
  ShieldAlert,
  Unlock,
  LogOut,
  Play,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Confirm, Dialog } from "@/components/Dialog";
import { UnlockModal } from "@/modules/monitoring/agents/unlock-modal";
import { monitoringApi } from "@/lib/api/monitoring";
import { toast } from "@/lib/toast";
import { Tabs } from "@/components/Tabs";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { DataTable } from "@/components/DataTable";
import { DonutSummary } from "@/components/dashboard/DonutSummary";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { CHART_COLORS } from "@/lib/chart-colors";
import { sec2time } from "@/lib/formatters";
import { dndReasonLabel } from "@/lib/monitoring/dnd-reasons";
import { CallTypeRecordsModal } from "@/modules/call-records/call-type-records-modal";
import type {
  CallTypeVariant,
  CallDisposition,
} from "@/hooks/use-call-type-records";
import {
  useAgentSummaryOverview,
  useAgentSummaryEvents,
  useAgentSummaryHourly,
  useAgentSummaryHistoric7d,
  useAgentSummaryHistoricWeeks,
  useAgentSummaryLocksToday,
  useAgentSummaryHistoricLocks,
  useAgentLiveStatus,
} from "@/hooks/use-call-center-agent-summary";
import type {
  AgentDailyEvent,
  AgentHourlyCall,
  AgentLiveState,
} from "@/types/call-center";

interface Props {
  agentId: string;
}

// ─── helpers ────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<AgentLiveState, string> = {
  DESLOGADO: "Deslogado",
  DISPONIVEL: "Disponível",
  EM_PAUSA: "Em Pausa",
  BLOQUEADO: "Bloqueado",
  EM_LIGACAO: "Em Ligação",
  INDISPONIVEL: "Indisponível",
};

const STATUS_DOT: Record<AgentLiveState, string> = {
  DESLOGADO: "bg-muted-foreground",
  DISPONIVEL: "bg-emerald-500",
  EM_PAUSA: "bg-amber-500",
  BLOQUEADO: "bg-red-500",
  EM_LIGACAO: "bg-blue-500",
  INDISPONIVEL: "bg-muted-foreground",
};

const STATUS_TEXT: Record<AgentLiveState, string> = {
  DESLOGADO: "text-muted-foreground",
  DISPONIVEL: "text-emerald-600 dark:text-emerald-400",
  EM_PAUSA: "text-amber-600 dark:text-amber-400",
  BLOQUEADO: "text-red-600 dark:text-red-400",
  EM_LIGACAO: "text-blue-600 dark:text-blue-400",
  INDISPONIVEL: "text-muted-foreground",
};

/** Tom da caixa "Status atual": escala p/ vermelho no bloqueio, âmbar no atraso. */
function statusBoxClass(status: AgentLiveState, pauseStatus?: string): string {
  if (status === "BLOQUEADO")
    return "border-red-200 bg-red-50 dark:border-red-900/40 dark:bg-red-950/20";
  if (status === "EM_PAUSA" && pauseStatus === "LATE")
    return "border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20";
  return "border bg-muted/40";
}

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  // backend já entrega em timezone local (Y-m-d H:i:s). Pega HH:mm:ss.
  return iso.slice(11, 19);
}

// ─── Padronização visual recharts (espelha dashboard/TemporalCallChart) ─────

/**
 * Estilo canônico do `<Tooltip>` do recharts em todo o sistema. Mantém
 * paridade com `components/dashboard/TemporalCallChart` e `DonutSummary`
 * — popover, sombra discreta, fonte 12. Tokens HSL respeitam tema claro/escuro.
 */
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

/** Props canônicos do XAxis/YAxis (sem axisLine, tick fontSize 11, cor muted). */
const CHART_AXIS_TICK = {
  fontSize: 11,
  style: { fill: "hsl(var(--muted-foreground))" },
};

const CHART_LEGEND_STYLE = {
  fontSize: 12,
  paddingTop: 12,
  color: "hsl(var(--muted-foreground))",
} as const;

/**
 * `<CartesianGrid>` no padrão dashboard — só horizontais, dasharray fino,
 * cor border via token HSL com opacity baixa.
 */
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

// ─── Cabeçalho com status ───────────────────────────────────────────────────

function AgentStatusHeader({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
  const { data: live } = useAgentLiveStatus(agentId);

  const [confirmKind, setConfirmKind] = useState<null | "unpause" | "logout">(
    null,
  );
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const liveKey = `/callcenter/agent/summary/${agentId}/live-status`;

  async function runAction(kind: "unpause" | "logout") {
    setBusy(true);
    try {
      const res =
        kind === "unpause"
          ? await monitoringApi.unpause({ agent_id: agentId })
          : await monitoringApi.logout({ agent_id: agentId });
      if (res.error) {
        toast(res.error, "error");
      } else {
        toast("Ação executada", "success");
        void globalMutate(liveKey);
      }
    } catch {
      toast("Erro ao executar ação", "error");
    } finally {
      setBusy(false);
    }
  }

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

  const status: AgentLiveState = live?.status ?? "DESLOGADO";
  const pause = live?.pause ?? null;
  const isLocked = status === "BLOQUEADO";
  const inPause = status === "EM_PAUSA" || isLocked;
  const canUnlock = isLocked;
  const canUnpause = inPause;
  const canLogout = !!live?.logged && !inPause && status !== "EM_LIGACAO";
  const hasActions = canUnlock || canUnpause || canLogout;

  // DND como ESTADO EFETIVO (não selo paralelo): "Disponível + DND" é
  // contraditório — em DND o agente não recebe chamada. Só esse caso precisa
  // folding; pausa/bloqueio já implicam DND e "em ligação"/"indisponível" já
  // são coerentes. Tom ÂMBAR (atenção, não-livre), nunca vermelho (= Bloqueado).
  const dndActive = !!live?.dnd;
  const dndLabel = live?.dnd_reason
    ? dndReasonLabel(live.dnd_reason, { fallbackToRaw: true })
    : "Em DND";
  const dndFolded = dndActive && status === "DISPONIVEL";

  const statusDot = dndFolded ? "bg-amber-500" : STATUS_DOT[status];
  const statusText = dndFolded
    ? "text-amber-600 dark:text-amber-400"
    : STATUS_TEXT[status];
  const statusLabel = dndFolded ? dndLabel : STATUS_LABEL[status];
  const statusBox = dndFolded
    ? "border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20"
    : statusBoxClass(status, pause?.status);

  const detail = dndFolded
    ? "Logado · ramal livre"
    : pause
      ? `${pause.name ?? "Pausa"} (${pause.is_productive ? "produtiva" : "improdutiva"})` +
        (pause.delay > 0 ? ` • excedido ${sec2time(pause.delay)}` : "")
      : null;

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <User className="text-muted-foreground" size={28} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {data.agent.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="font-mono">Ramal {data.agent.extension}</span>
              <span aria-hidden>•</span>
              <span>Turno {data.agent.shift}</span>
              {data.agent.project_id && (
                <>
                  <span aria-hidden>•</span>
                  <Link
                    href={`/call-center/projects/${data.agent.project_id}/summary`}
                    className="font-medium text-foreground underline-offset-2 outline-none hover:text-primary hover:underline focus-visible:text-primary focus-visible:underline"
                    title="Ver resumo do projeto"
                  >
                    Projeto {data.agent.project_name ?? data.agent.project_id}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          className={`min-w-[17rem] rounded-lg px-5 py-3.5 ${statusBox}`}
        >
          <div className="flex items-center gap-3">
            <span
              className={`inline-block h-3 w-3 shrink-0 rounded-full ${statusDot}`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Status atual
              </p>
              <p
                className={`mt-0 truncate text-base font-semibold leading-tight ${statusText}`}
              >
                {statusLabel}
              </p>
              {detail && (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {detail}
                </p>
              )}
            </div>
          </div>

          {hasActions && (
            <>
              <div className="my-3 h-px bg-border" />
              <div className="flex flex-wrap gap-2">
                {canUnlock && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setUnlockOpen(true)}
                  >
                    <Unlock size={15} /> Desbloquear
                  </Button>
                )}
                {canUnpause && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => setConfirmKind("unpause")}
                  >
                    <Play size={15} /> Tirar de pausa
                  </Button>
                )}
                {canLogout && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => setConfirmKind("logout")}
                  >
                    <LogOut size={15} /> Forçar logout
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {confirmKind && (
        <Confirm
          open={true}
          onClose={() => setConfirmKind(null)}
          onConfirm={() => {
            const kind = confirmKind;
            setConfirmKind(null);
            void runAction(kind);
          }}
          title={
            confirmKind === "unpause"
              ? "Tirar agente da pausa"
              : "Forçar logout do agente"
          }
          message={
            confirmKind === "unpause"
              ? `Encerrar a pausa de ${data.agent.name}?`
              : `Forçar o logout de ${data.agent.name}?`
          }
          confirmText="Confirmar"
          cancelText="Cancelar"
          variant="danger"
        />
      )}

      <UnlockModal
        open={unlockOpen}
        onOpenChange={setUnlockOpen}
        agentId={agentId}
        onUnlocked={() => void globalMutate(liveKey)}
      />
    </div>
  );
}

// ─── KPIs do dia ────────────────────────────────────────────────────────────

/**
 * Seção nomeada de KPIs. Render-only — recebe os 4 cards via children. Aplica
 * o título sublinhado + grid 4 colunas no desktop.
 */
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

/**
 * 4 cards de uma seção em estado de loading. Usado quando cada bloco de
 * KPIs (Chamadas/Tempos/Jornada/Índices) é renderizado individualmente
 * na view reorganizada.
 */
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

function KpiCalls({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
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

function KpiTimes({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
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

function KpiJourney({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
  if (isLoading || !data) return <KpiSectionSkeleton title="Jornada" />;
  return (
    <KpiSection title="Jornada">
      <KpiCard
        icon={KeyRound}
        label="Logado"
        value={sec2time(data.login_sec)}
        hint={
          data.status_now.login_start
            ? `desde ${fmtDateTime(data.status_now.login_start)}`
            : undefined
        }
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

function KpiIndices({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
  if (isLoading || !data) return <KpiSectionSkeleton title="Índices" />;
  const adherenceLabel =
    data.shift_adherence_pct === null
      ? "—"
      : `${data.shift_adherence_pct.toFixed(0)}%`;
  const adherenceHint =
    data.expected_shift_sec > 0
      ? `turno ${sec2time(data.expected_shift_sec)}`
      : "turno não cadastrado";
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
        icon={Target}
        label="Aderência ao Turno"
        value={adherenceLabel}
        hint={adherenceHint}
        iconClass="text-blue-600 dark:text-blue-400"
      />
      <KpiCard
        icon={Briefcase}
        label="Pausa Total"
        value={sec2time(data.pause_total_sec)}
        iconClass="text-slate-600 dark:text-slate-400"
      />
    </KpiSection>
  );
}

// ─── Direção das chamadas (Bar) ─────────────────────────────────────────────

function CallsByDirection({ agentId }: { agentId: string }) {
  const { data } = useAgentSummaryOverview(agentId);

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

// ─── Pausas (Pie) ───────────────────────────────────────────────────────────

/**
 * Pausas do dia — `DonutSummary` catalogado (mesmo da dashboard home).
 * 2 fatias apenas (produtiva/improdutiva), com tempo total no centro.
 * `value` em segundos — tooltip formata via `sec2time` no consumidor (o
 * DonutSummary aceita `formatter` via Tooltip do recharts, mas o catalogado
 * usa default; aqui o `label` já carrega a duração e o tooltip mostra o
 * número em segundos cru — aceitável dado o nome "Pausas").
 */
function PausesPie({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);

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
    <div className="rounded-xl border bg-card p-4 h-full flex flex-col">
      <h3 className="mb-3 font-semibold text-foreground">Pausas do dia</h3>
      {/* Centraliza o donut no espaço vertical restante do card (que é
          esticado por `h-full` para acompanhar a tabela de eventos ao lado). */}
      <div className="flex flex-1 flex-col items-center justify-center">
        {isLoading ? (
          <SkeletonBar className="h-48 w-48 rounded-full" />
        ) : slices.length === 0 ? (
          <EmptyState
            icon={Coffee}
            className="border-none"
            title="Sem pausas registradas"
            description="O operador ainda não teve pausas hoje."
          />
        ) : (
          <DonutSummary
            data={slices}
            height={280}
            innerRadiusPct={62}
            className="w-full"
            centerLabel={
              <div className="text-center">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Total
                </div>
                <div className="text-lg font-semibold tabular-nums text-foreground">
                  {sec2time(totalSec)}
                </div>
              </div>
            }
          />
        )}
      </div>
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

/**
 * Soma o `total_calls` por bucket de hora. O backend devolve `hour` como
 * `YYYY-MM-DD HH:00:00`; extraímos `HH` para casar no merge das 3 direções.
 */
function indexHourly(
  arr: AgentHourlyCall[] | undefined,
): Record<string, number> {
  if (!arr) return {};
  const out: Record<string, number> = {};
  for (const row of arr) {
    const raw = String(row.hour);
    // Aceita "YYYY-MM-DD HH:00:00" (backend) ou "HH" (já normalizado).
    const match = raw.match(/(\d{2}):\d{2}:\d{2}$/);
    const h = match ? match[1] : raw;
    out[h] = (out[h] ?? 0) + (row.total_calls ?? 0);
  }
  return out;
}

function HourlyArea({ agentId }: { agentId: string }) {
  const { data: incoming } = useAgentSummaryHourly(agentId, "incoming");
  const { data: outgoing } = useAgentSummaryHourly(agentId, "outgoing");
  const { data: internal } = useAgentSummaryHourly(agentId, "internal");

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
        // `indexHourly` já entrega `HH` zero-padded ("08", "14"…).
        // Fallback `padStart` cobre o caso de a factory de demo emitir number.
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
              {/* Gradientes finos no padrão dashboard/TemporalCallChart. */}
              <linearGradient id="grad-hr-inbound" x1="0" y1="0" x2="0" y2="1">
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
              <linearGradient id="grad-hr-outbound" x1="0" y1="0" x2="0" y2="1">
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
              <linearGradient id="grad-hr-internal" x1="0" y1="0" x2="0" y2="1">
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
              fill="url(#grad-hr-inbound)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="outgoing"
              name="Originadas"
              stroke={CHART_COLORS.outbound}
              fill="url(#grad-hr-outbound)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="internal"
              name="Internas"
              stroke={CHART_COLORS.total}
              fill="url(#grad-hr-internal)"
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// ─── Eventos do Dia (tabela) ────────────────────────────────────────────────

function eventBadge(e: AgentDailyEvent) {
  if (e.alias === "LOGIN") {
    return <Badge variant="primary">Login</Badge>;
  }
  if (e.type === "PRODUTIVO") {
    return <Badge variant="secondary">Pausa Produtiva</Badge>;
  }
  return <Badge variant="destructive">Pausa Improdutiva</Badge>;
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

function CallsByTypeTable({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
  const byType = data?.calls.by_type;
  const extension = data?.agent.extension ?? "";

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
      {modal && extension && (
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

/** Tipos filtráveis dos eventos (pills do modal "Ver todos"). */
type EventTypeFilter = "login" | "productive" | "unproductive";

/** Categoria filtrável de um evento, derivada de `alias` + `type`. */
function eventCategory(e: AgentDailyEvent): EventTypeFilter {
  if (e.alias === "LOGIN") return "login";
  return e.type === "PRODUTIVO" ? "productive" : "unproductive";
}

/**
 * Corpo da tabela de eventos (header + linhas). Reusado pelo card (6 mais
 * recentes) e pelo modal "Ver todos" (lista completa filtrável) — markup
 * idêntico, só muda o conjunto de linhas.
 */
function EventsRows({
  rows,
  isLoading,
  showType = true,
  showTimes = false,
}: {
  rows: AgentDailyEvent[];
  isLoading?: boolean;
  showType?: boolean;
  showTimes?: boolean;
}) {
  // Colunas variam: o card mostra Tipo (lista mista); o modal troca Tipo por
  // Início/Fim (lista já filtrada por tipo → o tempo do evento é o interesse).
  const skeletonCols = 3 + (showType ? 1 : 0) + (showTimes ? 2 : 0);
  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Nome</DataTable.HeaderCell>
          {showType && <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>}
          {showTimes && <DataTable.HeaderCell>Início</DataTable.HeaderCell>}
          {showTimes && <DataTable.HeaderCell>Fim</DataTable.HeaderCell>}
          <DataTable.HeaderCell align="right">Duração</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                {Array.from({ length: skeletonCols }).map((__, j) => (
                  <DataTable.Cell key={j}>
                    <SkeletonBar className="h-4 w-24" />
                  </DataTable.Cell>
                ))}
              </DataTable.Row>
            ))
          : rows.map((e) => (
              <DataTable.Row key={e.id}>
                <DataTable.Cell>
                  <span className="text-sm font-medium text-foreground">
                    {e.alias === "LOGIN" ? "Login" : (e.pause_name ?? "—")}
                  </span>
                </DataTable.Cell>
                {showType && <DataTable.Cell>{eventBadge(e)}</DataTable.Cell>}
                {showTimes && (
                  <DataTable.Cell>
                    <span className="font-mono text-sm">
                      {fmtDateTime(e.start)}
                    </span>
                  </DataTable.Cell>
                )}
                {showTimes && (
                  <DataTable.Cell>
                    {e.end ? (
                      <span className="font-mono text-sm">
                        {fmtDateTime(e.end)}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </DataTable.Cell>
                )}
                <DataTable.Cell align="right">
                  {e.duration !== null ? (
                    <span className="font-mono text-sm">
                      {sec2time(e.duration)}
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                  )}
                </DataTable.Cell>
                <DataTable.Cell>
                  {e.status === "ABERTO" ? (
                    <Badge variant="primary">Em andamento</Badge>
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      Encerrado
                    </span>
                  )}
                </DataTable.Cell>
              </DataTable.Row>
            ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}

/** Quantos eventos o card mostra antes de oferecer "Ver todos". */
const EVENTS_VISIBLE_LIMIT = 6;

function EventsTable({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryEvents(agentId);
  const rows = useMemo(() => data?.data ?? [], [data]);

  const [showAll, setShowAll] = useState(false);
  const [typeFilter, setTypeFilter] = useState<EventTypeFilter>("login");

  // Backend devolve por `start` ASC; aqui mostramos o mais recente primeiro
  // (o evento "Em andamento" sobe pro topo). Cópia — não mutar o array do SWR.
  const ordered = useMemo(
    () => [...rows].sort((a, b) => b.start.localeCompare(a.start)),
    [rows],
  );

  const visibleRows = ordered.slice(0, EVENTS_VISIBLE_LIMIT);
  const hasMore = ordered.length > EVENTS_VISIBLE_LIMIT;

  // Contagem por categoria para as pills do modal.
  const counts = useMemo(() => {
    const c = { login: 0, productive: 0, unproductive: 0 };
    for (const e of ordered) c[eventCategory(e)]++;
    return c;
  }, [ordered]);

  const filteredRows = useMemo(
    () => ordered.filter((e) => eventCategory(e) === typeFilter),
    [ordered, typeFilter],
  );

  return (
    <div className="rounded-xl border bg-card p-4 h-full">
      <h3 className="mb-3 font-semibold text-foreground">Eventos do dia</h3>
      {!isLoading && rows.length === 0 ? (
        <EmptyState
          className="border-none"
          icon={Coffee}
          title="Sem eventos hoje"
          description="Quando o operador logar ou pausar, os eventos aparecerão aqui."
        />
      ) : (
        <>
          <EventsRows rows={visibleRows} isLoading={isLoading} />
          {hasMore && (
            <div className="mt-3 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAll(true)}
              >
                Ver todos ({ordered.length} eventos)
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog
        open={showAll}
        onOpenChange={(o) => {
          setShowAll(o);
          if (!o) setTypeFilter("login");
        }}
        title="Eventos do dia"
        maxWidth="3xl"
      >
        <div className="flex flex-col gap-3">
          <Tabs
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as EventTypeFilter)}
            variant="pill"
          >
            <Tabs.List className="p-1 h-auto rounded-lg gap-1 w-full justify-start">
              <Tabs.Trigger value="login">Login ({counts.login})</Tabs.Trigger>
              <Tabs.Trigger value="productive">
                Produtivas ({counts.productive})
              </Tabs.Trigger>
              <Tabs.Trigger value="unproductive">
                Improdutivas ({counts.unproductive})
              </Tabs.Trigger>
            </Tabs.List>
          </Tabs>

          <div className="max-h-[60vh] overflow-y-auto">
            {filteredRows.length === 0 ? (
              <EmptyState
                className="border-none"
                icon={Coffee}
                title="Nenhum evento deste tipo"
                description="Não há eventos na categoria selecionada hoje."
              />
            ) : (
              <EventsRows rows={filteredRows} showType={false} showTimes />
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

// ─── Bloqueios do dia ──────────────────────────────────────────────────────

function LocksTable({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryLocksToday(agentId);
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
                    {Array.from({ length: 5 }).map((__, j) => (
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

/** Parse "YYYY-MM-DD" como Date local (não UTC) — evita off-by-one em BRT. */
function parseISODateLocal(iso: string): Date | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** "YYYY-MM-DD" → "DD/MM" (eixo X, compacto). */
function fmtDayShort(iso: string): string {
  const d = parseISODateLocal(iso);
  if (!d) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "YYYY-MM-DD" → "DD/MM/AAAA" (tooltip, completo). */
function fmtDayFull(iso: string): string {
  const d = parseISODateLocal(iso);
  if (!d) return iso;
  return d.toLocaleDateString("pt-BR");
}

/**
 * Linha normalizada de histórico — comum a 7d (dia) e weeks (semana).
 * Mantém ISO em `date` para sort/format cronológico no recharts.
 */
interface HistoricRow {
  date: string;
  /** Quando vier de weeks/{days}: fim da semana, para tooltip "DD/MM – DD/MM". */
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

/** Soma os campos da janela inteira — alimenta os 4 KPIs do topo do histórico. */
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

/** Painel de KPIs agregados do período (4 cards). */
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

/** Painel 2 — Jornada (StackedBar). Decompõe o tempo logado em 4 categorias. */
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

/** Painel 3 — Produtividade (TMA × TMO × % Logado em LineChart triplo). */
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

/** Shell visual compartilhado dos 3 painéis. */
function HistoricChartShell({
  title,
  isLoading,
  isEmpty,
  children,
}: {
  title: string;
  isLoading: boolean;
  isEmpty: boolean;
  /** Mantido na assinatura para uniformizar a API; tooltip vive nos filhos. */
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

/** Normaliza `AgentHistoricDay` para `HistoricRow`. */
function normalizeDay(
  r: import("@/types/call-center").AgentHistoricDay,
): HistoricRow {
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

/** Normaliza `AgentHistoricWeek` para `HistoricRow`. */
function normalizeWeek(
  r: import("@/types/call-center").AgentHistoricWeek,
): HistoricRow {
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

/** Bloco completo do histórico — KPIs + 3 painéis. */
/**
 * Painel de bloqueios do período histórico. 4 KPIs (Total / Tempo bloqueado /
 * Tempo médio / pausa mais frequente) + mini-lista de top 3 pausas.
 */
function HistoricLocksPanel({
  agentId,
  days,
}: {
  agentId: string;
  days: number;
}) {
  const { data, isLoading } = useAgentSummaryHistoricLocks(agentId, days);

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

function HistoricBucket({
  agentId,
  days,
  rows,
  isLoading,
}: {
  agentId: string;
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
      <HistoricLocksPanel agentId={agentId} days={days} />
    </div>
  );
}

function Historic7d({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryHistoric7d(agentId);
  const rows = useMemo(() => (data?.data ?? []).map(normalizeDay), [data]);
  return (
    <HistoricBucket
      agentId={agentId}
      days={7}
      rows={rows}
      isLoading={isLoading}
    />
  );
}

function HistoricWeeks({ agentId, days }: { agentId: string; days: number }) {
  const { data, isLoading } = useAgentSummaryHistoricWeeks(agentId, days);
  const rows = useMemo(() => (data?.data ?? []).map(normalizeWeek), [data]);
  return (
    <HistoricBucket
      agentId={agentId}
      days={days}
      rows={rows}
      isLoading={isLoading}
    />
  );
}

// ─── View principal ─────────────────────────────────────────────────────────

export default function CallCenterOperadoresResumo({ agentId }: Props) {
  const router = useRouter();
  const [historicTab, setHistoricTab] = useState<"7d" | "30d" | "60d" | "90d">(
    "7d",
  );
  const [refreshing, setRefreshing] = useState(false);

  /**
   * Revalida todas as chaves SWR desta view (overview, events, hourly,
   * historic). Match por substring no prefixo da rota — SWR reexecuta
   * o fetcher dessas chaves.
   */
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const prefix = `/callcenter/agent/summary/${agentId}/`;
      await globalMutate(
        (key: unknown) => typeof key === "string" && key.startsWith(prefix),
      );
    } finally {
      // tiny delay para o ícone "respirar" visualmente quando a request
      // retorna instantânea (cache fresco)
      setTimeout(() => setRefreshing(false), 400);
    }
  }, [agentId]);

  return (
    <>
      <PageHeader
        title="Resumo do operador"
        onBack={() => router.push("/call-center/agents")}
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
        <AgentStatusHeader agentId={agentId} />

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
            {/* Índices — leitura executiva do dia, sempre visíveis no topo. */}
            <KpiIndices agentId={agentId} />

            {/* Bloco Chamadas */}
            <section className="space-y-4">
              <KpiCalls agentId={agentId} />
              <HourlyArea agentId={agentId} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <CallsByDirection agentId={agentId} />
                <CallsByTypeTable agentId={agentId} />
              </div>
              <KpiTimes agentId={agentId} />
            </section>

            {/* Bloco Eventos */}
            <section className="space-y-4">
              <KpiJourney agentId={agentId} />
              {/* Grid 3 colunas no desktop: tabela ocupa 2, donut compacto 1. */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <EventsTable agentId={agentId} />
                </div>
                <PausesPie agentId={agentId} />
              </div>
              <LocksTable agentId={agentId} />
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
            {historicTab === "7d" && <Historic7d agentId={agentId} />}
            {historicTab === "30d" && (
              <HistoricWeeks agentId={agentId} days={30} />
            )}
            {historicTab === "60d" && (
              <HistoricWeeks agentId={agentId} days={60} />
            )}
            {historicTab === "90d" && (
              <HistoricWeeks agentId={agentId} days={90} />
            )}
          </Tabs.Content>
        </Tabs>
      </div>
    </>
  );
}
