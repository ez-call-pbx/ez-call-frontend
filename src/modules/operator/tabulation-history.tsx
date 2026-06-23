/**
 * TabulationHistory
 *
 * Seção "Histórico do contato" do modal de tabulação. Carrega a timeline de
 * tabulações do lead (lazy, via `useLeadHistory`) e renderiza newest-first.
 * Read-only — o comentário é imutável (append-only em disposition_history).
 *
 * A cor do badge do desfecho reusa `flagsToOutcome`/`OUTCOME_META` — a MESMA
 * fonte usada pelo Select de desfecho do form.
 *
 * @module modules/operator/tabulation-history
 */

"use client";

import Loading from "@/components/Loading";
import { useLeadHistory } from "@/hooks/use-dialer-calls";
import {
  flagsToOutcome,
  OUTCOME_META,
} from "@/modules/dialer/campaign-detail/disposition-outcome";

/**
 * Formata "YYYY-MM-DD HH:mm:ss(.SSS)" (hora local) → "dd/mm/yyyy HH:mm" por split,
 * SEM `new Date` (evita o quirk de fuso — o backend já manda hora local).
 */
function formatWhen(ts: string | null): string {
  if (!ts) return "";
  const [date, time = ""] = ts.split(" ");
  const [y, m, d] = date.split("-");
  if (!y || !m || !d) return ts;
  const hm = time.slice(0, 5);
  return `${d}/${m}/${y}${hm ? ` ${hm}` : ""}`;
}

export function TabulationHistory({
  kind,
  id,
}: {
  kind: "attempt" | "callback";
  id: number;
}) {
  const { items, total, isLoading, error } = useLeadHistory(kind, id);

  return (
    <section className="flex h-full flex-col">
      <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
        Histórico do contato
      </h3>

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : error ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Não foi possível carregar o histórico.
        </p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Sem interações anteriores com este contato.
        </p>
      ) : (
        <div className="space-y-2 overflow-y-auto pr-1 max-h-[300px] md:max-h-[420px]">
          {items.map((item) => {
            const meta = OUTCOME_META[flagsToOutcome(item.disposition)];
            // `name` é null quando o desfecho foi removido após a tabulação → cai no rótulo do outcome.
            const dispLabel = item.disposition.name || meta.label;
            return (
              <div
                key={item.id}
                className="rounded-lg border border-border bg-secondary/30 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${meta.pillClass}`}
                  >
                    {dispLabel}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatWhen(item.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.agent.name || "—"}
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {item.notes ? item.notes : (
                    <span className="italic text-muted-foreground">
                      — sem comentário
                    </span>
                  )}
                </p>
              </div>
            );
          })}
          {total > items.length && (
            <p className="pt-1 text-center text-xs text-muted-foreground">
              Mostrando as últimas {items.length} de {total} interações.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
