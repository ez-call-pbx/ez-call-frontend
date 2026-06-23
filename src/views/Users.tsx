/**
 * Usuários Page
 *
 * Gestão de usuários do sistema.
 *
 * Funcionalidades:
 * - Listagem paginada de usuários
 * - Criação, edição e exclusão com confirmação
 * - Reset de senha e filtros/ordenação
 *
 * @module views/Users
 */

"use client";

import { useState, useMemo } from "react";
import { useUsers } from "@/hooks/use-users";
import { UserTable } from "@/modules/users/user-table";
import { UserCardGrid } from "@/modules/users/user-card-grid";
import { UserDialog } from "@/modules/users/user-dialog";
import { UserFilters } from "@/modules/users/user-filters";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import Pagination from "@/components/Pagination";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { UserPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import type { SystemUser } from "@/types/user";
import { PageHeader } from "@/components/PageHeader";

export default function UsersView() {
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
  } = useUsers();

  const items = useMemo(() => data || [], [data]);
  const [view, setView] = useListViewMode("system.usuarios");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<SystemUser | null>(null);

  const handleEdit = (user: SystemUser) => {
    setEditingId(user.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Usuário excluído.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Usuários"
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
              <UserPlus size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <UserFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />
      {view === "cards" ? (
        <UserCardGrid
          users={items}
          isLoading={isLoading}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <UserTable
          users={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <UserDialog
        open={dialogOpen}
        userId={editingId}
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
