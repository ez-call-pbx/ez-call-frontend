/**
 * Lista Telefônica Page
 *
 * Gestão de contatos da lista telefônica corporativa.
 *
 * Funcionalidades:
 * - Listagem paginada de contatos
 * - Criação, edição e exclusão com confirmação
 * - Filtros e ordenação
 *
 * @module views/PhoneList
 */

"use client";

import { useState, useMemo } from "react";
import { usePhoneList } from "@/hooks/use-phone-list";
import { PhoneListTable } from "@/modules/phone-list/phone-list-table";
import { PhoneListCardGrid } from "@/modules/phone-list/phone-list-card-grid";
import { PhoneListDialog } from "@/modules/phone-list/phone-list-dialog";
import { PhoneListFilters } from "@/modules/phone-list/phone-list-filters";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import Pagination from "@/components/Pagination";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { BookPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import type { PhoneContact } from "@/types/phone-list";
import { PageHeader } from "@/components/PageHeader";

export default function PhoneListView() {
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
  } = usePhoneList();

  const items = useMemo(() => data || [], [data]);
  const [view, setView] = useListViewMode("phone_list.contatos");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<PhoneContact | null>(null);

  const handleEdit = (contact: PhoneContact) => {
    setEditingId(contact.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Contato excluído.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Lista Telefônica"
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
              <BookPlus size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <PhoneListFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />
      {view === "cards" ? (
        <PhoneListCardGrid
          contacts={items}
          isLoading={isLoading}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <PhoneListTable
          contacts={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <PhoneListDialog
        open={dialogOpen}
        contactId={editingId}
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
