/**
 * Queue SLA Factory
 *
 * Gera 30 relatórios SLA sintéticos distribuídos entre as 10 filas
 * (5001-5010) e os últimos 7 dias. Cada linha representa um intervalo
 * de 1 dia por fila.
 *
 * @module lib/presentation/factories/queue-sla
 */

import { makeRng, intBetween } from "./common";
import type { SlaReport } from "@/types/queues";

const QUEUE_NAMES: Record<string, string> = {
  "5001": "Cobrança Master",
  "5002": "Vendas Outbound",
  "5003": "Atendimento Premium",
  "5004": "Pesquisa NPS",
  "5005": "Suporte L1",
  "5006": "Suporte L2",
  "5007": "Retenção",
  "5008": "Upgrade",
  "5009": "Reativação",
  "5010": "SAC Especializado",
};

/** Formata Date como YYYY-MM-DD */
function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Distribui n total em k buckets de forma que somem n */
function distributeBuckets(
  rng: () => number,
  total: number,
  k: number,
): number[] {
  if (total === 0) return Array(k).fill(0);
  const buckets: number[] = [];
  let remaining = total;
  for (let i = 0; i < k - 1; i++) {
    const share = Math.floor(rng() * (remaining / (k - i)) * 2);
    const capped = Math.min(share, remaining);
    buckets.push(capped);
    remaining -= capped;
  }
  buckets.push(remaining);
  return buckets;
}

export function queueSlaFactory(opts?: { seed?: number }): SlaReport[] {
  const rng = makeRng(opts?.seed ?? 5200);
  const reports: SlaReport[] = [];

  const queues = Object.keys(QUEUE_NAMES);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 30 reports: 10 queues × 3 days each (days 1-7, distributed)
  // We use a simple loop cycling through queues and assigning days
  let reportId = 1;
  for (let day = 0; day < 7 && reports.length < 30; day++) {
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - (6 - day));
    const endDate = new Date(startDate);
    endDate.setHours(23, 59, 59, 999);

    // pick 4-5 queues per day to reach ~30 total
    const queuesToday = day < 2 ? 4 : 5;
    for (
      let qi = 0;
      qi < queuesToday && reports.length < 30;
      qi++
    ) {
      const queueExt = queues[(day * 4 + qi) % queues.length];
      const queueName = QUEUE_NAMES[queueExt];

      const totalCalls = intBetween(rng, 40, 250);
      const answeredTotal = Math.floor(totalCalls * (0.6 + rng() * 0.3));
      const abandonedTotal = totalCalls - answeredTotal;

      // Distribute answered calls across time buckets
      const [a10, a20, a30, a40, a50, a60, aAbove] = distributeBuckets(
        rng,
        answeredTotal,
        7,
      );

      // Distribute abandoned calls across time buckets
      const [ab10, ab20, ab30, ab40, ab50, ab60, abAbove] =
        distributeBuckets(rng, abandonedTotal, 7);

      // SLA = answered within 20s / total * 100
      const sla =
        totalCalls > 0
          ? Math.round(((a10 + a20) / totalCalls) * 100 * 10) / 10
          : 0;

      // Percentuais de abandono
      const perAbandonUpto20 =
        totalCalls > 0
          ? Math.round(((ab10 + ab20) / totalCalls) * 100 * 10) / 10
          : 0;
      const perAbandonUpto30 =
        totalCalls > 0
          ? Math.round(((ab10 + ab20 + ab30) / totalCalls) * 100 * 10) / 10
          : 0;
      const perAbandon =
        totalCalls > 0
          ? Math.round((abandonedTotal / totalCalls) * 100 * 10) / 10
          : 0;

      const report: SlaReport = {
        queue_id: queueExt,
        queue_name: queueName,
        start_date: toDateStr(startDate),
        end_date: toDateStr(endDate),
        total_calls_in_queue: totalCalls,
        total_answered_in_queue: answeredTotal,
        answered_upto_10: a10,
        answered_upto_20: a20,
        answered_upto_30: a30,
        answered_upto_40: a40,
        answered_upto_50: a50,
        answered_upto_60: a60,
        answered_above_60: aAbove,
        total_abandoned_in_queue: abandonedTotal,
        abandoned_upto_10: ab10,
        abandoned_upto_20: ab20,
        abandoned_upto_30: ab30,
        abandoned_upto_40: ab40,
        abandoned_upto_50: ab50,
        abandoned_upto_60: ab60,
        abandoned_above_60: abAbove,
        per_abandon_upto_20: perAbandonUpto20,
        per_abandon_upto_30: perAbandonUpto30,
        per_abandon: perAbandon,
        sla,
      };

      reports.push(report);
      reportId++;
    }
  }

  return reports;
}
