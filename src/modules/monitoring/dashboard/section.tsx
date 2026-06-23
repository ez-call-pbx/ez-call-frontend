/**
 * DashboardSection
 *
 * Bloco "Projetos" ou "Departamentos" do Dashboard de Monitoramento.
 * Layout side-by-side (espelhando ez-call-front): KPIs em grid 2x2 à
 * esquerda + RealtimeLineChart à direita ocupando o restante.
 *
 * Filtro de seleção (MultiSelect) migrou para o `DashboardOptionsSheet` —
 * todas as opções concentradas no sheet, alinhado ao padrão de
 * Agentes/Filas/Ramais.
 *
 * @module modules/monitoring/dashboard/section
 */

"use client";

import {
  Activity,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  type LucideIcon,
} from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { RealtimeLineChart } from "./realtime-line-chart";
import type { BufferEntry } from "../_shared/realtime-buffer";
import type { CountSample } from "./derive-counts";

interface DashboardSectionProps {
  title: string;
  current: CountSample;
  buffer: BufferEntry<CountSample>[];
}

interface KpiItem {
  label: string;
  value: number;
  tone: "amber" | "emerald" | "sky" | "rose";
  icon: LucideIcon;
}

export function DashboardSection({
  title,
  current,
  buffer,
}: DashboardSectionProps) {
  const kpis: KpiItem[] = [
    {
      label: "Originando",
      value: current.originando,
      tone: "amber",
      icon: PhoneCall,
    },
    {
      label: "Em ligação",
      value: current.emLigacao,
      tone: "emerald",
      icon: Activity,
    },
    {
      label: "Recebendo",
      value: current.recebendo,
      tone: "sky",
      icon: PhoneIncoming,
    },
    {
      label: "Indisponível",
      value: current.indisponivel,
      tone: "rose",
      icon: PhoneOff,
    },
  ];

  return (
    <section className="space-y-4">
      <h2 className="text-base font-semibold text-foreground tracking-tight uppercase">
        {title}
      </h2>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_1fr] gap-4 items-stretch">
        <div className="grid grid-cols-2 gap-3">
          {kpis.map((it) => (
            <KpiCard
              key={it.label}
              label={it.label}
              kpi={{ value: it.value }}
              icon={it.icon}
              tone={it.tone}
            />
          ))}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <RealtimeLineChart buffer={buffer} height={280} />
        </div>
      </div>
    </section>
  );
}
