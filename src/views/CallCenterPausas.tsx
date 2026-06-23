/**
 * Call Center Pausas Page
 *
 * CRUD de tipos de pausa do Call Center.
 *
 * Funcionalidades:
 * - Listagem paginada de pausas
 * - Criação, edição e exclusão com confirmação
 * - Filtros e ordenação
 *
 * @module views/CallCenterPausas
 */

"use client";

import { useState, useMemo } from "react";
import { useCcPauses } from "@/hooks/use-call-center";
import { PauseTable } from "@/modules/call-center/pauses/pause-table";
import { PauseCardGrid } from "@/modules/call-center/pauses/pause-card-grid";
import { PauseDialog } from "@/modules/call-center/pauses/pause-dialog";
import { PauseFilters } from "@/modules/call-center/pauses/pause-filters";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { PageHeader } from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { Pause as PauseIcon } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Pause } from "@/types/call-center";

export default function CallCenterPausas() {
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
    deleteAction,
  } = useCcPauses();

  const items = useMemo(() => data || [], [data]);
  const [view, setView] = useListViewMode("callcenter.pausas");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Pause | null>(null);

  const handleEdit = (pause: Pause) => {
    setEditingId(pause.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Pausa excluída.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Pausas"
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
              <PauseIcon size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <PauseFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <PauseCardGrid
          pauses={items}
          isLoading={isLoading}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <PauseTable
          pauses={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <PauseDialog
        open={dialogOpen}
        pauseId={editingId}
        onOpenChange={setDialogOpen}
      />

      <ConfirmWithAwareness
        open={!!deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDeleteConfirm}
        title="Confirmar exclusão"
        message={
          <>
            Quer mesmo excluir <strong>{deletingItem?.name}</strong>? Essa ação
            não pode ser desfeita.
          </>
        }
        variant="danger"
        confirmText="Excluir"
      />
    </>
  );
}
