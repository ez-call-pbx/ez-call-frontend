/**
 * Call Records API
 *
 * Backend real (ver docs/BACKEND_ALIGNMENT_TODO.md §7):
 *   GET  /call/reports/{incoming|outgoing|internal}/        ← consulta de chamada (cdr_logs)
 *   GET  /call/processed/{incoming|outgoing|internal}       ← histórico processado (call_processed)
 *   GET  /dashboards/record/                                ← dashboard
 *
 * @module lib/api/call-records
 */

import { ApiService, withPresentation } from "./base";
import type { CallRecord, CallRecordsDashboard } from "@/types/call-records";
import type { ApiListResponse } from "@/types/common";
import type { TemporalPoint, NestedStats } from "@/lib/dashboard-shape";
import { flattenTimeseries, aggregateById } from "@/lib/dashboard-shape";
import {
  mockDepartmentNames,
  mockProjectNames,
} from "./mocks/dashboards";
import { BASE_URL } from "@/environments";

/** Shape canônico exposto pela view de Call Records. */
export interface CallRecordsCanonical {
  timeseries: TemporalPoint[];
  totals: {
    received: number;
    made: number;
    atendidas: number;
    naoAtendidas: number;
    total: number;
    taxa: number;
  };
  topDepartments: import("@/lib/dashboard-shape").RankedItem[];
  topProjects: import("@/lib/dashboard-shape").RankedItem[];
}

class CallRecordsApiService extends ApiService {
  async listIncoming(params: string) {
    const fullPath = `/call/reports/incoming/?${params}`;
    return withPresentation<ApiListResponse<CallRecord>>(
      () => this.get<ApiListResponse<CallRecord>>(fullPath),
      fullPath,
      "get",
    );
  }
  async listOutgoing(params: string) {
    const fullPath = `/call/reports/outgoing/?${params}`;
    return withPresentation<ApiListResponse<CallRecord>>(
      () => this.get<ApiListResponse<CallRecord>>(fullPath),
      fullPath,
      "get",
    );
  }
  async listInternal(params: string) {
    const fullPath = `/call/reports/internal/?${params}`;
    return withPresentation<ApiListResponse<CallRecord>>(
      () => this.get<ApiListResponse<CallRecord>>(fullPath),
      fullPath,
      "get",
    );
  }
  async listProcessedIncoming(params: string) {
    const fullPath = `/call/processed/incoming?${params}`;
    return withPresentation<ApiListResponse<CallRecord>>(
      () => this.get<ApiListResponse<CallRecord>>(fullPath),
      fullPath,
      "get",
    );
  }
  async listProcessedOutgoing(params: string) {
    const fullPath = `/call/processed/outgoing?${params}`;
    return withPresentation<ApiListResponse<CallRecord>>(
      () => this.get<ApiListResponse<CallRecord>>(fullPath),
      fullPath,
      "get",
    );
  }
  async listProcessedInternal(params: string) {
    const fullPath = `/call/processed/internal?${params}`;
    return withPresentation<ApiListResponse<CallRecord>>(
      () => this.get<ApiListResponse<CallRecord>>(fullPath),
      fullPath,
      "get",
    );
  }
  async getDashboard() {
    return this.get<CallRecordsDashboard>("/dashboards/record/");
  }

  /**
   * Dashboard canônico — agrega `projects_volume`, `departments_volume`,
   * `queues_volume` e `ivr_volume` num único `timeseries` (somando), calcula
   * totais answered/no-answered iterando os buckets, e expõe top departments +
   * top projects para o consumidor.
   *
   * `ivr_volume` (abandono na URA, ABANDONEDINIVR) é system-wide e entra como
   * recebida + não-atendida (mesma forma de `queues_volume`, sob 'INCOMING'
   * com answered=0).
   *
   * Janela: 24h rolling em buckets de 10min.
   */
  async getDashboardCanonical() {
    const raw = await this.fetchRecordsRaw();
    if (raw.error || !raw.data) return { error: raw.error, data: undefined };

    const { projects_volume, departments_volume, queues_volume, ivr_volume } =
      raw.data;

    // Série temporal: soma de tudo (PBX + queues + URA = total da operação).
    const seriesProj = flattenTimeseries(projects_volume ?? {});
    const seriesDept = flattenTimeseries(departments_volume ?? {});
    const seriesQueue = flattenTimeseries(queues_volume ?? {});
    const seriesIvr = flattenTimeseries(ivr_volume ?? {});

    const byTs = new Map<string, TemporalPoint>();
    for (const series of [seriesProj, seriesDept, seriesQueue, seriesIvr]) {
      for (const p of series) {
        const existing = byTs.get(p.timestamp);
        if (existing) {
          byTs.set(p.timestamp, {
            timestamp: p.timestamp,
            total: existing.total + p.total,
            received: existing.received + p.received,
            made: existing.made + p.made,
          });
        } else {
          byTs.set(p.timestamp, { ...p });
        }
      }
    }
    const timeseries = Array.from(byTs.values()).sort((x, y) =>
      x.timestamp.localeCompare(y.timestamp),
    );

    // Totais answered/no-answered iterando os buckets crus (informação
    // se perde no `flattenTimeseries`, por isso refazemos aqui).
    const totals = computeAnsweredTotals([
      projects_volume,
      departments_volume,
      queues_volume,
      ivr_volume,
    ]);

    // Top entidades — para "Ver todos · N" da seção secundária.
    const topDepartments = aggregateById(
      departments_volume ?? {},
      buildNamesMap(departments_volume, mockDepartmentNames),
    );
    const topProjects = aggregateById(
      projects_volume ?? {},
      buildNamesMap(projects_volume, mockProjectNames),
    );

    return {
      data: {
        timeseries,
        totals,
        topDepartments,
        topProjects,
      } satisfies CallRecordsCanonical,
    };
  }

  private async fetchRecordsRaw() {
    type RawShape = {
      projects_volume?: NestedStats;
      departments_volume?: NestedStats;
      queues_volume?: NestedStats;
      ivr_volume?: NestedStats;
    };

    return withPresentation<RawShape>(
      () => this.get<RawShape>("/dashboards/record/"),
      "/dashboards/record/",
      "get",
    );
  }
}

/**
 * Resolve `{id: name}` para `aggregateById`. Quando o backend não envia
 * nomes (só IDs), faz fallback para o mapa de mock (que tem nomes para os
 * IDs comuns) e em última instância retorna `#id` literal.
 */
function buildNamesMap(
  nested: NestedStats | undefined,
  fallback: Record<string, string>,
): Record<string, string> {
  if (!nested) return {};
  const result: Record<string, string> = {};
  for (const id of Object.keys(nested)) {
    result[id] = fallback[id] ?? `#${id}`;
  }
  return result;
}

/**
 * Soma `total_answered_calls`/`total_no_answered_calls`/`total_calls`
 * iterando todos os buckets dos 3 maps. Esses valores são granulares no
 * payload bruto mas perdem-se quando `flattenTimeseries` colapsa em
 * `received`/`made`.
 */
function computeAnsweredTotals(maps: Array<NestedStats | undefined>) {
  let received = 0;
  let made = 0;
  let atendidas = 0;
  let naoAtendidas = 0;

  for (const nested of maps) {
    if (!nested) continue;
    for (const tsMap of Object.values(nested)) {
      for (const callTypeMap of Object.values(tsMap)) {
        const inc = callTypeMap.INCOMING;
        const intIn = callTypeMap.INTERNALIN;
        const out = callTypeMap.OUTGOING;
        const intOut = callTypeMap.INTERNALOUT;

        const incTotal = (inc?.total_calls ?? 0) + (intIn?.total_calls ?? 0);
        const outTotal = (out?.total_calls ?? 0) + (intOut?.total_calls ?? 0);
        const incAnswered =
          (inc?.total_answered_calls ?? 0) +
          (intIn?.total_answered_calls ?? 0);
        const outAnswered =
          (out?.total_answered_calls ?? 0) +
          (intOut?.total_answered_calls ?? 0);
        const incNo =
          (inc?.total_no_answered_calls ?? 0) +
          (intIn?.total_no_answered_calls ?? 0);
        const outNo =
          (out?.total_no_answered_calls ?? 0) +
          (intOut?.total_no_answered_calls ?? 0);

        received += incTotal;
        made += outTotal;
        atendidas += incAnswered + outAnswered;
        naoAtendidas += incNo + outNo;
      }
    }
  }

  const total = received + made;
  const taxa = total > 0 ? (atendidas / total) * 100 : 0;

  return { received, made, atendidas, naoAtendidas, total, taxa };
}

/** Variantes de relatório de chamada com rota /call/reports/<variante>/. */
const CALL_REPORT_PATHS = {
  incoming: "/call/reports/incoming/",
  outgoing: "/call/reports/outgoing/",
  internal: "/call/reports/internal/",
} as const;

export type CallReportVariant = keyof typeof CALL_REPORT_PATHS;

/**
 * Monta a URL absoluta de download (XLSX) de um relatório de chamada a partir
 * dos mesmos `filters` da tela + `download=true`. O backend (ReportController::
 * getReport) detecta o param e streama a planilha. Auth via cookie `EZCALL`
 * (window.open não envia Bearer) — mesma mecânica do download dos relatórios
 * analítico/sintético.
 */
export function callRecordsDownloadUrl(
  variant: CallReportVariant,
  filters: Record<string, unknown>,
): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.append(key, String(value));
    }
  });
  params.append("download", "true");
  return `${BASE_URL}${CALL_REPORT_PATHS[variant]}?${params.toString()}`;
}

export const callRecordsApi = new CallRecordsApiService();
