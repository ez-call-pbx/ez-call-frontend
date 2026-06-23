/**
 * Evolução do SLA Page
 *
 * Dashboard analítico de SLA para UMA fila em um range (até 3 meses).
 * Recebe `queue_id`, `start_date`, `end_date` via querystring.
 *
 * Funcionalidades:
 * - Cards de resumo (SLA médio ponderado, melhor/pior período, total)
 * - Gráfico de SLA% + % Abandono no tempo
 * - Gráfico de Atendidas vs Abandonadas (stacked)
 * - Toggle Dia/Semana/Mês (default automático pelo range)
 * - DateRangePicker editável (não-gaiola — URL é só estado inicial)
 *
 * @module views/QueuesSlaEvolution
 */

"use client";

import { useState, useMemo, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button, ActionBar, DateRangePicker, Tabs } from "@/components";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, ErrorMessage } from "@/modules/common";
import { useSlaTimeseries } from "@/hooks/use-queues";
import type { SlaTimeseriesBucket } from "@/types/queues";
import { SlaEvolutionSummaryCards } from "@/modules/queues/sla-evolution/sla-evolution-summary-cards";
import {
  SlaRatesChart,
  SlaVolumeChart,
} from "@/modules/queues/sla-evolution/sla-evolution-charts";

/** Datas chegam do backend como `DD/MM/YYYY` na tabela SLA — normaliza para `YYYY-MM-DD`. */
function normalizeDateParam(raw: string | null): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

function diffDays(start: string, end: string): number {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Math.floor(ms / (24 * 60 * 60 * 1000));
}

function autoBucket(start: string, end: string): SlaTimeseriesBucket {
  const days = diffDays(start, end);
  if (days <= 31) return "day";
  if (days <= 90) return "week";
  return "month";
}

export default function QueuesSlaEvolution() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const queueId = searchParams.get("queue_id");
  const initialStart = normalizeDateParam(searchParams.get("start_date"));
  const initialEnd = normalizeDateParam(searchParams.get("end_date"));

  // Range editável — URL é estado inicial, não gaiola.
  const [range, setRange] = useState<{
    start_date: string | undefined;
    end_date: string | undefined;
  }>({
    start_date: initialStart ?? undefined,
    end_date: initialEnd ?? undefined,
  });

  // Bucket: undefined = automático (backend decide); string = override do usuário.
  const [bucketOverride, setBucketOverride] = useState<
    SlaTimeseriesBucket | undefined
  >(undefined);

  const effectiveBucket: SlaTimeseriesBucket | undefined = useMemo(() => {
    if (bucketOverride) return bucketOverride;
    if (range.start_date && range.end_date) {
      return autoBucket(range.start_date, range.end_date);
    }
    return undefined;
  }, [bucketOverride, range.start_date, range.end_date]);

  // Validação na entrada — sem params essenciais, manda de volta.
  useEffect(() => {
    if (!queueId || !initialStart || !initialEnd) {
      router.replace("/queues/sla");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só roda no mount
  }, []);

  const { data, error, isLoading } = useSlaTimeseries(
    queueId,
    range.start_date ?? null,
    range.end_date ?? null,
    bucketOverride,
  );

  if (!queueId || !range.start_date || !range.end_date) {
    return null;
  }

  const queueLabel = data?.queue?.name
    ? `${data.queue.id} - ${data.queue.name}`
    : `Fila ${queueId}`;

  return (
    <>
      <PageHeader
        title={`Evolução do SLA — ${queueLabel}`}
        onBack={() => router.push("/queues/sla")}
        actions={
          <ActionBar>
            <DateRangePicker
              value={range}
              onValueChange={(r) =>
                setRange({
                  start_date: r.start_date,
                  end_date: r.end_date,
                })
              }
              maxRangeDays={90}
            />
          </ActionBar>
        }
      />

      <div className="space-y-6">
        {/* Granularidade — auto pelo range, usuário pode forçar via tabs. */}
        <Tabs
          value={effectiveBucket ?? "day"}
          onValueChange={(v) => setBucketOverride(v as SlaTimeseriesBucket)}
          variant="pill"
        >
          <Tabs.List>
            <Tabs.Trigger value="day">Dia</Tabs.Trigger>
            <Tabs.Trigger value="week">Semana</Tabs.Trigger>
            <Tabs.Trigger value="month">Mês</Tabs.Trigger>
          </Tabs.List>
        </Tabs>

        {error ? (
          <ErrorMessage title="Erro ao carregar evolução" error={error} />
        ) : isLoading ? (
          <div className="text-sm text-muted-foreground py-12 text-center">
            Carregando evolução do SLA…
          </div>
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            title="Sem dados no período"
            description="Não há registros de SLA para esta fila no período selecionado. Ajuste o range para ver a evolução."
          />
        ) : (
          <>
            <SlaEvolutionSummaryCards data={data.data} />
            <SlaRatesChart data={data.data} />
            <SlaVolumeChart data={data.data} />
          </>
        )}
      </div>
    </>
  );
}
