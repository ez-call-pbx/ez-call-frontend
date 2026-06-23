/**
 * Hierarquia canônica de ordenação dos slugs do `AgentStatusAlias`.
 *
 * Espelha `statusInfo[slug].order` do ez-call-front. Usado por consumers
 * que precisam ordenar agentes/membros pela "gravidade" do status —
 * disponíveis no topo, offline embaixo.
 *
 * @module modules/monitoring/_shared/status-order
 */

import type { AgentStatusAlias } from "@/types/monitoring";

export const STATUS_ORDER: Record<AgentStatusAlias, number> = {
  disponivel: 0,
  emuso: 1,
  recebendo: 2,
  originando: 3,
  pausa_produtiva: 4,
  pausa_improdutiva: 5,
  atraso: 6,
  ocioso: 7,
  bloqueado: 8,
  ocupado: 8,
  indisponivel: 9,
  offline: 10,
};

export function statusOrder(slug: AgentStatusAlias | undefined): number {
  if (!slug) return 11;
  return STATUS_ORDER[slug] ?? 11;
}
