"use client";

import { useMemo } from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  OperatorCallStats,
  OperatorCallStatsBucket,
  OperatorCallSummary,
  OperatorCallTimeSeriesPoint,
  OperatorCallType,
  OperatorLastCallsRaw,
  OperatorLastEvent,
} from "@/types/operator";

// Backend devolve modelo completo de Pause em `/painel-agentes/pause-list/{project_id}/`
// (não usa o padrão `/list` que devolve `{value,label}`). Tipamos com os campos
// que o front consome — id (para chamar pause), name (label), isProductive
// (poderia colorir badge no futuro).
interface PauseOption {
  id: number;
  name: string;
  description?: string;
  isProductive?: boolean;
  /** Limite e tolerância em MINUTOS (accessor do model Pause). */
  limit?: number;
  tolerance?: number;
}

interface PhoneContact {
  name: string;
  extension: string;
  phone: string;
}

// Tipos contabilizados como "Recebidas" no agregado do operador (espelha
// o que o legado conta no resumo do Dashboard/Operator).
const INCOMING_BUCKETS: OperatorCallType[] = [
  "INCOMING",
  "ANSWEREDINQUEUE",
  "INTERNALIN",
];
const OUTGOING_BUCKETS: OperatorCallType[] = ["OUTGOING", "INTERNALOUT"];
const ALL_RELEVANT_BUCKETS: OperatorCallType[] = [
  ...INCOMING_BUCKETS,
  ...OUTGOING_BUCKETS,
];

function emptyStats(): OperatorCallStats {
  return {
    totalCalls: 0,
    answeredCalls: 0,
    noAnsweredCalls: 0,
    totalBillsec: 0,
    totalDuration: 0,
    tma: 0,
  };
}

function aggregateLastCalls(raw: OperatorLastCallsRaw): OperatorCallStats {
  const stats = emptyStats();
  for (const byType of Object.values(raw)) {
    for (const type of ALL_RELEVANT_BUCKETS) {
      const bucket: OperatorCallStatsBucket | undefined = byType?.[type];
      if (!bucket) continue;
      stats.totalCalls += bucket.total_calls ?? 0;
      stats.answeredCalls += bucket.total_answered_calls ?? 0;
      stats.noAnsweredCalls += bucket.total_no_answered_calls ?? 0;
      stats.totalBillsec += bucket.sum_billsec ?? 0;
      stats.totalDuration += bucket.sum_duration ?? 0;
    }
  }
  stats.tma =
    stats.answeredCalls > 0
      ? Math.round(stats.totalBillsec / stats.answeredCalls)
      : 0;
  return stats;
}

function emptySeries(): OperatorCallTimeSeriesPoint[] {
  return Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${String(h).padStart(2, "0")}:00`,
    answered: 0,
    abandoned: 0,
  }));
}

/**
 * Calcula stats + série horária para um subset de buckets (inbound ou
 * outbound). Itera uma vez sobre o raw, classifica cada timestamp na sua
 * hora local e acumula nos slots da série.
 */
function aggregateSubset(
  raw: OperatorLastCallsRaw,
  buckets: OperatorCallType[],
): { stats: OperatorCallStats; series: OperatorCallTimeSeriesPoint[] } {
  const stats = emptyStats();
  const series = emptySeries();
  for (const [ts, byType] of Object.entries(raw)) {
    // Backend usa timestamp em segundos. Converter para ms p/ Date.
    const hour = new Date(Number(ts) * 1000).getHours();
    const slot = series[hour];
    for (const type of buckets) {
      const bucket: OperatorCallStatsBucket | undefined = byType?.[type];
      if (!bucket) continue;
      stats.totalCalls += bucket.total_calls ?? 0;
      stats.answeredCalls += bucket.total_answered_calls ?? 0;
      stats.noAnsweredCalls += bucket.total_no_answered_calls ?? 0;
      stats.totalBillsec += bucket.sum_billsec ?? 0;
      stats.totalDuration += bucket.sum_duration ?? 0;
      if (slot) {
        slot.answered += bucket.total_answered_calls ?? 0;
        slot.abandoned += bucket.total_no_answered_calls ?? 0;
      }
    }
  }
  stats.tma =
    stats.answeredCalls > 0
      ? Math.round(stats.totalBillsec / stats.answeredCalls)
      : 0;
  return { stats, series };
}

/**
 * Para cada hora do dia (0..23), soma o tempo em ligação (`sum_billsec`)
 * de todos os tipos relevantes (inbound + outbound). Usado pelo heatmap
 * da Jornada para pintar a lane "Em ligação" com intensidade proporcional.
 *
 * Note: o backend agrega o `raw` em buckets de ~10 minutos (chave =
 * timestamp do início do bucket). Como pode ter múltiplos buckets na
 * mesma hora, somamos todos antes de comparar com 3600s (= 1h pleno).
 */
function buildCallSecondsByHour(raw: OperatorLastCallsRaw): number[] {
  const seconds = Array.from({ length: 24 }, () => 0);
  for (const [ts, byType] of Object.entries(raw)) {
    const hour = new Date(Number(ts) * 1000).getHours();
    if (hour < 0 || hour > 23) continue;
    for (const type of ALL_RELEVANT_BUCKETS) {
      const bucket: OperatorCallStatsBucket | undefined = byType?.[type];
      if (!bucket) continue;
      seconds[hour] += bucket.sum_billsec ?? 0;
    }
  }
  return seconds;
}

/**
 * Soma duas séries horárias ponto-a-ponto (answered/abandoned). Ambas saem
 * de `emptySeries()` (24 horas, mesmos hour/label), então combinamos por
 * índice. INCOMING_BUCKETS e OUTGOING_BUCKETS não se sobrepõem, então a soma
 * não dupla-conta nenhuma chamada.
 *
 * Pré-condição: `a` e `b` têm o mesmo eixo (mesmo length e mesmos hour/label
 * por índice) — garantido aqui porque ambas vêm de `emptySeries()`.
 */
function sumSeries(
  a: OperatorCallTimeSeriesPoint[],
  b: OperatorCallTimeSeriesPoint[],
): OperatorCallTimeSeriesPoint[] {
  return a.map((point, i) => ({
    hour: point.hour,
    label: point.label,
    answered: point.answered + (b[i]?.answered ?? 0),
    abandoned: point.abandoned + (b[i]?.abandoned ?? 0),
  }));
}

function buildSummary(raw: OperatorLastCallsRaw): OperatorCallSummary {
  const inbound = aggregateSubset(raw, INCOMING_BUCKETS);
  const outbound = aggregateSubset(raw, OUTGOING_BUCKETS);
  return {
    inbound: inbound.stats,
    outbound: outbound.stats,
    inboundSeries: inbound.series,
    outboundSeries: outbound.series,
    combinedSeries: sumSeries(inbound.series, outbound.series),
  };
}

/**
 * Achata o objeto agregado por timestamp do backend em métricas do dia.
 * O dado bruto continua exposto em `raw` caso algum consumidor precise
 * (ex. futuro modal de detalhes com tabela horária).
 */
export function useLastCalls() {
  const { data, error, isLoading, mutate } = useSWR<OperatorLastCallsRaw>(
    "/painel-agentes/last-calls/",
    swrFetcher,
    { refreshInterval: 30_000, dedupingInterval: 5_000 },
  );
  // Backend retorna `[]` quando não há nenhum stat — normaliza para objeto
  // vazio antes de agregar para evitar branch no consumidor.
  const raw = useMemo<OperatorLastCallsRaw>(
    () => (data && !Array.isArray(data) ? data : {}),
    [data],
  );
  const stats = useMemo(() => aggregateLastCalls(raw), [raw]);
  const summary = useMemo(() => buildSummary(raw), [raw]);
  // Segundos em ligação por hora (24 buckets). Consumido pelo heatmap da
  // Jornada para pintar a lane "Em ligação".
  const callSecondsByHour = useMemo(() => buildCallSecondsByHour(raw), [raw]);
  return { stats, summary, callSecondsByHour, raw, error, isLoading, mutate };
}

export function useLastEvents() {
  const { data, error, isLoading, mutate } = useSWR<OperatorLastEvent[]>(
    "/painel-agentes/last-events/",
    swrFetcher,
    { refreshInterval: 30_000, dedupingInterval: 5_000 },
  );
  return { data: data ?? [], error, isLoading, mutate };
}

export function usePauseList(projectId: string | null | undefined) {
  const { data, error, isLoading } = useSWR<PauseOption[]>(
    projectId ? `/painel-agentes/pause-list/${projectId}/` : null,
    swrFetcher,
    { dedupingInterval: 60_000 },
  );
  return { data: data ?? [], error, isLoading };
}

/**
 * Lista telefônica do operador. Por padrão NÃO faz fetch — só quando o
 * consumidor passar `enabled=true`. Evita request no mount do dashboard
 * (a lista costuma ter centenas de contatos e só é vista no modal).
 *
 * Sem barra final — única rota do grupo /painel-agentes registrada sem
 * trailing slash no backend (routes.php:402). Com barra → 404.
 */
export function usePhoneList(enabled = false) {
  const { data, error, isLoading } = useSWR<PhoneContact[]>(
    enabled ? "/painel-agentes/phone-list" : null,
    swrFetcher,
    { dedupingInterval: 60_000 },
  );
  return { data: data ?? [], error, isLoading };
}
