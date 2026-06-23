/**
 * Presentation Mode — Special handlers registry
 *
 * Endpoints que não se encaixam no CRUD genérico (dashboards, /list,
 * monitoring, bulk-delete, upload). Cada subtipo de handler vive em
 * seu próprio arquivo neste diretório.
 *
 * @module lib/presentation/handlers
 */

import type { ApiResponse } from "@/lib/api/base";
import { handleAuthGet, handleAuthPost, handleAuthPut } from "./auth";
import { handleDashboardGet } from "./dashboards";
import { handleQueueMembersGet } from "./queue-members";
import { handleMonitoringGet } from "./monitoring";
import { handleReportGet } from "./reports";
import { handleListFlatGet } from "./list-flat";
import { handleAgentSummaryGet } from "./agent-summary";
import { handleExtensionSummaryGet } from "./extension-summary";
import { handleDepartmentSummaryGet } from "./department-summary";
import { handleProjectSummaryGet } from "./project-summary";
import { handleQueueSummaryGet } from "./queue-summary";
import { handleSlaTimeseriesGet } from "./sla-timeseries";
import { handleDialerGet } from "./dialer";
import { handleProcessingGet } from "./processing";
import { handleOperatorGet, handleOperatorPost } from "./operator";

export async function handleSpecialGet<T>(
  path: string,
  _params?: Record<string, unknown>,
): Promise<ApiResponse<T> | null> {
  // Auth admin PRIMEIRO: namespace /auth/* é exclusivo (build-only via withDemoBuild).
  const auth = await handleAuthGet<T>(path);
  if (auth) return auth;
  // Operador: namespace /painel-agentes/* é exclusivo, sem colisão.
  const operator = await handleOperatorGet<T>(path);
  if (operator) return operator;
  // Dialer: namespace /dialer/* é exclusivo e o módulo é interrelacionado
  // (handler dedicado com seed coerente). Vence list-flat (que pegaria /dialer/.../list).
  const dialer = await handleDialerGet<T>(path);
  if (dialer) return dialer;
  // Saúde do processamento — namespace /system/processing/* exclusivo (status/summary/logs).
  const processing = await handleProcessingGet<T>(path);
  if (processing) return processing;
  // sla-timeseries ANTES do genérico de dataset — o factory do dataset
  // `queue-sla` cobre `/queues/reports/sla` mas não a variante
  // `/timeseries/` (shape custom singleton, não-paginado).
  const slaTs = await handleSlaTimeseriesGet<T>(path);
  if (slaTs) return slaTs;
  const report = await handleReportGet<T>(path);
  if (report) return report;
  const agentSummary = await handleAgentSummaryGet<T>(path);
  if (agentSummary) return agentSummary;
  // Resumo do ramal (PBX) — só captura paths com `/summary/`; CRUD de ramais
  // (index/list/show) cai no genérico.
  const extensionSummary = await handleExtensionSummaryGet<T>(path);
  if (extensionSummary) return extensionSummary;
  // Resumos AGREGADOS (só capturam `/{base}/{id}/summary/*`; CRUD/list caem no genérico).
  const deptSummary = await handleDepartmentSummaryGet<T>(path);
  if (deptSummary) return deptSummary;
  const projectSummary = await handleProjectSummaryGet<T>(path);
  if (projectSummary) return projectSummary;
  // queue-summary ANTES de queue-members (só casa `/queues/{ext}/summary/*`).
  const queueSummary = await handleQueueSummaryGet<T>(path);
  if (queueSummary) return queueSummary;
  const queueMembers = await handleQueueMembersGet<T>(path);
  if (queueMembers) return queueMembers;
  const dashboard = await handleDashboardGet<T>(path);
  if (dashboard) return dashboard;
  const monitoring = await handleMonitoringGet<T>(path);
  if (monitoring) return monitoring;
  // list-flat por último — match menos específico, deve perder pra qualquer
  // handler que precise capturar `/recurso/list/<algo>` antes dele.
  const listFlat = await handleListFlatGet<T>(path);
  if (listFlat) return listFlat;
  return null;
}

export async function handleSpecialPost<T>(
  path: string,
  body: unknown,
): Promise<ApiResponse<T> | null> {
  const auth = await handleAuthPost<T>(path, body);
  if (auth) return auth;
  const operator = await handleOperatorPost<T>(path, body);
  if (operator) return operator;
  return null;
}

export async function handleSpecialPut<T>(
  path: string,
  body: unknown,
): Promise<ApiResponse<T> | null> {
  const auth = await handleAuthPut<T>(path, body);
  if (auth) return auth;
  return null;
}

export async function handleSpecialDelete<T>(
  _path: string,
): Promise<ApiResponse<T> | null> {
  return null;
}
