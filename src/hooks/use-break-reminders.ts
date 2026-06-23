/**
 * useBreakReminders
 *
 * Dispara toast quando o relógio bate num horário programado do operador
 * (entrada, café, almoço, café da tarde, saída). Espelha o `CronAlert` do
 * legado, sem depender do `reactjs-crontab` — usamos `setInterval` simples
 * de 30s que verifica se o `HH:MM` atual bate com algum break.
 *
 * Deduplicação: cada disparo é registrado em uma `Set` interna com a chave
 * `<break_key>:<HH:MM>` para que múltiplos ticks no mesmo minuto não
 * gerem múltiplos toasts. A `Set` reseta automaticamente ao desmontar.
 *
 * @module hooks/use-break-reminders
 */

"use client";

import { useEffect, useRef } from "react";
import { toastBreakNotification } from "@/lib/toast";
import type { AgentBreaks } from "@/types/auth";

const BREAK_LABEL: Record<keyof AgentBreaks, string> = {
  entry_time: "👋 Seja bem-vindo!",
  break1_time: "☕ Hora do café",
  lunch_time: "🍽️ Hora do almoço",
  break2_time: "🍵 Hora do café da tarde",
  exit_time: "🚪 Hora de ir embora",
};

const CHECK_INTERVAL_MS = 30_000; // 30s — janela curta para não perder o minuto

/**
 * Normaliza "HH:MM:SS" ou "HH:MM" para "HH:MM" zero-padded.
 * Retorna `null` se o input não tem formato válido (defesa contra
 * `null`/`undefined`/strings malformadas vindas do backend).
 */
function normalizeTime(time: string | undefined | null): string | null {
  if (!time || typeof time !== "string") return null;
  const [h, m] = time.split(":");
  if (h == null || m == null) return null;
  const hh = h.padStart(2, "0");
  const mm = m.padStart(2, "0");
  return `${hh}:${mm}`;
}

function currentHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function useBreakReminders(breaks: AgentBreaks | undefined): void {
  const firedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!breaks) return;

    function tick() {
      const now = currentHHMM();
      // Iteração tipada via cast: Object.entries perde o key type.
      for (const [rawKey, rawTime] of Object.entries(breaks ?? {})) {
        const key = rawKey as keyof AgentBreaks;
        const target = normalizeTime(rawTime);
        if (!target || target !== now) continue;
        const dedupKey = `${key}:${target}`;
        if (firedRef.current.has(dedupKey)) continue;
        firedRef.current.add(dedupKey);
        const label = BREAK_LABEL[key];
        if (label) {
          // Toast persistente (Infinity) com id estável — espelha o legado
          // `Toast.breakNotification`. Operador precisa clicar Fechar.
          toastBreakNotification(label, target);
        }
      }
    }

    // Dispara verificação imediata (caso o componente monte exatamente
    // no minuto de um break) e em seguida agenda intervalo.
    tick();
    const id = setInterval(tick, CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, [breaks]);
}
