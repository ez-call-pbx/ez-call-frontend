/**
 * LastEvents
 *
 * Lista os últimos eventos do operador (login, pausa produtiva, pausa
 * improdutiva). Categoriza via `alias` + `type` espelhando o legado
 * (`Dashboard/Operator/LastEvents.js`).
 *
 * @module modules/operator/last-events
 */

"use client";

import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import { useLastEvents } from "@/hooks/use-operator";
import { formatDateTimePtBR, sec2time } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import Loading from "@/components/Loading";
import { DataTable } from "@/components";
import { EmptyState } from "@/modules/common";
import type {
  OperatorEventCategory,
  OperatorLastEvent,
} from "@/types/operator";

function categorize(ev: OperatorLastEvent): OperatorEventCategory {
  if (ev.alias === "LOGIN") return "LOGIN";
  return ev.type === "PRODUTIVO" ? "PAUSA_PRODUTIVA" : "PAUSA_IMPRODUTIVA";
}

const CATEGORY_LABEL: Record<OperatorEventCategory, string> = {
  LOGIN: "Login",
  PAUSA_PRODUTIVA: "Pausa Produtiva",
  PAUSA_IMPRODUTIVA: "Pausa Improdutiva",
};

const CATEGORY_PILL: Record<OperatorEventCategory, string> = {
  LOGIN: "bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400",
  PAUSA_PRODUTIVA:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400",
  PAUSA_IMPRODUTIVA:
    "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400",
};

const ALL_CATEGORIES: OperatorEventCategory[] = [
  "LOGIN",
  "PAUSA_PRODUTIVA",
  "PAUSA_IMPRODUTIVA",
];

export function LastEvents() {
  const { data: events, isLoading } = useLastEvents();
  // Single-select. Default = LOGIN (jornada do agente — view mais útil
  // ao abrir a tela). Espelha o legado que iniciava em "Login" também.
  const [selected, setSelected] = useState<OperatorEventCategory>("LOGIN");

  // Contagem por categoria — usada nos badges das pills. Calcular uma vez
  // sobre o array inteiro evita iterar 3x (uma por pill).
  const counts = useMemo(() => {
    const acc: Record<OperatorEventCategory, number> = {
      LOGIN: 0,
      PAUSA_PRODUTIVA: 0,
      PAUSA_IMPRODUTIVA: 0,
    };
    for (const ev of events) acc[categorize(ev)]++;
    return acc;
  }, [events]);

  const filtered = useMemo(
    () => events.filter((ev) => categorize(ev) === selected),
    [events, selected],
  );

  if (isLoading) {
    return <Loading />;
  }

  if (events.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="Sem eventos hoje"
        description="Seus eventos do dia aparecerão aqui."
        compact
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {ALL_CATEGORIES.map((cat) => {
          const active = selected === cat;
          const count = counts[cat];
          return (
            <button
              key={cat}
              type="button"
              disabled={count === 0}
              onClick={() => setSelected(cat)}
              className={cn(
                "text-xs font-medium px-2.5 py-1 rounded-full border transition-colors flex items-center gap-1.5",
                active
                  ? CATEGORY_PILL[cat] + " border-transparent"
                  : "border-border text-muted-foreground hover:bg-secondary",
              )}
            >
              <span>{CATEGORY_LABEL[cat]}</span>
              <span
                className={cn(
                  "text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center",
                  active
                    ? "bg-white/60 dark:bg-black/30"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <DataTable.Root variant="bare" density="compact" className="px-0">
        <DataTable.Header>
          <DataTable.HeaderRow className="border-b border-border">
            <DataTable.HeaderCell className="px-0 pr-4 pb-2 font-semibold normal-case tracking-normal">
              Início
            </DataTable.HeaderCell>
            <DataTable.HeaderCell className="px-0 pr-4 pb-2 font-semibold normal-case tracking-normal">
              Fim
            </DataTable.HeaderCell>
            <DataTable.HeaderCell className="px-0 pr-4 pb-2 font-semibold normal-case tracking-normal">
              Duração
            </DataTable.HeaderCell>
            <DataTable.HeaderCell className="px-0 pr-4 pb-2 font-semibold normal-case tracking-normal">
              Evento
            </DataTable.HeaderCell>
            <DataTable.HeaderCell className="px-0 pb-2 font-semibold normal-case tracking-normal">
              Status
            </DataTable.HeaderCell>
          </DataTable.HeaderRow>
        </DataTable.Header>
        <DataTable.Body>
          {filtered.map((ev) => {
            const cat = categorize(ev);
            return (
              <DataTable.Row
                key={ev.id}
                className="hover:bg-secondary/50 cursor-default"
              >
                <DataTable.Cell className="px-0 pr-4 py-2 font-mono text-xs text-muted-foreground">
                  {formatDateTimePtBR(ev.start)}
                </DataTable.Cell>
                <DataTable.Cell className="px-0 pr-4 py-2 font-mono text-xs text-muted-foreground">
                  {ev.end ? formatDateTimePtBR(ev.end) : "-"}
                </DataTable.Cell>
                <DataTable.Cell className="px-0 pr-4 py-2 font-mono text-muted-foreground">
                  {sec2time(ev.duration ?? 0)}
                </DataTable.Cell>
                <DataTable.Cell className="px-0 pr-4 py-2">
                  <span
                    className={cn(
                      "text-xs font-semibold px-2 py-0.5 rounded-full",
                      CATEGORY_PILL[cat],
                    )}
                  >
                    {CATEGORY_LABEL[cat]}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell className="px-0 py-2">
                  <span
                    className={cn(
                      "text-xs",
                      ev.status === "ABERTO"
                        ? "font-semibold text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {ev.status === "ABERTO" ? "Em aberto" : "Fechado"}
                  </span>
                </DataTable.Cell>
              </DataTable.Row>
            );
          })}
        </DataTable.Body>
      </DataTable.Root>
    </div>
  );
}
