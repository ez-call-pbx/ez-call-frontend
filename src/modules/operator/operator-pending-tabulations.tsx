/**
 * OperatorPendingTabulations — card de aviso no TOPO da rail do operador.
 *
 * Lista as tabulações PENDENTES do agente (attempts atendidos sem desfecho).
 * Auto-contido: busca via `usePendingTabulations` e **não renderiza nada
 * quando não há pendência** (card condicional). Enquanto pendente numa campanha
 * ATIVA, o backend bloqueia o agente de voltar a receber chamadas (chokepoint
 * `agentCallAvailable`) — por isso o aviso. Cada item abre a `TabulationModal`
 * (fonte attempt) via o callback `onTabulate`, adaptado na dashboard.
 *
 * @module modules/operator/operator-pending-tabulations
 */

"use client";

import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { usePendingTabulations } from "@/hooks/use-dialer-calls";
import type { PendingTabulation } from "@/types/dialer";
import { AlertTriangle, ChevronRight } from "lucide-react";

/** "HH:MM" de um datetime "YYYY-MM-DD HH:MM:SS"; vazio se nulo. */
function hhmm(dt: string | null): string {
  return dt ? dt.slice(11, 16) : "";
}

export function OperatorPendingTabulations({
  onTabulate,
}: {
  onTabulate: (p: PendingTabulation) => void;
}) {
  const { pending, count } = usePendingTabulations();

  // Card condicional: sem pendência, não ocupa espaço na rail.
  if (count === 0) return null;

  return (
    <Card variant="default" className="">
      <div className="mb-2 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
          A tabular
        </h3>
        <Badge
          variant="secondary"
          className="border-amber-300 bg-amber-500/15 text-amber-800 dark:border-amber-600 dark:text-amber-300"
        >
          {count}
        </Badge>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        Chamadas não tabuladas podem bloquear o recebimento de novas chamadas.
      </p>
      <div className="space-y-2">
        {pending.map((p) => (
          <button
            key={p.attempt_id}
            type="button"
            onClick={() => onTabulate(p)}
            className="flex w-full items-center gap-2 rounded-lg border border-amber-300/70 bg-background/60 px-3 py-2 text-left text-sm transition-colors hover:bg-amber-100/60 dark:border-amber-700/50 dark:hover:bg-amber-900/30"
          >
            {hhmm(p.answered_at) && (
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                {hhmm(p.answered_at)}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium text-foreground">
                {p.phone ?? "—"}
              </span>
              {p.campaign_name && (
                <span className="text-muted-foreground">
                  {" · "}
                  {p.campaign_name}
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              Tabular
              <ChevronRight className="h-4 w-4" />
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}
