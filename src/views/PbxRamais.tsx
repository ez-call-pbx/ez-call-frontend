/**
 * PBX Ramais Page
 *
 * CRUD de ramais do PABX.
 *
 * Funcionalidades:
 * - Listagem paginada de ramais
 * - Criação, edição e exclusão com confirmação
 * - Filtros e ordenação por colunas
 *
 * @module views/PbxRamais
 */

"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { usePbxExtensions } from "@/hooks/use-pbx";
import { ExtensionTable } from "@/modules/pbx/extensions/extension-table";
import { ExtensionDialog } from "@/modules/pbx/extensions/extension-dialog";
import { ExtensionFilters } from "@/modules/pbx/extensions/extension-filters";
import { Button, ViewToggle } from "@/components";
import { ActionBar } from "@/components/ActionBar";
import Pagination from "@/components/Pagination";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { Phone } from "lucide-react";
import { toast } from "@/lib/toast";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { ExtensionCardGrid } from "@/modules/pbx/extensions/extension-card-grid";
import type { Extension } from "@/types/pbx";

export default function PbxRamais() {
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
  } = usePbxExtensions();

  const items = useMemo(() => data || [], [data]);
  const router = useRouter();

  const [view, setView] = useListViewMode("pbx.ramais");

  const [dialogOpen, setDialogOpen] = useState(false);
  // extensionId stores the extension STRING (e.g., "1001"), not a UUID
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Extension | null>(null);

  const handleEdit = (ext: Extension) => {
    setEditingId(ext.extension);
    setDialogOpen(true);
  };

  const handleViewSummary = (ext: Extension) => {
    router.push(`/pbx/extensions/${ext.extension}/summary`);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.extension);
      toast("Ramal excluído.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Ramais"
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
              <Phone size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <ExtensionFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <ExtensionCardGrid
          extensions={items}
          isLoading={isLoading}
          onViewSummary={handleViewSummary}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <ExtensionTable
          extensions={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onViewSummary={handleViewSummary}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <ExtensionDialog
        open={dialogOpen}
        extensionId={editingId}
        onOpenChange={setDialogOpen}
      />

      <ConfirmWithAwareness
        open={!!deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDeleteConfirm}
        title="Confirmar exclusão"
        message={
          <>
            Quer mesmo excluir o ramal{" "}
            <strong>
              {deletingItem?.extension} — {deletingItem?.name}
            </strong>
            ? Essa ação não pode ser desfeita.
          </>
        }
        variant="danger"
        confirmText="Excluir"
      />
    </>
  );
}
