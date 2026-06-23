/**
 * Gestão de Filas Page
 *
 * Listagem e gestão das filas de atendimento.
 *
 * Funcionalidades:
 * - Tabela paginada de filas (com contador de membros)
 * - Criar nova fila (POST)
 * - Editar fila existente (PUT) — campos essenciais + avançados
 * - Excluir fila com cascata (DELETE)
 * - Gerenciar membros da fila (Dialog dedicado)
 *
 * @module views/QueuesFilas
 */

"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueues, useQueueActions } from "@/hooks/use-queues";
import { useListViewMode } from "@/hooks/use-list-view-mode";
import { QueueTable } from "@/modules/queues/queue-table";
import { QueueCardGrid } from "@/modules/queues/queue-card-grid";
import { QueueMembersDialog } from "@/modules/queues/queue-members-dialog";
import { QueueFormDialog } from "@/modules/queues/queue-form-dialog";
import { Button, ConfirmWithAwareness, ViewToggle } from "@/components";
import { ActionBar } from "@/components/ActionBar";
import Pagination from "@/components/Pagination";
import { PageHeader } from "@/components/PageHeader";
import { List } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Queue } from "@/types/queues";

export default function QueuesFilas() {
  const router = useRouter();
  const { data, isLoading, pagination, goToPage } = useQueues();
  const { deleteQueue } = useQueueActions();

  const [selectedQueue, setSelectedQueue] = useState<Queue | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingExtension, setEditingExtension] = useState<string | null>(null);

  const [deletingQueue, setDeletingQueue] = useState<Queue | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const queues = useMemo(() => data ?? [], [data]);
  const [view, setView] = useListViewMode("queues.filas");

  const handleViewSummary = (queue: Queue) =>
    router.push(`/queues/${queue.extension}/summary`);

  const handleViewMembers = (queue: Queue) => {
    setSelectedQueue(queue);
    setMembersOpen(true);
  };

  const handleCreate = () => {
    setEditingExtension(null);
    setFormOpen(true);
  };

  const handleEdit = (queue: Queue) => {
    setEditingExtension(String(queue.extension));
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingQueue) return;
    setIsDeleting(true);
    try {
      const result = await deleteQueue(String(deletingQueue.extension));
      const removed = result?.members_removed ?? 0;
      toast(
        removed > 0
          ? `Fila excluída (${removed} membro(s) removido(s)).`
          : "Fila excluída.",
        "success",
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Erro ao excluir fila.",
        "error",
      );
    } finally {
      setIsDeleting(false);
      setDeletingQueue(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Gestão de Filas"
        actions={
          <ActionBar>
            <Button variant="primary" size="md" onClick={handleCreate}>
              <List size={18} /> Novo
            </Button>
            <ActionBar.Separator />
            <ViewToggle value={view} onChange={setView} />
          </ActionBar>
        }
      />

      {view === "cards" ? (
        <QueueCardGrid
          queues={queues}
          isLoading={isLoading}
          onViewSummary={handleViewSummary}
          onViewMembers={handleViewMembers}
          onEdit={handleEdit}
          onDelete={setDeletingQueue}
        />
      ) : (
        <QueueTable
          queues={queues}
          isLoading={isLoading}
          onViewSummary={handleViewSummary}
          onViewMembers={handleViewMembers}
          onEdit={handleEdit}
          onDelete={setDeletingQueue}
        />
      )}

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <QueueMembersDialog
        queue={selectedQueue}
        open={membersOpen}
        onOpenChange={setMembersOpen}
      />

      <QueueFormDialog
        open={formOpen}
        editingExtension={editingExtension}
        onOpenChange={setFormOpen}
      />

      <ConfirmWithAwareness
        open={!!deletingQueue}
        onClose={() => setDeletingQueue(null)}
        onConfirm={handleDelete}
        title="Excluir fila"
        message={
          <>
            Quer mesmo excluir a fila{" "}
            <strong>{deletingQueue?.descr || deletingQueue?.extension}</strong>?{" "}
            {(deletingQueue?.members_count ?? 0) > 0 && (
              <>
                <br />
                <span className="text-amber-600">
                  Atenção: {deletingQueue?.members_count} membro(s) serão
                  removidos junto.
                </span>
              </>
            )}
          </>
        }
        variant="danger"
        confirmText="Excluir fila"
        isLoading={isDeleting}
      />
    </>
  );
}
