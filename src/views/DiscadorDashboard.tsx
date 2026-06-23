/**
 * DiscadorDashboard — overview global do discador (Escopo B Frente B.1).
 *
 * Visão de "controle de tráfego": 4 KPIs globais no topo + lista compacta das
 * campanhas em operação (ACTIVE/PAUSED) com mini-KPIs por linha. Polling 5s.
 *
 * Quem quer drilldown clica numa campanha → vai pro detalhe (que já tem
 * Visão geral, Mailing, etc.). Este dashboard NÃO substitui o detalhe — é a
 * "primeira coisa que o admin vê" ao abrir o módulo.
 *
 * @module views/DiscadorDashboard
 */

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PhoneOutgoing,
  Users,
  PhoneCall,
  Target,
  ChevronRight,
  AlertCircle,
  Gauge,
  Bot,
  ListChecks,
  Clock,
  Phone,
  CheckCircle2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { DialerHourlyChart } from "@/modules/dialer/dialer-hourly-chart";
import { useDialerDashboard } from "@/hooks/use-dialer-dashboard";
import type {
  DialerDashboard,
  DialerDashboardCampaign,
  CampaignStatus,
  DialerType,
} from "@/types/dialer";

// ── Helpers ──────────────────────────────────────────────────────────────

function formatRelativeAge(iso: string | null): string {
  if (!iso) return "—";
  try {
    const ageMs = Date.now() - new Date(iso).getTime();
    if (ageMs < 0 || !Number.isFinite(ageMs)) return "—";
    const secs = Math.floor(ageMs / 1000);
    if (secs < 60) return `${secs}s atrás`;
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}min atrás`;
    return new Date(iso).toLocaleTimeString("pt-BR");
  } catch {
    return "—";
  }
}

// ── KPI Card ──────────────────────────────────────────────────────────────

interface KpiCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  iconClass?: string;
  loading?: boolean;
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  iconClass,
  loading,
}: KpiCardProps) {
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
          {loading ? (
            <SkeletonBar className="mt-1 h-6 w-16" />
          ) : (
            <p className="mt-0.5 truncate text-2xl font-semibold text-foreground">
              {value}
            </p>
          )}
          {hint && (
            <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Campaign Row ──────────────────────────────────────────────────────────

const CAMPAIGN_STATUS_CLASSES: Record<CampaignStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
  ACTIVE:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  PAUSED:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  FINISHED: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  ARCHIVED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

/** Mapeamento tipo → ícone, rótulo PT-BR e cores sutis de badge. */
const DIALER_TYPE_META: Record<
  DialerType,
  { icon: LucideIcon; label: string; badgeClass: string }
> = {
  PREDICTIVE: {
    icon: Gauge,
    label: "Preditivo",
    badgeClass:
      "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
  },
  AUTOMATIC: {
    icon: PhoneOutgoing,
    label: "Automático",
    badgeClass:
      "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400",
  },
  URA: {
    icon: Bot,
    label: "URA",
    badgeClass:
      "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  },
};

/** Chip de métrica compacto: ícone + valor em destaque + rótulo muted. */
function MetricChip({
  icon: Icon,
  value,
  label,
  valueClass,
}: {
  icon: LucideIcon;
  value: string | number;
  label: string;
  valueClass?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <Icon size={11} className="text-muted-foreground shrink-0" aria-hidden />
      <span className={`font-medium text-foreground ${valueClass ?? ""}`}>
        {value}
      </span>
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}

/** Separador de chips. */
function ChipDot() {
  return <span className="text-muted-foreground/50 select-none">·</span>;
}

/** Chips de métricas adaptados ao tipo do discador. */
function CampaignMetricChips({
  campaign,
}: {
  campaign: DialerDashboardCampaign;
}) {
  const {
    dialer_type,
    live,
    today,
    pending_in_queue,
    attempts_in_progress,
    queue_name,
    ivr_id,
  } = campaign;

  const rate = today.success_rate;
  const hasTabulations = today.tabulated > 0 && rate != null;
  const successValue = hasTabulations
    ? `${today.successful}/${today.tabulated}`
    : "—";
  const successSuffix = hasTabulations ? ` (${rate!.toFixed(1)}%)` : "";
  const successRateClass =
    hasTabulations && rate! >= 50
      ? "text-emerald-600 dark:text-emerald-400"
      : undefined;

  if (dialer_type === "PREDICTIVE") {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <MetricChip icon={Users} value={live.agentsAvailable} label="livres" />
        <ChipDot />
        <MetricChip icon={Clock} value={live.queueWaiting} label="aguardando" />
        <ChipDot />
        <MetricChip
          icon={Phone}
          value={attempts_in_progress}
          label="em curso"
        />
        <ChipDot />
        <MetricChip
          icon={ListChecks}
          value={pending_in_queue}
          label="mailing"
        />
        <ChipDot />
        <MetricChip
          icon={CheckCircle2}
          value={`${successValue}${successSuffix}`}
          label="sucesso hoje"
          valueClass={successRateClass}
        />
      </span>
    );
  }

  if (dialer_type === "AUTOMATIC") {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <MetricChip icon={Users} value={live.agentsAvailable} label="livres" />
        <ChipDot />
        <MetricChip
          icon={Phone}
          value={attempts_in_progress}
          label="em curso"
        />
        <ChipDot />
        <MetricChip
          icon={ListChecks}
          value={pending_in_queue}
          label="mailing"
        />
        <ChipDot />
        <MetricChip
          icon={CheckCircle2}
          value={`${successValue}${successSuffix}`}
          label="sucesso hoje"
          valueClass={successRateClass}
        />
      </span>
    );
  }

  // URA — context "URA #{ivr_id}", sem agentes, sem tabulação de sucesso
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <MetricChip
        icon={Bot}
        value={ivr_id != null ? `URA #${ivr_id}` : "URA"}
        label=""
      />
      <ChipDot />
      <MetricChip icon={Phone} value={attempts_in_progress} label="em curso" />
      <ChipDot />
      <MetricChip icon={ListChecks} value={pending_in_queue} label="mailing" />
      <ChipDot />
      <span className="text-muted-foreground italic">URA não tabula</span>
    </span>
  );
}

/**
 * Bloco full-width de uma campanha em operação: header (ícone + nome clicável +
 * badges + chevron) → chips type-aware → "Discagens por hora (hoje)" a 100%.
 */
function CampaignBlock({ campaign }: { campaign: DialerDashboardCampaign }) {
  const typeMeta =
    DIALER_TYPE_META[campaign.dialer_type] ?? DIALER_TYPE_META.PREDICTIVE;
  const TypeIcon = typeMeta.icon;
  const href = `/dialer/campaigns/${campaign.id}`;

  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      {/* Header */}
      <header className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {/* Type icon in muted circle */}
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted shrink-0 mt-0.5">
            <TypeIcon size={16} className="text-muted-foreground" />
          </div>

          <div className="min-w-0">
            {/* Top line: clickable name + type badge + status badge */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={href}
                className="text-sm font-medium text-foreground truncate hover:text-primary hover:underline underline-offset-2"
              >
                {campaign.name}
              </Link>
              {/* Type badge */}
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${typeMeta.badgeClass}`}
              >
                <TypeIcon size={10} aria-hidden />
                {typeMeta.label}
              </span>
              {/* Status badge */}
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wide ${CAMPAIGN_STATUS_CLASSES[campaign.status]}`}
              >
                {campaign.status === "ACTIVE" ? "Ativa" : "Pausada"}
              </span>
            </div>

            {/* Type-aware metric chips */}
            <div className="mt-1.5">
              <CampaignMetricChips campaign={campaign} />
            </div>
          </div>
        </div>

        {/* Open affordance */}
        <Link
          href={href}
          aria-label={`Abrir campanha ${campaign.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground shrink-0 transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronRight size={16} aria-hidden />
        </Link>
      </header>

      {/* Discagens por hora (hoje) — 100% width */}
      <div className="mt-4">
        <DialerHourlyChart data={campaign.hourly ?? []} />
      </div>
    </section>
  );
}

// ── View ──────────────────────────────────────────────────────────────────

export default function DiscadorDashboard() {
  const router = useRouter();
  const { data, isLoading } = useDialerDashboard();
  const dashboard = data as DialerDashboard | undefined;

  const liveSnapshotOk = dashboard?.global?.snapshotAvailable ?? false;
  const successRateLabel =
    dashboard?.global?.todaySuccessRate != null
      ? `${dashboard.global.todaySuccessRate.toFixed(1)}%`
      : "—";

  return (
    <>
      <PageHeader
        title="Discador"
        actions={
          <ActionBar>
            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push("/dialer/campaigns")}
            >
              Ver todas as campanhas
            </Button>
          </ActionBar>
        }
      />

      <div className="space-y-6">
        {/* Status do polling */}
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Em tempo real
          </h2>
          <p className="text-xs text-muted-foreground">
            {liveSnapshotOk ? (
              <>
                Atualizado{" "}
                <span className="text-foreground font-medium">
                  {formatRelativeAge(dashboard?.global?.lastTickAt ?? null)}
                </span>
                {" · "}polling 5s
              </>
            ) : isLoading ? (
              "Carregando…"
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <AlertCircle size={12} /> Dialer desconectado — só dados do
                banco
              </span>
            )}
          </p>
        </div>

        {/* KPI cards globais */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <KpiCard
            icon={PhoneOutgoing}
            label="Campanhas em operação"
            value={
              dashboard
                ? dashboard.global.campaignsActive +
                  dashboard.global.campaignsPaused
                : 0
            }
            hint={
              dashboard
                ? `${dashboard.global.campaignsActive} ativas · ${dashboard.global.campaignsPaused} pausadas`
                : undefined
            }
            loading={isLoading}
          />
          <KpiCard
            icon={Users}
            label="Agentes disponíveis"
            value={dashboard?.global?.agentsAvailableTotal ?? 0}
            hint="somatório das campanhas em operação"
            iconClass="text-emerald-600 dark:text-emerald-400"
            loading={isLoading}
          />
          <KpiCard
            icon={PhoneCall}
            label="Chamadas em curso"
            value={dashboard?.global?.callsInProgressTotal ?? 0}
            hint="discando ou em atendimento"
            iconClass="text-blue-600 dark:text-blue-400"
            loading={isLoading}
          />
          <KpiCard
            icon={Target}
            label="Sucesso hoje"
            value={successRateLabel}
            hint={
              dashboard?.global?.todayTabulationsTotal
                ? `${dashboard.global.todayTabulationsSuccess} de ${dashboard.global.todayTabulationsTotal} tabulações`
                : "sem tabulações"
            }
            iconClass="text-emerald-600 dark:text-emerald-400"
            loading={isLoading}
          />
        </div>

        {/* Campanhas em operação — um bloco full-width por campanha */}
        <section>
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Campanhas ativas
            </h2>
            {dashboard?.campaigns?.length ? (
              <p className="text-xs text-muted-foreground">
                {dashboard.campaigns.length} ativa(s)
              </p>
            ) : null}
          </div>

          {isLoading && !dashboard ? (
            <div className="space-y-4">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="rounded-xl border bg-card p-5">
                  <SkeletonBar className="h-4 w-1/3" />
                  <SkeletonBar className="h-3 w-2/3 mt-2" />
                  <SkeletonBar className="h-[280px] w-full mt-4" />
                </div>
              ))}
            </div>
          ) : !dashboard?.campaigns?.length ? (
            <EmptyState
              icon={PhoneOutgoing}
              title="Nenhuma campanha ativa"
              description="Ative uma campanha (ou retome uma pausada na Listagem) para começar a discar e monitorar aqui ao vivo."
            />
          ) : (
            <div className="space-y-4">
              {dashboard.campaigns.map((c) => (
                <CampaignBlock key={c.id} campaign={c} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
