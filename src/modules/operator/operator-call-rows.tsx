"use client";

import { Badge } from "@/components/Badge";
import type {
  DialerAgentScheduledCall,
  OperatorTodayCall,
} from "@/types/dialer";
import {
  scheduledDayLabel,
  scheduledRelativeLabel,
  scheduledTimeLabel,
  sec2time,
} from "@/lib/formatters";
import {
  Phone,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  PhoneMissed,
} from "lucide-react";

/** Rótulo curto PT-BR do desfecho não-atendido (`call_processed.disposition`). */
const MISSED_LABEL: Record<string, string> = {
  "NO ANSWER": "perdida",
  BUSY: "ocupado",
  CONGESTION: "falhou",
  FAILED: "falhou",
};

/**
 * Uma chamada de hoje — estilo registro de chamada (call-log): horário à esquerda,
 * ícone de direção colorido (↘ recebida / ↗ originada), nome em destaque e o
 * desfecho à direita (✓ atendida + duração / ✕ perdida). Tag "Discador" quando
 * `from_dialer`. É um LOG neutro: a ação de tabular vive no card dedicado "A
 * tabular" no topo da rail — aqui não se marca/abre tabulação (decisão 2026-06-15).
 */
export function OperatorTodayCallRow({ call }: { call: OperatorTodayCall }) {
  const time = (call.calldate || "").slice(11, 16); // "HH:MM" de "YYYY-MM-DD HH:MM:SS"
  const title = call.lead_name || call.peer_number || "—";
  const inbound = call.direction === "in";
  const DirIcon = inbound ? ArrowDownLeft : ArrowUpRight;
  const answered = call.disposition === "ANSWERED";
  const missedLabel =
    (call.disposition && MISSED_LABEL[call.disposition]) || "perdida";

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 text-sm">
      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
        {time}
      </span>
      <DirIcon
        className={`h-4 w-4 shrink-0 ${
          inbound
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-blue-600 dark:text-blue-400"
        }`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 font-medium">
          <span className="truncate">{title}</span>
          {call.from_dialer && (
            <Badge
              variant="secondary"
              className="shrink-0 bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border-indigo-300 dark:border-indigo-600"
            >
              Discador
            </Badge>
          )}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {call.peer_number || "—"}
          {call.campaign_name ? ` · ${call.campaign_name}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-right text-xs">
        {answered ? (
          <span className="flex items-center gap-1 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" /> {sec2time(call.billsec)}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-red-600 dark:text-red-400">
            <PhoneMissed className="h-3.5 w-3.5" /> {missedLabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function ScheduledRow({
  call,
  onTabulate,
  blocked = false,
}: {
  call: DialerAgentScheduledCall;
  onTabulate: (c: DialerAgentScheduledCall) => void;
  blocked?: boolean;
}) {
  const overdue = call.overdue;
  const hhmm = scheduledTimeLabel(call.scheduled_at);
  const day = scheduledDayLabel(call.scheduled_at);
  const relative = scheduledRelativeLabel(call.scheduled_at);

  return (
    <div
      title={blocked ? "Tabule a chamada pendente para liberar" : undefined}
      className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${
        blocked ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      } ${
        overdue
          ? "border-amber-300 bg-amber-500/5 hover:bg-amber-500/10 dark:border-amber-600"
          : "border-border bg-card hover:bg-secondary/60"
      }`}
      onClick={() => {
        if (blocked) return;
        onTabulate(call);
      }}
      role="button"
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-foreground">
          {call.lead_name || call.phone || "Lead"}
        </div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">
          {call.phone || "—"}
          {call.campaign_name ? ` · ${call.campaign_name}` : ""}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span
          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
            overdue
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
              : "bg-secondary text-foreground"
          }`}
        >
          {overdue ? relative : `${day} ${hhmm}`}
        </span>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
          <Phone className="h-3 w-3" /> Discar
        </span>
      </div>
    </div>
  );
}
