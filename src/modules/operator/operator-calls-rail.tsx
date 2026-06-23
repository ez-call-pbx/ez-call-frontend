/**
 * OperatorCallsRail — rail direita do painel do operador (coluna de "agir agora").
 *
 * Topo: `ScheduledCallsPanel` (chamadas AGENDADAS do dia — compromissos; badge
 * vermelho quando há atrasada). Abaixo: `TodayCallsPanel` (as 6 últimas chamadas
 * de hoje + "Ver todas →" abrindo `OperatorCallsDialog`).
 *
 * Fase 2: dado vem do endpoint unificado (`useMyCallsToday` / `useMyScheduledDialerCalls`).
 * As ações (discar/desligar/tabular) vivem na `TabulationModal`, aberta pelos
 * callbacks `onTabulate`/`onTabulateScheduled` levantados na dashboard.
 *
 * @module modules/operator/operator-calls-rail
 */

"use client";

import { useState } from "react";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { useMyScheduledDialerCalls } from "@/hooks/use-dialer-calls";
import { useMyCallsToday } from "@/hooks/use-operator-calls";
import { useAgentEnabledModules } from "@/hooks/use-modules";
import type {
  DialerAgentScheduledCall,
  PendingTabulation,
} from "@/types/dialer";
import { OperatorTodayCallRow, ScheduledRow } from "./operator-call-rows";
import { OperatorCallsDialog } from "./operator-calls-dialog";
import { OperatorPendingTabulations } from "./operator-pending-tabulations";
import { CalendarClock, PhoneCall, PhoneOff, CalendarX } from "lucide-react";

interface RailProps {
  onTabulateScheduled: (scheduled: DialerAgentScheduledCall) => void;
  onTabulatePending: (pending: PendingTabulation) => void;
  /** Tabulação pendente: bloqueia discar/tabular agendados (só pode tabular o pendente). */
  blocked?: boolean;
}

function ScheduledCallsPanel({
  onTabulateScheduled,
  blocked = false,
}: {
  onTabulateScheduled: (s: DialerAgentScheduledCall) => void;
  blocked?: boolean;
}) {
  const { scheduled, isLoading } = useMyScheduledDialerCalls(1);
  const overdueCount = scheduled.filter((s) => s.overdue).length;
  // Mais urgentes no topo: ordem cronológica CRESCENTE por `scheduled_at`
  // (atrasadas/hoje vêm antes de amanhã). O formato "YYYY-MM-DD HH:MM:SS"
  // zero-padded torna a comparação de string equivalente à cronológica;
  // agendamentos sem data vão para o fim.
  const sorted = [...scheduled].sort((a, b) => {
    const av = a.scheduled_at ?? "￿";
    const bv = b.scheduled_at ?? "￿";
    return av < bv ? -1 : av > bv ? 1 : 0;
  });

  return (
    <Card variant="default">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <CalendarClock className="h-4 w-4 opacity-70" />
          Agendadas
          {scheduled.length > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              ({scheduled.length})
            </span>
          )}
        </h3>
        {overdueCount > 0 && (
          <Badge
            variant="secondary"
            className="bg-red-500/15 text-red-700 dark:text-red-400 border-red-300 dark:border-red-600"
          >
            {overdueCount} atrasada{overdueCount > 1 ? "s" : ""}
          </Badge>
        )}
      </div>
      <div className="space-y-2">
        {isLoading &&
          Array.from({ length: 2 }).map((_, i) => (
            <SkeletonBar key={i} className="h-14 w-full" />
          ))}
        {!isLoading && scheduled.length === 0 && (
          <EmptyState
            icon={CalendarX}
            compact
            title="Nenhuma agendada"
            description="Sem chamadas agendadas para hoje."
            className="border-none"
          />
        )}
        {sorted.map((s) => (
          <ScheduledRow
            key={s.callback_id}
            call={s}
            onTabulate={onTabulateScheduled}
            blocked={blocked}
          />
        ))}
      </div>
    </Card>
  );
}

function TodayCallsPanel() {
  const { calls, isLoading } = useMyCallsToday("all", 1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const recent = calls.slice(0, 6);

  return (
    <Card variant="default">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <PhoneCall className="h-4 w-4 opacity-70" />
          Chamadas de hoje
        </h3>
      </div>
      <div className="space-y-2">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => (
            <SkeletonBar key={i} className="h-12 w-full" />
          ))}
        {!isLoading && recent.length === 0 && (
          <EmptyState
            icon={PhoneOff}
            compact
            title="Nenhuma chamada hoje"
            description="As chamadas do dia aparecem aqui."
          />
        )}
        {recent.map((c) => (
          <OperatorTodayCallRow key={c.id} call={c} />
        ))}
      </div>
      {recent.length > 0 && (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="mt-3 w-full rounded-lg border border-border py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
        >
          Ver todas →
        </button>
      )}
      <OperatorCallsDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />
    </Card>
  );
}

export function OperatorCallsRail({
  onTabulateScheduled,
  onTabulatePending,
  blocked = false,
}: RailProps) {
  // "Agendadas" são callbacks do DISCADOR — só faz sentido com o módulo
  // `dialer` habilitado. Gating por NÃO-montar: enquanto desligado, o
  // `useMyScheduledDialerCalls` nem dispara. `fallback=true` mantém a seção
  // visível até sabermos positivamente que o módulo está off (evita flash-in
  // no caso comum, em que o discador está ligado). "Chamadas de hoje" é
  // genérica e fica sempre.
  const { hasModule } = useAgentEnabledModules();
  const dialerEnabled = hasModule("dialer", true);

  return (
    <div className="space-y-4">
      {/* Pendências de tabulação no TOPO — ação mais urgente (bloqueiam o
          recebimento de novas chamadas). Card condicional: some quando vazio.
          Não gateado por módulo de propósito: o bloqueio do backend pode estar
          ativo mesmo após o discador ser desabilitado, e é exatamente aí que o
          operador precisa do aviso. */}
      <OperatorPendingTabulations onTabulate={onTabulatePending} />
      {dialerEnabled && (
        <ScheduledCallsPanel
          onTabulateScheduled={onTabulateScheduled}
          blocked={blocked}
        />
      )}
      <TodayCallsPanel />
    </div>
  );
}
