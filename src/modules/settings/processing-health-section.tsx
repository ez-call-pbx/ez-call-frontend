/**
 * ProcessingHealthSection — seção em Configurações (abaixo de Pausas).
 * Esquerda: título + descrição. Direita: lista de linhas de saúde (tick/noturno/
 * erros) num único card — cada linha = chip de ícone + label/caption + herói
 * color-coded + ponto de saúde; linha problemática (warn/erro) acende com fundo
 * tintado. Via proxy do /status + botão que abre o modal de logs. Admin-only
 * (o caller a envolve em <Can perm="admin">).
 *
 * @module modules/settings/processing-health-section
 */

"use client";

import { useState } from "react";
import {
  Activity,
  Moon,
  ShieldCheck,
  AlertTriangle,
  ScrollText,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components";
import { cn } from "@/lib/utils";
import { useProcessingStatus } from "@/hooks/use-processing-health";
import { formatDateOnlyPtBR, formatDateTimeShortPtBR } from "@/lib/formatters";
import { ProcessingLogsModal } from "./processing-logs-modal";
import { ProcessingErrorsModal } from "./processing-errors-modal";

type Tone = "ok" | "warn" | "error" | "neutral";

/**
 * Paleta por tom. Classes COMPLETAS (Tailwind purga por string literal — não
 * interpolar `bg-${tone}-500`). `rowBg` mantém a linha saudável NEUTRA e só
 * "acende" o fundo em warn/erro, pra um problema saltar na lista.
 */
const TONE: Record<
  Tone,
  {
    rowBg: string;
    chip: string;
    dot: string;
    value: string;
  }
> = {
  ok: {
    rowBg: "",
    chip: "bg-emerald-500/10 text-emerald-500",
    dot: "bg-emerald-500",
    value: "text-emerald-600 dark:text-emerald-400",
  },
  warn: {
    rowBg: "bg-amber-500/[0.07]",
    chip: "bg-amber-500/10 text-amber-500",
    dot: "bg-amber-500",
    value: "text-amber-600 dark:text-amber-400",
  },
  error: {
    rowBg: "bg-red-500/[0.07]",
    chip: "bg-red-500/10 text-red-500",
    dot: "bg-red-500",
    value: "text-red-600 dark:text-red-400",
  },
  neutral: {
    rowBg: "",
    chip: "bg-muted text-muted-foreground",
    dot: "bg-slate-400",
    value: "text-foreground",
  },
};

/** Mapeia o status de pipeline (OK/NOOP/ERROR/stale) para um tom visual. */
function pipelineTone(
  status: "OK" | "NOOP" | "ERROR" | null | undefined,
  stale?: boolean,
): Tone {
  if (!status) return "neutral";
  if (status === "ERROR") return "error";
  if (stale) return "warn";
  return "ok";
}

/**
 * Linha de saúde: chip de ícone + label/caption à esquerda, herói color-coded
 * + ponto de saúde à direita. Fundo acende em warn/erro. Com `onClick` a linha
 * vira botão (role/tab/teclado + chevron) que abre detalhe.
 */
function HealthRow({
  tone,
  icon,
  label,
  value,
  caption,
  onClick,
}: {
  tone: Tone;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  onClick?: () => void;
}) {
  const t = TONE[tone];
  const interactive = !!onClick;
  return (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-3",
        t.rowBg,
        interactive &&
          "cursor-pointer transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
      )}
      {...(interactive
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `${label} — ver detalhes`,
            onClick,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            },
          }
        : {})}
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          t.chip,
        )}
      >
        {icon}
      </span>

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        {caption != null && (
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {caption}
          </div>
        )}
      </div>

      <div className={cn("text-lg font-bold tabular-nums", t.value)}>
        {value}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={cn("h-2 w-2 rounded-full", t.dot)} />
        {interactive && (
          <ChevronRight size={16} className="-mr-1 text-muted-foreground" />
        )}
      </div>
    </div>
  );
}

export function ProcessingHealthSection() {
  const { status, isLoading } = useProcessingStatus();
  const [modalOpen, setModalOpen] = useState(false);
  const [errorsOpen, setErrorsOpen] = useState(false);

  const reachable = status?.reachable ?? false;
  const tick = status?.pipelines?.tick ?? null;
  const nightly = status?.pipelines?.nightly ?? null;
  const errors = status?.recentErrors ?? [];
  const activeErrors = errors.filter((e) => !e.resolved).length;
  const resolvedErrors = errors.length - activeErrors;

  const tickTone = pipelineTone(tick?.last_run_status, tick?.stale);
  const nightlyTone = pipelineTone(nightly?.last_run_status, nightly?.stale);
  const errorsTone: Tone = activeErrors > 0 ? "error" : "ok";

  return (
    <div className="p-6">
      <div className="grid gap-6 md:grid-cols-[1fr,1.5fr]">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Saúde do processamento
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhamento das pipelines que consolidam os relatórios — status
            atual e histórico de processamento.
          </p>
        </div>

        <div className="space-y-3">
          {!reachable && !isLoading && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-600 dark:text-amber-400">
              <AlertTriangle size={15} className="shrink-0" />
              Serviço de processamento inacessível no momento.
            </div>
          )}

          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            <HealthRow
              tone={tickTone}
              icon={<Activity size={17} />}
              label="Tick"
              value={tick?.last_run_status ?? "—"}
              caption={
                tick?.last_run_at ? (
                  <>
                    {formatDateTimeShortPtBR(tick.last_run_at)}
                    {tick.stale
                      ? " · atrasado"
                      : tick.lag != null
                        ? ` · lag ${tick.lag}`
                        : ""}
                  </>
                ) : (
                  "Sem execução registrada"
                )
              }
            />

            <HealthRow
              tone={nightlyTone}
              icon={<Moon size={17} />}
              label="Noturno"
              value={nightly?.last_run_status ?? "—"}
              caption={
                nightly?.last_success_at
                  ? `Conclusão ${formatDateOnlyPtBR(nightly.last_success_at.slice(0, 10))}`
                  : "Sem conclusão registrada"
              }
            />

            <HealthRow
              tone={errorsTone}
              icon={
                activeErrors > 0 ? (
                  <AlertTriangle size={17} />
                ) : (
                  <ShieldCheck size={17} />
                )
              }
              label="Erros ativos"
              value={activeErrors}
              caption={
                resolvedErrors > 0
                  ? `${resolvedErrors} resolvido${resolvedErrors > 1 ? "s" : ""}`
                  : activeErrors > 0
                    ? "Requer atenção"
                    : "Nenhum erro registrado"
              }
              onClick={() => setErrorsOpen(true)}
            />
          </div>

          <Button
            variant="secondary"
            onClick={() => setModalOpen(true)}
            className="gap-2"
          >
            <ScrollText size={15} />
            Ver logs do processamento
          </Button>
        </div>
      </div>

      <ProcessingLogsModal open={modalOpen} onOpenChange={setModalOpen} />
      <ProcessingErrorsModal open={errorsOpen} onOpenChange={setErrorsOpen} />
    </div>
  );
}
