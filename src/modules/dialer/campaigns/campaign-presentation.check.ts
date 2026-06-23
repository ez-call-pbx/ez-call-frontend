/**
 * Checagem da lógica pura de presentation das campanhas (sem test runner —
 * roda com `npx tsx`). Valida o conjunto de ações por status.
 *
 * @module modules/dialer/campaigns/campaign-presentation.check
 */

import { buildCampaignActions } from "./campaign-presentation";
import type { Campaign, CampaignStatus } from "../../../types/dialer";

const NOOP_HANDLERS = {
  onOpen: () => {},
  onEdit: () => {},
  onChangeStatus: () => {},
  onArchive: () => {},
  onDelete: () => {},
};

function campaign(over: Partial<Campaign>): Campaign {
  return {
    id: 1,
    name: "Teste",
    status: "DRAFT" as CampaignStatus,
    can_delete: false,
    ...over,
  } as Campaign;
}

function labels(c: Campaign): string[] {
  return buildCampaignActions(c, NOOP_HANDLERS).map((a) => String(a.label));
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error("FALHOU: " + msg);
}

// ACTIVE → Pausar; sem Excluir quando !can_delete
const active = labels(campaign({ status: "ACTIVE" }));
assert(active.includes("Pausar"), "ACTIVE deve ter Pausar");
assert(!active.includes("Excluir"), "ACTIVE sem can_delete não tem Excluir");
assert(active.includes("Arquivar"), "ACTIVE deve ter Arquivar");

// DRAFT → Ativar; PAUSED → Retomar
assert(labels(campaign({ status: "DRAFT" })).includes("Ativar"), "DRAFT tem Ativar");
assert(labels(campaign({ status: "PAUSED" })).includes("Retomar"), "PAUSED tem Retomar");

// ARCHIVED → Restaurar; sem Arquivar
const archived = labels(campaign({ status: "ARCHIVED" }));
assert(archived.includes("Restaurar"), "ARCHIVED tem Restaurar");
assert(!archived.includes("Arquivar"), "ARCHIVED não tem Arquivar");

// FINISHED → terminal: nenhuma ação de status, mas pode arquivar
const finished = labels(campaign({ status: "FINISHED" }));
assert(
  !finished.includes("Ativar") &&
    !finished.includes("Retomar") &&
    !finished.includes("Restaurar") &&
    !finished.includes("Pausar"),
  "FINISHED sem ação de status",
);
assert(finished.includes("Arquivar"), "FINISHED pode ser arquivado");

// can_delete → Excluir presente
assert(
  labels(campaign({ status: "DRAFT", can_delete: true })).includes("Excluir"),
  "can_delete=true mostra Excluir",
);

// sempre Abrir + Editar
const base = labels(campaign({ status: "DRAFT" }));
assert(base.includes("Abrir") && base.includes("Editar"), "sempre Abrir + Editar");

console.log("OK — campaign-presentation");
