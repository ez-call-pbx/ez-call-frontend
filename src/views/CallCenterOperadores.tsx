/**
 * Call Center Operadores Page
 *
 * CRUD de operadores (agentes) do Call Center.
 *
 * Funcionalidades:
 * - Listagem paginada de operadores
 * - Criação, edição e exclusão com confirmação
 * - Filtros e ordenação
 *
 * @module views/CallCenterOperadores
 */

"use client";

import { useState, useMemo } from "react";
import { useCcAgents } from "@/hooks/use-call-center";
import { AgentTable } from "@/modules/call-center/agents/agent-table";
import { AgentCardGrid } from "@/modules/call-center/agents/agent-card-grid";
import { AgentDialog } from "@/modules/call-center/agents/agent-dialog";
import { AgentFilters } from "@/modules/call-center/agents/agent-filters";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { ViewToggle } from "@/components";
import { PageHeader } from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { ConfirmWithAwareness } from "@/components/Dialog";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { Headphones } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Agent } from "@/types/call-center";

export default function CallCenterOperadores() {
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
  } = useCcAgents();

  const items = useMemo(() => data || [], [data]);
  const [view, setView] = useListViewMode("callcenter.operadores");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Agent | null>(null);

  const handleEdit = (agent: Agent) => {
    setEditingId(agent.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast("Operador excluído.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao excluir.", "error");
    } finally {
      setDeletingItem(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Operadores"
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
              <Headphones size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
            <AgentFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <AgentCardGrid
          agents={items}
          isLoading={isLoading}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      ) : (
        <AgentTable
          agents={items}
          isLoading={isLoading}
          currentSort={sorts}
          onSort={applySort}
          onEdit={handleEdit}
          onDelete={setDeletingItem}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <AgentDialog
        open={dialogOpen}
        agentId={editingId}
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
