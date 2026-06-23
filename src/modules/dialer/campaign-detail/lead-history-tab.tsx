"use client";

/**
 * LeadHistoryTab — aba "Histórico" do Lead 360 (admin, read-only).
 *
 * Timeline das tentativas, **mais recente no topo** (ordem vem do backend desc),
 * agrupada por rodada de reciclagem. Desfecho via pill de disposition ou failure_reason
 * conhecido (anti-redundância: número que só não atendeu mostra só o status).
 *
 * @module modules/dialer/campaign-detail/lead-history-tab
 */

import { Card } from "@/components";
import { EmptyState, AudioPlayButton, AudioDownloadButton } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { History } from "lucide-react";
import { useDialerLeadAttempts } from "@/hooks/use-dialer-lead-attempts";
import { flagsToOutcome, OUTCOME_META } from "./disposition-outcome";
import { attemptStatusMeta, failureReasonLabel, NEUTRAL_PILL } from "./attempt-status";
import type { DialerLeadAttempt } from "@/types/dialer";

function fmtDateTime(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s.replace(" ", "T"));
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function fmtDuration(sec: number): string {
  if (!sec || sec <= 0) return "0s";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m${s.toString().padStart(2, "0")}s` : `${s}s`;
}

/** Agente só aparece quando alguém ENGAJOU: atendeu (agent.name) ou foi o ramal tocado 1:1
 *  no Automático que não atendeu (AGENT_NO_ANSWER). Abandono de fila não relaciona ramal. */
function agentLabel(a: DialerLeadAttempt): string | null {
  if (a.agent?.name) return `${a.agent.name}${a.extension ? ` (${a.extension})` : ""}`;
  if (a.failure_reason === "AGENT_NO_ANSWER" && a.extension) return `ramal ${a.extension}`;
  return null;
}

/** Agrupa attempts (já em ordem desc) por recycle_id, preservando a ordem de 1ª aparição
 *  → rodada mais recente no topo, evento mais recente no topo do grupo. */
function groupByRecycle(attempts: DialerLeadAttempt[]) {
  const groups: { key: string; label: string; items: DialerLeadAttempt[] }[] = [];
  const index = new Map<string, number>();
  for (const a of attempts) {
    const key = a.recycle_id == null ? "original" : `r${a.recycle_id}`;
    if (!index.has(key)) {
      index.set(key, groups.length);
      groups.push({
        key,
        label: a.recycle_id == null ? "Rodada original" : `Reciclagem #${a.recycle_id}`,
        items: [],
      });
    }
    groups[index.get(key)!].items.push(a);
  }
  return groups;
}

function TimelineItem({ attempt }: { attempt: DialerLeadAttempt }) {
  const status = attemptStatusMeta(attempt.status);
  const agent = agentLabel(attempt);

  let outcome: { label: string; cls: string } | null = null;
  if (attempt.disposition) {
    const meta = OUTCOME_META[flagsToOutcome(attempt.disposition)];
    outcome = { label: attempt.disposition.name || meta.label, cls: meta.pillClass };
  } else {
    const fr = failureReasonLabel(attempt.failure_reason);
    if (fr) outcome = { label: fr, cls: NEUTRAL_PILL };
  }

  const answered = !!attempt.answered_at;
  const dur = answered ? `fala ${fmtDuration(attempt.talk_seconds)}` : fmtDuration(attempt.total_seconds);
  const fileId =
    attempt.uniqueid && attempt.linkedid
      ? `${attempt.uniqueid}|${attempt.linkedid}`
      : null;

  return (
    <Card className="p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{fmtDateTime(attempt.started_at)}</span>
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${status.pillClass}`}>
          {status.label}
        </span>
      </div>
      <div className="mt-1 text-sm font-medium">{attempt.phone}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {agent && (
          <>
            <span>{agent}</span>
            <span aria-hidden>·</span>
          </>
        )}
        {outcome && (
          <>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${outcome.cls}`}>
              {outcome.label}
            </span>
            <span aria-hidden>·</span>
          </>
        )}
        <span>{dur}</span>
        {fileId && (
          <div className="ml-auto flex items-center gap-1">
            <AudioPlayButton
              fileId={fileId}
              disabled={!answered}
              title={`Gravação · ${attempt.phone}`}
            />
            <AudioDownloadButton fileId={fileId} disabled={!answered} />
          </div>
        )}
      </div>
    </Card>
  );
}

export function LeadHistoryTab({
  campaignId,
  leadId,
}: {
  campaignId: string | number;
  leadId: number | null;
}) {
  const { attempts, isLoading, error } = useDialerLeadAttempts(campaignId, leadId, leadId != null);
  const groups = groupByRecycle(attempts);

  if (isLoading) {
    return (
      <div className="space-y-2">
        <SkeletonBar className="h-16 w-full" />
        <SkeletonBar className="h-16 w-full" />
        <SkeletonBar className="h-16 w-full" />
      </div>
    );
  }
  if (error) return <EmptyState icon={History} title="Erro" description={error} />;
  if (attempts.length === 0)
    return <EmptyState icon={History} className="border-none" title="Sem tentativas" description="Este lead ainda não foi discado." />;

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.key} className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</div>
          {g.items.map((a) => (
            <TimelineItem key={a.id} attempt={a} />
          ))}
        </div>
      ))}
    </div>
  );
}
