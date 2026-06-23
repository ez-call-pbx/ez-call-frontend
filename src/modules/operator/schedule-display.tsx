"use client";

import { Clock } from "lucide-react";
import type { AgentUser } from "@/types/auth";

const shiftLabel: Record<NonNullable<AgentUser["shift"]>, string> = {
  INTEGRAL: "Integral",
  MANHA: "Manhã",
  TARDE: "Tarde",
};

interface ScheduleDisplayProps {
  user: AgentUser;
}

// Formata HH:MM:SS → HH:MM para exibir mais limpo. Backend devolve com seconds.
function formatHM(time: string | undefined): string {
  if (!time) return "—";
  const [h, m] = time.split(":");
  if (!h || !m) return time;
  return `${h}:${m}`;
}

export function ScheduleDisplay({ user }: ScheduleDisplayProps) {
  // Backend devolve horários aninhados em `user.breaks` (`/painel-agentes/check/`).
  // Campos top-level (`user.entry_time`, etc) NÃO existem no payload — bug
  // anterior renderizava vazio. Tudo lê de `user.breaks?.*` agora.
  const breaks = user.breaks;
  return (
    <div className="flex items-center gap-2 flex-wrap text-sm text-muted-foreground">
      <Clock size={14} className="text-primary flex-shrink-0" />
      <span className="font-medium text-foreground">
        Jornada {user.shift ? shiftLabel[user.shift] : ""}
      </span>
      <span className="hidden sm:inline text-border">|</span>
      <span>
        Entrada:{" "}
        <strong className="text-foreground">
          {formatHM(breaks?.entry_time)}
        </strong>
      </span>
      <span className="hidden sm:inline text-border">|</span>
      <span>
        Intervalo 1:{" "}
        <strong className="text-foreground">
          {formatHM(breaks?.break1_time)}
        </strong>
      </span>
      <span className="hidden sm:inline text-border">|</span>
      <span>
        Almoço:{" "}
        <strong className="text-foreground">
          {formatHM(breaks?.lunch_time)}
        </strong>
      </span>
      <span className="hidden sm:inline text-border">|</span>
      <span>
        Intervalo 2:{" "}
        <strong className="text-foreground">
          {formatHM(breaks?.break2_time)}
        </strong>
      </span>
      <span className="hidden sm:inline text-border">|</span>
      <span>
        Saída:{" "}
        <strong className="text-foreground">
          {formatHM(breaks?.exit_time)}
        </strong>
      </span>
    </div>
  );
}
