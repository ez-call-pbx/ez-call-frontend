/**
 * PBX Departamentos Page
 *
 * CRUD de departamentos do PABX.
 *
 * Funcionalidades:
 * - Listagem paginada de departamentos
 * - Criação, edição e exclusão com confirmação
 * - Filtros e ordenação
 *
 * @module views/PbxDepartamentos
 */

"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { usePbxDepartments } from "@/hooks/use-pbx";
import { DepartmentTable } from "@/modules/pbx/departments/department-table";
import { DepartmentDialog } from "@/modules/pbx/departments/department-dialog";
import { DepartmentFilters } from "@/modules/pbx/departments/department-filters";
import { DepartmentCardGrid } from "@/modules/pbx/departments/department-card-grid";
import { Button, ViewToggle } from "@/components";
import { ActionBar } from "@/components/ActionBar";
import Pagination from "@/components/Pagination";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { Building2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import type { Department } from "@/types/pbx";

export default function PbxDepartamentos() {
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
  } = usePbxDepartments();

  const items = useMemo(() => data || [], [data]);
  const router = useRouter();
  const [view, setView] = useListViewMode("pbx.departamentos");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Department | null>(null);

  const handleViewSummary = (dept: Department) => {
    router.push(`/pbx/departments/${dept.id}/summary`);
  };

  const handleEdit = (dept: Department) => {
    setEditingId(dept.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Departamento excluído.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Departamentos"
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
              <Building2 size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <DepartmentFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <DepartmentCardGrid
          departments={items}
          isLoading={isLoading}
          onViewSummary={handleViewSummary}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <DepartmentTable
          departments={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onViewSummary={handleViewSummary}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <DepartmentDialog
        open={dialogOpen}
        departmentId={editingId}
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
