/**
 * Processing Health API — endpoints admin do motor de relatórios.
 * Reprocessar é bloqueado em modo apresentação (espelha system.ts).
 * @module lib/api/processing
 */

import { ApiService, withPresentation } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { toast } from "@/lib/toast";
import type {
  ProcessingStatus,
  ProcessingSummaryPoint,
  ProcessingLogRow,
} from "@/types/processing";

interface Paginated<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

class ProcessingApiService extends ApiService {
  getStatus() {
    const path = "/system/processing/status";
    return withPresentation(
      () => this.get<ProcessingStatus>(path),
      path,
      "get",
    );
  }

  getSummary(days = 30) {
    const path = `/system/processing/summary?days=${days}`;
    return withPresentation(
      () => this.get<{ data: ProcessingSummaryPoint[] }>(path),
      path,
      "get",
    );
  }

  getLogs(params: string) {
    const path = `/system/processing/logs?${params}`;
    return withPresentation(
      () => this.get<Paginated<ProcessingLogRow>>(path),
      path,
      "get",
    );
  }

  reprocess(date: string) {
    if (isPresentationActive()) {
      toast(
        "Indisponível em modo apresentação — reprocessar não é simulado.",
        "warning",
      );
      return Promise.resolve({ error: "[demo] mutation blocked", status: 403 });
    }
    return this.post<{ success?: boolean; message?: string }>(
      "/system/processing/reprocess",
      { date },
    );
  }
}

export const processingApi = new ProcessingApiService();
