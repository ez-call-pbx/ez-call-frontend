/**
 * campaign-presentation
 *
 * Fonte única da apresentação de campanhas (rótulos/cores de status, rótulo de
 * tipo de discador, formatação de data e construção das ações de linha).
 * Consumido por `campaign-table.tsx` (tabela) e `campaign-card-grid.tsx`
 * (cards) — evita drift entre as duas visualizações.
 *
 * @module modules/dialer/campaigns/campaign-presentation
 */

"use client";

import {
  Edit,
  Trash2,
  Archive,
  Play,
  Pause as PauseIcon,
  Undo2,
  ExternalLink,
} from "lucide-react";
import type { RowActionsMenuAction } from "@/components/Dropdown";
import type { Campaign, CampaignStatus, DialerType } from "@/types/dialer";

export const STATUS_TO_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  FINISHED: "Finalizada",
  ARCHIVED: "Arquivada",
};

export const STATUS_TO_CLASSES: Record<CampaignStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
  ACTIVE: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  PAUSED:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  FINISHED: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  ARCHIVED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

export const DIALER_TYPE_TO_LABEL: Record<DialerType, string> = {
  PREDICTIVE: "Preditivo",
  AUTOMATIC: "Automático",
  URA: "URA",
};

export function CampaignStatusPill({ status }: { status: CampaignStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TO_CLASSES[status]}`}
    >
      {STATUS_TO_LABEL[status]}
    </span>
  );
}

export function formatCampaignDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });
  } catch {
    return "—";
  }
}

export interface CampaignActionHandlers {
  onOpen: (c: Campaign) => void;
  onEdit: (c: Campaign) => void;
  onChangeStatus: (c: Campaign, s: CampaignStatus) => void;
  onArchive: (c: Campaign) => void;
  onDelete: (c: Campaign) => void;
}

export function buildCampaignActions(
  campaign: Campaign,
  h: CampaignActionHandlers,
): RowActionsMenuAction[] {
  const actions: RowActionsMenuAction[] = [
    { icon: ExternalLink, label: "Abrir", onClick: () => h.onOpen(campaign) },
    { icon: Edit, label: "Editar", onClick: () => h.onEdit(campaign) },
  ];

  if (campaign.status === "ACTIVE") {
    actions.push({
      icon: PauseIcon,
      label: "Pausar",
      onClick: () => h.onChangeStatus(campaign, "PAUSED"),
    });
  } else if (campaign.status === "DRAFT" || campaign.status === "PAUSED") {
    actions.push({
      icon: Play,
      label: campaign.status === "DRAFT" ? "Ativar" : "Retomar",
      onClick: () => h.onChangeStatus(campaign, "ACTIVE"),
    });
  } else if (campaign.status === "ARCHIVED") {
    actions.push({
      icon: Undo2,
      label: "Restaurar",
      onClick: () => h.onChangeStatus(campaign, "DRAFT"),
    });
  }

  if (campaign.status !== "ARCHIVED") {
    actions.push({
      icon: Archive,
      label: "Arquivar",
      onClick: () => h.onArchive(campaign),
    });
  }

  if (campaign.can_delete) {
    actions.push({
      icon: Trash2,
      label: "Excluir",
      variant: "danger",
      onClick: () => h.onDelete(campaign),
    });
  }

  return actions;
}
