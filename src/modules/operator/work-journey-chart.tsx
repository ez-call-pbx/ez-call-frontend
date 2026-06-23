/**
 * WorkJourneyChart
 *
 * Heatmap horizontal da jornada do operador. Cada linha é uma categoria
 * (Pausa Produtiva / Pausa Improdutiva); o eixo X são as horas dentro do
 * intervalo de jornada (entry → exit, normalmente 08:00→18:00). A
 * intensidade da célula é proporcional ao tempo ocupado naquela hora pela
 * categoria (0–60 min → 0–1 opacity), gerando o efeito de "calor".
 *
 * Não pintamos "Em ligação" porque o endpoint `/last-calls/` devolve
 * agregado por hora, não linha-a-linha com timestamp de chamada. Para
 * reativar essa linha seria preciso um novo endpoint que devolva
 * intervalos de chamada.
 *
 * @module modules/operator/work-journey-chart
 */

"use client";

import { useMemo } from "react";
import { Clock } from "lucide-react";
import type { OperatorLastEvent } from "@/types/operator";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/modules/common";

type Lane = "call" | "productive" | "improductive";

interface LaneConfig {
  key: Lane;
  label: string;
  // Tailwind base color (sem opacity). Aplicamos opacity inline pra gerar gradient.
  baseRgb: string;
  swatch: string;
}

// Ordem visual de cima pra baixo no card. "Em ligação" primeiro porque é o
// sinal de produtividade primário (operador efetivamente atendendo).
const LANES: LaneConfig[] = [
  {
    key: "call",
    label: "Em ligação",
    baseRgb: "16 185 129", // emerald-500
    swatch: "bg-emerald-500",
  },
  {
    key: "productive",
    label: "Pausa Produtiva",
    baseRgb: "59 130 246", // blue-500
    swatch: "bg-blue-500",
  },
  {
    key: "improductive",
    label: "Pausa Improdutiva",
    baseRgb: "239 68 68", // red-500
    swatch: "bg-red-500",
  },
];

interface WorkJourneyChartProps {
  events: OperatorLastEvent[];
  entryTime: string;
  exitTime: string;
  /**
   * Segundos em ligação por hora do dia (índice 0..23 = hora local).
   * Origem: `useLastCalls().callSecondsByHour`. Quando omitido (ou tudo
   * zerado), a lane "Em ligação" simplesmente não tem intensidade — a
   * trilha discreta de "vazio" continua visível.
   */
  callSecondsByHour?: number[];
}

function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function formatHour(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

function getDateMinutes(dateStr: string): number {
  const d = new Date(dateStr);
  return d.getHours() * 60 + d.getMinutes();
}

interface HeatCell {
  /** Minutos ocupados nesta hora (0..60) — define a intensidade. */
  minutes: number;
}

/**
 * Para cada hora do range [startHour..endHour) e cada lane, computa
 * quantos minutos foram ocupados por eventos daquela categoria.
 *
 * Algoritmo: itera eventos, intersecta o intervalo do evento com cada
 * janela [hour*60, (hour+1)*60) e soma o overlap em minutos.
 */
function buildHeatGrid(
  events: OperatorLastEvent[],
  startHour: number,
  endHour: number,
  callSecondsByHour?: number[],
): Record<Lane, HeatCell[]> {
  const hours = endHour - startHour;
  const grid: Record<Lane, HeatCell[]> = {
    call: Array.from({ length: hours }, () => ({ minutes: 0 })),
    productive: Array.from({ length: hours }, () => ({ minutes: 0 })),
    improductive: Array.from({ length: hours }, () => ({ minutes: 0 })),
  };

  // Pausas: agregamos overlap de cada evento dentro de cada hora.
  for (const ev of events) {
    if (ev.alias !== "PAUSA") continue;
    const lane: Lane = ev.type === "PRODUTIVO" ? "productive" : "improductive";

    const evStart = getDateMinutes(ev.start);
    const evEnd = ev.end
      ? getDateMinutes(ev.end)
      : evStart + (ev.duration ?? 30);

    for (let h = 0; h < hours; h++) {
      const hourStart = (startHour + h) * 60;
      const hourEnd = hourStart + 60;
      const overlap = Math.max(
        0,
        Math.min(evEnd, hourEnd) - Math.max(evStart, hourStart),
      );
      if (overlap > 0) {
        grid[lane][h].minutes += overlap;
      }
    }
  }

  // Chamadas: vêm já agregadas por hora do dia (índice 0..23 = hora local).
  // Convertemos segundos → minutos pra bater com a mesma escala 0..60 das
  // pausas, mantendo a normalização de intensidade consistente entre lanes.
  if (callSecondsByHour) {
    for (let h = 0; h < hours; h++) {
      const dayHour = startHour + h;
      const seconds = callSecondsByHour[dayHour] ?? 0;
      if (seconds > 0) {
        grid.call[h].minutes = seconds / 60;
      }
    }
  }

  return grid;
}

export function WorkJourneyChart({
  events,
  entryTime,
  exitTime,
  callSecondsByHour,
}: WorkJourneyChartProps) {
  // Defensivo: garantir que end > start. Se vier invertido (bug do back),
  // amplia o range para mostrar o dia todo (00:00 → 23:00) em vez de
  // renderizar EmptyState e perder dados que podem estar fora da faixa.
  const { startHour, endHour } = useMemo(() => {
    const startMin = parseTimeToMinutes(entryTime || "08:00");
    const endMin = parseTimeToMinutes(exitTime || "18:00");
    if (endMin <= startMin) {
      return { startHour: 0, endHour: 24 };
    }
    return {
      startHour: Math.floor(startMin / 60),
      endHour: Math.ceil(endMin / 60),
    };
  }, [entryTime, exitTime]);

  const hours = endHour - startHour;
  const heat = useMemo(
    () => buildHeatGrid(events ?? [], startHour, endHour, callSecondsByHour),
    [events, startHour, endHour, callSecondsByHour],
  );

  // Há sinal pra mostrar? Se nenhum lane tem qualquer minuto, mostramos
  // empty state. Evita render de 2 fileiras vazias confusas.
  const hasSignal = LANES.some((l) => heat[l.key].some((c) => c.minutes > 0));

  if (hours <= 0 || !hasSignal) {
    return (
      <EmptyState
        icon={Clock}
        className="border-none"
        title="Sem jornada registrada"
        description="Sua jornada de trabalho será exibida quando houver eventos."
        compact
      />
    );
  }

  // Tick a cada 2h pra não poluir o eixo.
  const hourLabels = Array.from({ length: hours }, (_, i) => {
    const h = startHour + i;
    return i % 2 === 0 ? formatHour(h) : "";
  });

  return (
    <div className="space-y-3">
      {/* Cada lane = 1 linha. Label fixo à esquerda + heat strip à direita. */}
      <div className="space-y-1.5">
        {LANES.map((lane) => (
          <div
            key={lane.key}
            className="grid items-center gap-3"
            style={{ gridTemplateColumns: "140px minmax(0, 1fr)" }}
          >
            <div className="text-xs font-medium text-muted-foreground flex items-center gap-2">
              <span
                className={cn("w-2.5 h-2.5 rounded-sm", lane.swatch)}
                aria-hidden
              />
              {lane.label}
            </div>
            <div
              className="grid gap-0.5"
              style={{
                gridTemplateColumns: `repeat(${hours}, minmax(0, 1fr))`,
              }}
            >
              {heat[lane.key].map((cell, i) => {
                const intensity = Math.min(1, cell.minutes / 60);
                // Floor mínimo pra slot "vazio" mostrar trilha discreta.
                const opacity =
                  cell.minutes === 0 ? 0.06 : 0.18 + intensity * 0.82;
                const hour = startHour + i;
                return (
                  <div
                    key={i}
                    title={`${formatHour(hour)} • ${Math.round(cell.minutes)} min`}
                    className="h-7 rounded-sm transition-colors"
                    style={{
                      backgroundColor: `rgb(${lane.baseRgb} / ${opacity})`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Eixo X: labels horárias */}
      <div
        className="grid gap-3"
        style={{ gridTemplateColumns: "140px minmax(0, 1fr)" }}
      >
        <span />
        <div
          className="grid gap-0.5"
          style={{ gridTemplateColumns: `repeat(${hours}, minmax(0, 1fr))` }}
        >
          {hourLabels.map((label, i) => (
            <div
              key={i}
              className="text-center text-[10px] text-muted-foreground overflow-hidden font-mono"
            >
              {label}
            </div>
          ))}
        </div>
      </div>

      {/* Legenda de intensidade — comunica que mais escuro = mais tempo */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted-foreground pt-1 border-t border-border">
        <div className="flex items-center gap-2">
          <span>Menos tempo</span>
          <div className="flex gap-px">
            {[0.12, 0.3, 0.5, 0.7, 0.9].map((op, i) => (
              <span
                key={i}
                className="w-4 h-3 inline-block rounded-sm"
                style={{ backgroundColor: `rgb(100 116 139 / ${op})` }}
              />
            ))}
          </div>
          <span>Mais tempo</span>
        </div>
        <span className="text-[10px] uppercase tracking-wide">
          {hours}h de jornada · {formatHour(startHour)}–{formatHour(endHour)}
        </span>
      </div>
    </div>
  );
}
