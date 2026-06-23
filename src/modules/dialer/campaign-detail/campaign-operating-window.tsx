/**
 * CampaignOperatingWindow
 *
 * Card "Janela de operação" do detalhe da campanha: exibe a VIGÊNCIA (starts_at/ends_at) e o
 * HORÁRIO (settings.schedule) humanizados — hoje invisíveis na UI — mais o badge da SITUAÇÃO
 * operacional derivada (Em operação / Aguardando horário / Aguardando início / Vigência
 * encerrada), só quando `status === "ACTIVE"`.
 *
 * A situação é REATIVA (tick 30s) e espelha o gate do dialer no fuso da operação
 * (`campaignOperatingState`, America/Sao_Paulo) → o que o admin vê casa com o que o dialer faz.
 *
 * @module modules/dialer/campaign-detail/campaign-operating-window
 */

"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { formatDateOnlyPtBR } from "@/lib/formatters";
import {
  campaignOperatingState,
  humanizeDays,
  type OperatingTone,
} from "@/lib/dialer/operating-state";
import type { Campaign } from "@/types/dialer";

const TONE_PILL: Record<OperatingTone, string> = {
  success:
    "bg-emerald-500/10 text-emerald-700 border-emerald-300 dark:text-emerald-400 dark:border-emerald-700",
  warning:
    "bg-amber-500/10 text-amber-700 border-amber-300 dark:text-amber-400 dark:border-amber-700",
  info: "bg-blue-500/10 text-blue-700 border-blue-300 dark:text-blue-400 dark:border-blue-700",
  neutral:
    "bg-muted text-muted-foreground border-border",
};

const TONE_DOT: Record<OperatingTone, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  info: "bg-blue-500",
  neutral: "bg-muted-foreground/60",
};

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 border-b border-border/40 last:border-b-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm">{children}</span>
    </div>
  );
}

export function CampaignOperatingWindow({ campaign }: { campaign: Campaign }) {
  // `now` reativo: o badge troca sozinho ao cruzar a janela, sem refetch.
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const sched = campaign.settings?.schedule;
  const hasVigencia = !!(campaign.starts_at || campaign.ends_at);
  const hasHorario = !!(sched && sched.enabled && sched.days?.length);
  const isActive = campaign.status === "ACTIVE";
  const op = isActive ? campaignOperatingState(campaign, now) : null;

  const vigencia = hasVigencia
    ? `${campaign.starts_at ? formatDateOnlyPtBR(campaign.starts_at.slice(0, 10)) : "—"} → ${
        campaign.ends_at ? formatDateOnlyPtBR(campaign.ends_at.slice(0, 10)) : "sem fim"
      }`
    : "Sem limite";
  const horario = hasHorario
    ? `${humanizeDays(sched!.days)} · ${sched!.start}–${sched!.end}`
    : "24/7 (sem restrição)";

  return (
    <section className="rounded-xl border bg-card shadow-sm">
      <header className="flex items-center gap-2 px-5 py-4 border-b border-border/60">
        <CalendarClock size={18} className="text-muted-foreground" />
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Janela de operação
        </h3>
      </header>

      <div className="px-5 py-2">
        {op && (
          <Row label="Situação">
            <span className="inline-flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${TONE_PILL[op.tone]}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[op.tone]}`} />
                {op.label}
              </span>
              {op.hint && (
                <span className="text-xs text-muted-foreground">· {op.hint}</span>
              )}
            </span>
          </Row>
        )}
        <Row label="Vigência">
          <span
            className={
              hasVigencia ? "font-medium text-foreground" : "text-muted-foreground"
            }
          >
            {vigencia}
          </span>
        </Row>
        <Row label="Horário">
          <span
            className={
              hasHorario ? "font-medium text-foreground" : "text-muted-foreground"
            }
          >
            {horario}
          </span>
        </Row>
      </div>
    </section>
  );
}
