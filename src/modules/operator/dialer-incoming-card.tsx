/**
 * DialerIncomingCard
 *
 * Card de chamada entrante do discador (Etapa 1 — toque). Aparece enquanto o ramal
 * toca, mostrando os dados do lead (`displayFields`). Puro: função do estado
 * `dialerRingingCall` do `useAgentSocket`. Some quando o estado zera (atendimento
 * vira modal, ou cancelamento). NÃO trava a tela.
 *
 * @module modules/operator/dialer-incoming-card
 */

"use client";

import { PhoneIncoming } from "lucide-react";
import type { DialerRingingCall } from "@/types/dialer";

export function DialerIncomingCard({ call }: { call: DialerRingingCall | null }) {
  if (!call) return null;
  return (
    <div className="fixed top-20 right-4 z-50 w-80 rounded-xl border-[1.5px] border-emerald-500 bg-secondary p-4 shadow-[0_0_0_1px_rgba(16,185,129,0.25),0_18px_40px_-10px_rgba(0,0,0,0.7),0_0_26px_-2px_rgba(16,185,129,0.30),inset_0_0_0_9999px_rgba(16,185,129,0.045)]">
      {/* Canto superior direito, abaixo do header sticky (~64px) p/ não cobrir o menu/avatar do agente. */}
      <div className="mb-3 flex items-center gap-2">
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/30">
          <PhoneIncoming
            size={18}
            className="text-emerald-600 dark:text-emerald-400"
          />
          <span className="absolute inset-0 rounded-full ring-2 ring-emerald-400/60 animate-ping" />
        </span>
        <div>
          <p className="text-sm font-semibold text-foreground">
            Chamada do discador
          </p>
          <p className="text-xs text-muted-foreground">chamando…</p>
        </div>
      </div>
      <dl className="space-y-1.5">
        {/* labels são únicos no conjunto fixo Fase-1 (Telefone/Nome/Campanha) → key segura */}
        {call.displayFields.map((f) => (
          <div key={f.label} className="flex justify-between gap-3 text-sm">
            <dt className="text-muted-foreground">{f.label}</dt>
            <dd className="truncate text-right font-medium text-foreground">
              {f.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
