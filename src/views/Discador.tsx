/**
 * Discador (lista de campanhas) — MVP do CRUD admin.
 *
 * Espelha o padrão `CallCenterPausas`: hook genérico para data + filtros +
 * paginação, tabela com RowActionsMenu, dialog para create/edit, e dois
 * confirms — `Confirm` para arquivar e `ConfirmWithAwareness` para excluir.
 *
 * Diferenças vs CRUD simples (Pauses/Projects):
 * - Status tem 5 valores (DRAFT, ACTIVE, PAUSED, FINISHED, ARCHIVED)
 * - Atalho de mudança de status sem abrir form (Ativar/Pausar/Retomar/Restaurar)
 *   via `changeStatusAction`
 * - Linha da tabela é clicável (navega para `/dialer/campaigns/{id}`)
 * - Arquivar (reversível) = `changeStatusAction(ARCHIVED)`; Excluir (hard,
 *   irreversível) = `deleteAction` → DELETE real, só quando `can_delete`
 *   (campanha nunca discou); senão o backend responde 409 e orienta arquivar.
 *
 * @module views/Discador
 */

"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useDialerCampaigns } from "@/hooks/use-dialer-campaigns";
import { CampaignTable } from "@/modules/dialer/campaigns/campaign-table";
import { CampaignCardGrid } from "@/modules/dialer/campaigns/campaign-card-grid";
import { CampaignDialog } from "@/modules/dialer/campaigns/campaign-dialog";
import { CampaignFilters } from "@/modules/dialer/campaigns/campaign-filters";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { PageHeader } from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { ConfirmWithAwareness, Confirm } from "@/components/Dialog";
import { PhoneOutgoing } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Campaign, CampaignStatus } from "@/types/dialer";

const STATUS_CHANGE_LABEL: Partial<Record<CampaignStatus, string>> = {
  ACTIVE: "Campanha ativada.",
  PAUSED: "Campanha pausada.",
  DRAFT: "Campanha restaurada.",
  FINISHED: "Campanha finalizada.",
};

export default function Discador() {
  const {
    data,
    isLoading,
    pagination,
    goToPage,
    filters,
    activeFiltersCount,
    applyFilters,
    clearFilters,
    sorts,
    applySort,
    changeStatusAction,
    deleteAction,
  } = useDialerCampaigns();
  const router = useRouter();

  const items = useMemo(() => data ?? [], [data]);

  const [view, setView] = useListViewMode("dialer.campanhas");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [deletingItem, setDeletingItem] = useState<Campaign | null>(null);
  const [archivingItem, setArchivingItem] = useState<Campaign | null>(null);

  const handleEdit = (campaign: Campaign) => {
    setEditingId(campaign.id);
    setDialogOpen(true);
  };

  const handleChangeStatus = async (
    campaign: Campaign,
    status: CampaignStatus,
  ) => {
    try {
      await changeStatusAction(campaign.id, status);
      toast(STATUS_CHANGE_LABEL[status] ?? "Status atualizado.", "success");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao alterar status.",
        "error",
      );
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Campanha excluída.", "success");
    } catch (e) {
      // 409 (já discou / corrida): a mensagem do backend orienta arquivar.
      toast(
        e instanceof Error ? e.message : "Não foi possível excluir a campanha.",
        "error",
      );
    } finally {
      setDeletingItem(null);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archivingItem) return;
    try {
      await changeStatusAction(archivingItem.id, "ARCHIVED");
      toast("Campanha arquivada.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao arquivar.", "error");
    } finally {
      setArchivingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Campanhas"
        onBack={() => router.push("/dialer")}
        actions={
          <ActionBar>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setEditingId(null);
                setDialogOpen(true);
              }}
            >
              <PhoneOutgoing size={18} /> Nova campanha
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <CampaignFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <CampaignCardGrid
          campaigns={items}
          isLoading={isLoading}
          onEdit={handleEdit}
          onChangeStatus={handleChangeStatus}
          onArchive={setArchivingItem}
          onDelete={setDeletingItem}
        />
      ) : (
        <CampaignTable
          campaigns={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onEdit={handleEdit}
          onChangeStatus={handleChangeStatus}
          onArchive={setArchivingItem}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <CampaignDialog
        open={dialogOpen}
        campaignId={editingId}
        onOpenChange={setDialogOpen}
      />

      <ConfirmWithAwareness
        open={!!deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDeleteConfirm}
        title="Excluir campanha"
        message={
          <>
            Excluir <strong>{deletingItem?.name}</strong> e TODOS os seus dados
            (leads, mailings, agentes vinculados, tabulações e campos)? Esta
            ação é irreversível.
          </>
        }
        variant="danger"
        confirmText="Excluir"
      />

      <Confirm
        open={!!archivingItem}
        onClose={() => setArchivingItem(null)}
        onConfirm={handleArchiveConfirm}
        title="Arquivar campanha"
        message={
          archivingItem
            ? `Arquivar "${archivingItem.name}"? Ela some da lista (aparece no filtro "Arquivada") mas o histórico é preservado. Você pode restaurar depois.`
            : ""
        }
        confirmText="Arquivar"
        cancelText="Cancelar"
      />
    </>
  );
}
