/**
 * Call Center Projetos Page
 *
 * CRUD de projetos (campanhas) do Call Center.
 *
 * Funcionalidades:
 * - Listagem paginada de projetos
 * - Criação, edição e exclusão com confirmação
 * - Filtros e ordenação
 *
 * @module views/CallCenterProjetos
 */

"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useCcProjects } from "@/hooks/use-call-center";
import { ProjectTable } from "@/modules/call-center/projects/project-table";
import { ProjectCardGrid } from "@/modules/call-center/projects/project-card-grid";
import { ProjectDialog } from "@/modules/call-center/projects/project-dialog";
import { ProjectFilters } from "@/modules/call-center/projects/project-filters";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { PageHeader } from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { FolderPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Project } from "@/types/call-center";

export default function CallCenterProjetos() {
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
  } = useCcProjects();

  const items = useMemo(() => data || [], [data]);
  const router = useRouter();
  const [view, setView] = useListViewMode("callcenter.projetos");

  const handleViewSummary = (project: Project) => {
    router.push(`/call-center/projects/${project.id}/summary`);
  };

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Project | null>(null);

  const handleEdit = (project: Project) => {
    setEditingId(project.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Projeto excluído.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Projetos"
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
              <FolderPlus size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <ProjectFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <ProjectCardGrid
          projects={items}
          isLoading={isLoading}
          onViewSummary={handleViewSummary}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <ProjectTable
          projects={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onViewSummary={handleViewSummary}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <ProjectDialog
        open={dialogOpen}
        projectId={editingId}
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
