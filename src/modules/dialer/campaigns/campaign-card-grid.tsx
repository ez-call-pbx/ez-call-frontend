/**
 * CampaignCardGrid — visualização em cards das campanhas do Discador.
 *
 * Espelha `CampaignTable`: mesmas ações (via `buildCampaignActions`) e mesmo
 * comportamento de clique (navega para o detalhe). Sem ordenação (o modo card
 * herda o sort corrente da tabela).
 *
 * @module modules/dialer/campaigns/campaign-card-grid
 */

"use client";

import { useRouter } from "next/navigation";
import { PhoneOutgoing } from "lucide-react";
import { EntityCardGrid } from "@/components";
import { EmptyState } from "@/modules/common";
import {
  CampaignStatusPill,
  DIALER_TYPE_TO_LABEL,
  formatCampaignDate,
  buildCampaignActions,
} from "./campaign-presentation";
import type { Campaign, CampaignStatus } from "@/types/dialer";

interface CampaignCardGridProps {
  campaigns: Campaign[];
  isLoading?: boolean;
  onEdit: (c: Campaign) => void;
  onChangeStatus: (c: Campaign, s: CampaignStatus) => void;
  onArchive: (c: Campaign) => void;
  onDelete: (c: Campaign) => void;
}

export function CampaignCardGrid({
  campaigns,
  isLoading = false,
  onEdit,
  onChangeStatus,
  onArchive,
  onDelete,
}: CampaignCardGridProps) {
  const router = useRouter();
  const open = (c: Campaign) => router.push(`/dialer/campaigns/${c.id}`);

  return (
    <EntityCardGrid
      items={campaigns}
      isLoading={isLoading}
      getKey={(c) => c.id}
      empty={
        <EmptyState
          icon={PhoneOutgoing}
          title="Nenhuma campanha"
          description="Crie uma nova campanha para começar a discar."
        />
      }
      renderItem={(c) => ({
        title: c.name,
        badge: <CampaignStatusPill status={c.status} />,
        meta: `${c.project_name ?? `#${c.project_id}`} · ${
          c.settings?.dialer_type
            ? DIALER_TYPE_TO_LABEL[c.settings.dialer_type] ??
              c.settings.dialer_type
            : "—"
        } · ${formatCampaignDate(c.updated_at)}`,
        actions: buildCampaignActions(c, {
          onOpen: open,
          onEdit,
          onChangeStatus,
          onArchive,
          onDelete,
        }),
        onClick: () => open(c),
      })}
    />
  );
}
