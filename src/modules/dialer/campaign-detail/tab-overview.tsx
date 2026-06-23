/**
 * TabOverview — Aba "Visão geral" do detalhe da campanha.
 *
 * Mostra KPIs derivados (contadores dos sub-recursos já implementados) + bloco
 * de configurações de pacing (read-only com botão para editar via Dialog).
 *
 * KPIs ao vivo do dialer (leads na fila, sucesso hoje, taxa de esgotamento)
 * dependem de endpoint `GET /dialer/campaigns/{id}/overview` que ainda NÃO
 * existe no backend — mostrados como "Em breve" para deixar o gap explícito.
 *
 * @module modules/dialer/campaign-detail/tab-overview
 */

"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Headphones,
  ListChecks,
  FormInput,
  Mail,
  Settings2,
  Edit,
  CheckCircle2,
  XCircle,
  Phone,
  PhoneCall,
  Users,
  Target,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/Button";
import { SkeletonBar } from "@/modules/common/skeleton";
import {
  useDialerCampaigns,
  useDialerCampaignOverview,
} from "@/hooks/use-dialer-campaigns";
import { useDialerAgents } from "@/hooks/use-dialer-agents";
import { useDialerDispositions } from "@/hooks/use-dialer-dispositions";
import { useDialerFields } from "@/hooks/use-dialer-fields";
import { useDialerLists } from "@/hooks/use-dialer-lists";
import { CampaignDialog } from "../campaigns/campaign-dialog";
import { CampaignOperatingWindow } from "./campaign-operating-window";
import { DialerHourlyChart } from "@/modules/dialer/dialer-hourly-chart";
import { DialerOutcomeChart } from "@/modules/dialer/dialer-outcome-chart";
import type { Campaign, CampaignSettings } from "@/types/dialer";

interface TabOverviewProps {
  campaignId: string | number;
}

// ── KPI card ──────────────────────────────────────────────────────────────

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
            <SkeletonBar className="mt-1 h-6 w-10" />
          ) : (
            <p className="mt-0.5 truncate text-2xl font-semibold text-foreground">
              {value}
            </p>
          )}
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

// ── Settings row (read-only) ──────────────────────────────────────────────

interface SettingsRowProps {
  label: string;
  value: string | number | boolean | null | undefined;
  hint?: string;
}

function SettingsRow({ label, value, hint }: SettingsRowProps) {
  const displayValue =
    typeof value === "boolean" ? (
      value ? (
        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 size={14} /> Sim
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <XCircle size={14} /> Não
        </span>
      )
    ) : value == null || value === "" ? (
      <span className="text-muted-foreground">—</span>
    ) : (
      <span className="font-medium text-foreground">{value}</span>
    );

  return (
    <div className="flex items-baseline justify-between gap-4 py-2 border-b border-border/40 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm text-foreground">{label}</p>
        {hint && (
          <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>
        )}
      </div>
      <div className="text-sm shrink-0">{displayValue}</div>
    </div>
  );
}

// ── Tab ───────────────────────────────────────────────────────────────────

const DIALER_TYPE_LABEL: Record<string, string> = {
  PREDICTIVE: "Preditivo",
  AUTOMATIC: "Automático",
  URA: "URA",
};

/** Format relativo "X segundos atrás" (≤60s) ou "h:mm:ss" (>60s). */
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

export function TabOverview({ campaignId }: TabOverviewProps) {
  const { useCampaign } = useDialerCampaigns();
  const { data: campaignRaw, isLoading: loadingCampaign } =
    useCampaign(campaignId);
  const campaign = campaignRaw as Campaign | undefined;
  const settings = campaign?.settings as CampaignSettings | undefined;

  // KPIs ao vivo (Escopo B — polling 5s, híbrido SQL+Redis)
  const { data: overview, isLoading: loadingOverview } =
    useDialerCampaignOverview(campaignId);

  // Sub-recursos — usados para KPIs de CONFIGURAÇÃO (contadores estáticos)
  const { agents, isLoading: loadingAgents } = useDialerAgents(campaignId);
  const { dispositions, isLoading: loadingDispositions } =
    useDialerDispositions(campaignId);
  const { fields, isLoading: loadingFields } = useDialerFields(campaignId);
  const { count: listsCount, isLoading: loadingLists } =
    useDialerLists(campaignId);

  const [editOpen, setEditOpen] = useState(false);

  // Contadores derivados (config)
  const activeAgents = agents.filter((a) => a.status === "ACTIVE").length;
  const activeDispositions = dispositions.filter(
    (d) => d.status === "ACTIVE",
  ).length;
  const activeFields = fields.filter((f) => f.status === "ACTIVE").length;

  const liveSnapshotOk = overview?.live?.snapshotAvailable ?? false;
  const successRateLabel =
    overview?.tabulations_today?.success_rate != null
      ? `${overview.tabulations_today.success_rate.toFixed(1)}%`
      : "—";

  return (
    <div className="space-y-6">
      {/* ── KPIs AO VIVO (Escopo B — polling 5s) ───────────────── */}
      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Em tempo real
          </h3>
          <p className="text-xs text-muted-foreground">
            {liveSnapshotOk ? (
              <>
                Atualizado{" "}
                <span className="text-foreground font-medium">
                  {formatRelativeAge(overview?.live?.lastTickAt ?? null)}
                </span>
                {" · "}polling 5s
              </>
            ) : loadingOverview ? (
              "Carregando…"
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <AlertCircle size={12} /> Dialer desconectado — só dados de banco
              </span>
            )}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <KpiCard
            icon={Phone}
            label="Na fila"
            value={overview?.leads?.pending_in_queue ?? 0}
            hint="aguardando discar"
            loading={loadingOverview}
          />
          <KpiCard
            icon={Users}
            label="Agentes disponíveis"
            value={overview?.live?.agentsAvailable ?? 0}
            hint={overview?.live?.queueName ? `fila ${overview.live.queueName}` : undefined}
            iconClass="text-emerald-600 dark:text-emerald-400"
            loading={loadingOverview}
          />
          <KpiCard
            icon={PhoneCall}
            label="Em curso"
            value={overview?.attempts_in_progress ?? 0}
            hint="discando / atendendo"
            iconClass="text-blue-600 dark:text-blue-400"
            loading={loadingOverview}
          />
          <KpiCard
            icon={Target}
            label="Sucesso hoje"
            value={successRateLabel}
            hint={
              overview?.tabulations_today?.total
                ? `${overview.tabulations_today.successful} de ${overview.tabulations_today.total}`
                : "sem tabulações"
            }
            iconClass="text-emerald-600 dark:text-emerald-400"
            loading={loadingOverview}
          />
          <KpiCard
            icon={XCircle}
            label="Taxa esgotamento"
            value={`${overview?.leads?.invalid_rate ?? 0}%`}
            hint={
              overview?.leads
                ? `${overview.leads.by_status.INVALID} de ${overview.leads.total}`
                : undefined
            }
            iconClass={
              (overview?.leads?.invalid_rate ?? 0) > 10
                ? "text-red-600 dark:text-red-400"
                : undefined
            }
            loading={loadingOverview}
          />
          <KpiCard
            icon={CheckCircle2}
            label="Concluídos"
            value={overview?.leads?.by_status?.COMPLETED ?? 0}
            hint={
              overview?.leads
                ? `${overview.leads.total} leads no total`
                : undefined
            }
            loading={loadingOverview}
          />
        </div>
      </section>

      {/* ── Gráficos da campanha (vida toda — NÃO é tempo real) ── */}
      <section>
        <div className="mb-3 flex items-baseline gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Desempenho da campanha
          </h3>
          <span className="text-xs text-muted-foreground/70">
            acumulado de toda a campanha
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DialerHourlyChart
            data={overview?.hourly ?? []}
            title="Volume por horário"
          />
          <DialerOutcomeChart data={overview?.outcomes ?? []} />
        </div>
      </section>

      {/* ── KPIs de configuração (contadores estáticos) ────────── */}
      <section>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-3">
          Configuração
        </h3>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <KpiCard
            icon={Headphones}
            label="Agentes vinculados"
            value={`${activeAgents} / ${agents.length}`}
            hint="ativos / total"
            loading={loadingAgents}
          />
          <KpiCard
            icon={ListChecks}
            label="Tabulações"
            value={activeDispositions}
            hint={`${dispositions.length} no total`}
            loading={loadingDispositions}
          />
          <KpiCard
            icon={FormInput}
            label="Campos dinâmicos"
            value={activeFields}
            hint={`${fields.length} no total`}
            loading={loadingFields}
          />
          <KpiCard
            icon={Mail}
            label="Listas de mailing"
            value={listsCount}
            loading={loadingLists}
          />
        </div>
      </section>

      {/* ── Configurações de pacing ──────────────────────────── */}
      <section className="rounded-xl border bg-card shadow-sm">
        <header className="flex items-center justify-between px-5 py-4 border-b border-border/60">
          <div className="flex items-center gap-2">
            <Settings2 size={18} className="text-muted-foreground" />
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Configurações de pacing
            </h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditOpen(true)}
            disabled={loadingCampaign}
          >
            <Edit size={14} /> Editar configurações
          </Button>
        </header>

        <div className="px-5 py-2">
          {loadingCampaign ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonBar key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : !settings ? (
            <p className="py-4 text-sm text-muted-foreground">
              Configurações não disponíveis.
            </p>
          ) : (
            <>
              <SettingsRow
                label="Tipo de discador"
                value={DIALER_TYPE_LABEL[settings.dialer_type] ?? settings.dialer_type}
              />
              <SettingsRow
                label="Agressividade"
                value={settings.aggressiveness_level}
                hint="1.0 = 1 chamada por agente disponível"
              />
              <SettingsRow
                label="Tentativas por telefone"
                value={settings.max_attempts_per_phone}
              />
              <SettingsRow
                label="Intervalo entre tentativas"
                value={`${settings.retry_interval_minutes} min`}
              />
              <SettingsRow
                label="Pausa de operação"
                value={`${settings.wrapup_time_seconds}s`}
              />
              <SettingsRow
                label="Máx. chamadas simultâneas"
                value={settings.max_parallel_calls ?? "sem limite"}
              />
              <SettingsRow
                label="Pausar agente em todas as filas durante atendimento"
                value={settings.pause_all_queues}
              />
            </>
          )}
        </div>
      </section>

      {/* ── Janela de operação (vigência + horário + situação derivada) ───── */}
      {campaign && <CampaignOperatingWindow campaign={campaign} />}

      {/* Dialog reaproveitado do CRUD da lista */}
      <CampaignDialog
        open={editOpen}
        campaignId={editOpen ? campaignId : null}
        onOpenChange={setEditOpen}
      />
    </div>
  );
}
