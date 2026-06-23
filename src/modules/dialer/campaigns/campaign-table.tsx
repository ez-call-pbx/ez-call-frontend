/**
 * CampaignTable — tabela de campanhas do Discador.
 *
 * Colunas: Nome, Projeto, Tipo, Status, Atualizada, Ações.
 *
 * RowActionsMenu varia conforme o status:
 *   - DRAFT/PAUSED          → "Ativar"/"Retomar"
 *   - FINISHED              → (nenhuma ação de status — campanha terminal)
 *   - ACTIVE                → "Pausar"
 *   - ARCHIVED              → "Restaurar"
 *   - "Arquivar" (soft) em qualquer não-ARCHIVED → onArchive
 *   - "Excluir" (danger, hard) só quando `can_delete` (nunca discou) → onDelete
 *   - sempre: "Abrir", "Editar"
 *
 * @module modules/dialer/campaigns/campaign-table
 */

"use client";

import { useRouter } from "next/navigation";
import { DataTable } from "@/components/DataTable";
import { RowActionsMenu } from "@/components/Dropdown";
import { PhoneOutgoing } from "lucide-react";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import type { Campaign, CampaignStatus } from "@/types/dialer";
import {
  CampaignStatusPill,
  DIALER_TYPE_TO_LABEL,
  formatCampaignDate,
  buildCampaignActions,
} from "./campaign-presentation";

interface CampaignTableProps {
  campaigns: Campaign[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onEdit: (campaign: Campaign) => void;
  onChangeStatus: (campaign: Campaign, status: CampaignStatus) => void;
  onArchive: (campaign: Campaign) => void;
  onDelete: (campaign: Campaign) => void;
}

export function CampaignTable({
  campaigns,
  isLoading = false,
  currentSort,
  onSort,
  onEdit,
  onChangeStatus,
  onArchive,
  onDelete,
}: CampaignTableProps) {
  const router = useRouter();

  if (!isLoading && campaigns.length === 0) {
    return (
      <EmptyState
        icon={PhoneOutgoing}
        title="Nenhuma campanha"
        description="Crie uma nova campanha para começar a discar."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Nome
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Projeto</DataTable.HeaderCell>
          <DataTable.HeaderCell>Tipo</DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="status"
            currentSort={currentSort}
            onSort={onSort}
          >
            Status
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="updated_at"
            currentSort={currentSort}
            onSort={onSort}
          >
            Atualizada
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-20" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-16" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : campaigns.map((campaign) => (
              <DataTable.Row
                key={campaign.id}
                onClick={() => router.push(`/dialer/campaigns/${campaign.id}`)}
                className="cursor-pointer"
              >
                <DataTable.Cell>
                  <span className="text-sm font-medium text-foreground">
                    {campaign.name}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm text-muted-foreground">
                    {campaign.project_name ?? `#${campaign.project_id}`}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm text-muted-foreground">
                    {campaign.settings?.dialer_type
                      ? DIALER_TYPE_TO_LABEL[campaign.settings.dialer_type] ??
                        campaign.settings.dialer_type
                      : "—"}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell>
                  <CampaignStatusPill status={campaign.status} />
                </DataTable.Cell>
                <DataTable.Cell>
                  <span className="text-sm text-muted-foreground">
                    {formatCampaignDate(campaign.updated_at)}
                  </span>
                </DataTable.Cell>
                <DataTable.Cell
                  align="right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <RowActionsMenu
                    actions={buildCampaignActions(campaign, {
                      onOpen: (c) => router.push(`/dialer/campaigns/${c.id}`),
                      onEdit,
                      onChangeStatus,
                      onArchive,
                      onDelete,
                    })}
                  />
                </DataTable.Cell>
              </DataTable.Row>
            ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
