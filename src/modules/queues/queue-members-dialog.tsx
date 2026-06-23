/**
 * QueueMembersDialog
 *
 * Diálogo que exibe e gerencia os membros de uma fila de atendimento.
 * Lista em formato tabela com search, sort, paginação client-side
 * (lista tipicamente <100 membros) e botão de remoção por linha.
 *
 * @module modules/queues/queue-members-dialog
 */

"use client";

import { useState, useMemo } from "react";
import { Trash2, UserCheck, UserPlus } from "lucide-react";
import {
  Dialog,
  Button,
  DataTable,
  ConfirmWithAwareness,
  Tooltip,
} from "@/components";
import InputSearch from "@/components/InputSearch";
import Pagination from "@/components/Pagination";
import Loading from "@/components/Loading";
import { EmptyState } from "@/modules/common";
import {
  useQueueMembers,
  useQueueMemberActions,
} from "@/hooks/use-queues";
import { toast } from "@/lib/toast";
import {
  DndReason,
  normalizeDndReason,
  dndReasonLabel,
} from "@/lib/monitoring/dnd-reasons";
import { AddQueueMembersDialog } from "./add-queue-members-dialog";
import type { Queue, QueueMember } from "@/types/queues";

const PAGE_SIZE = 10;

/**
 * Labels dos device states do Asterisk. Só usados como fallback quando o membro
 * NÃO está em ligação E NÃO está pausado. Combinação real de disponibilidade
 * vem de `deriveMemberStatus` abaixo.
 */
const DEVICE_STATE_LABEL: Record<number, string> = {
  0: "Desconhecido",
  1: "Disponível",
  2: "Em Ligação",
  3: "Ocupado",
  4: "Inválido",
  5: "Indisponível",
  6: "Chamando",
  7: "Falando",
  8: "Em espera",
};

/** Cor do bullet visual por estado. */
type BulletColor = "green" | "yellow" | "gray";

const BULLET_CLASS: Record<BulletColor, string> = {
  green: "bg-green-500",
  yellow: "bg-yellow-500",
  gray: "bg-muted-foreground/40",
};

interface DerivedStatus {
  label: string;
  bullet: BulletColor;
  /** Rank para ordenação (menor = mais "ativo/disponível"). */
  rank: number;
}

/**
 * Combina `incall`, `paused`, `pausedreason` e `status` (device state) num
 * único label + cor — espelhando a regra do EzCall (queueAvailableMembers):
 * disponível ⇔ !paused && !incall && status==1.
 *
 * Códigos do AMI podem vir como string ("0"/"1") ou number — normalizar.
 */
function deriveMemberStatus(member: QueueMember): DerivedStatus {
  const incall = Number(member.incall) === 1;
  const paused = Number(member.paused) === 1;
  const status = Number(member.status);
  const reason = (member.pausedreason ?? "").trim();

  if (incall) {
    return { label: "Em ligação", bullet: "green", rank: 0 };
  }
  if (paused) {
    // O `reason` é o código canônico de DND (ver @/lib/monitoring/dnd-reasons).
    if (normalizeDndReason(reason) === DndReason.LOGOUT) {
      return { label: "Deslogado", bullet: "yellow", rank: 30 };
    }
    // Conhecido → label PT-BR do catálogo; desconhecido/livre → texto cru.
    const label = reason ? dndReasonLabel(reason, { fallbackToRaw: true }) : "";
    return {
      label: label ? `Pausado — ${label}` : "Pausado",
      bullet: "yellow",
      rank: 20,
    };
  }
  if (status === 1) {
    return { label: "Disponível", bullet: "green", rank: 10 };
  }
  return {
    label: DEVICE_STATE_LABEL[status] ?? "Desconhecido",
    bullet: "gray",
    rank: 40 + status,
  };
}

type SortKey = "extension" | "name" | "status";

interface QueueMembersDialogProps {
  queue: Queue | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QueueMembersDialog({
  queue,
  open,
  onOpenChange,
}: QueueMembersDialogProps) {
  const { data: response, isLoading, error } = useQueueMembers(
    open && queue ? queue.extension : null,
  );
  const { removeMember, replaceMembers } = useQueueMemberActions(
    queue?.extension ?? null,
  );

  // Memoizado p/ não recriar `[]` a cada render — senão o useMemo de
  // filtragem/ordenação abaixo invalidaria em todo render.
  const members: QueueMember[] = useMemo(
    () => response?.data ?? [],
    [response?.data],
  );

  const [addOpen, setAddOpen] = useState(false);
  const [deletingMember, setDeletingMember] = useState<QueueMember | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);

  // Estado da tabela (search/sort/page) — client-side, lista é pequena.
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ sortBy: SortKey; sortOrder: "ASC" | "DESC" }>(
    { sortBy: "extension", sortOrder: "ASC" },
  );
  const [page, setPage] = useState(1);

  // Reset (busca + paginação) quando o dialog FECHA. Feito durante o render
  // (padrão oficial do React p/ ajustar estado quando uma prop muda),
  // comparando o `open` atual com o anterior — sem useEffect/cascata.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setSearch("");
      setPage(1);
    }
  }

  const filteredSorted = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term
      ? members.filter(
          (m) =>
            String(m.extension).toLowerCase().includes(term) ||
            (m.name ?? "").toLowerCase().includes(term),
        )
      : members;

    const dir = sort.sortOrder === "ASC" ? 1 : -1;
    const sorted = [...filtered].sort((a, b) => {
      if (sort.sortBy === "extension") {
        const an = Number(a.extension);
        const bn = Number(b.extension);
        if (!Number.isNaN(an) && !Number.isNaN(bn)) return (an - bn) * dir;
        return String(a.extension).localeCompare(String(b.extension)) * dir;
      }
      if (sort.sortBy === "name") {
        return (a.name ?? "").localeCompare(b.name ?? "") * dir;
      }
      // status: usa o rank derivado (incall < disponível < pausa < deslogado < indisponível)
      return (deriveMemberStatus(a).rank - deriveMemberStatus(b).rank) * dir;
    });
    return sorted;
  }, [members, search, sort]);

  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filteredSorted.slice(pageStart, pageStart + PAGE_SIZE);

  const handleSort = (sortBy: string, sortOrder: "ASC" | "DESC") => {
    setSort({ sortBy: sortBy as SortKey, sortOrder });
    setPage(1);
  };

  const handleDelete = async () => {
    if (!deletingMember) return;
    setIsDeleting(true);
    try {
      await removeMember(String(deletingMember.extension));
      toast("Membro removido.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Falha ao remover membro.",
        "error",
      );
    } finally {
      setIsDeleting(false);
      setDeletingMember(null);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={`Membros da Fila: ${queue?.descr || queue?.extension || ""}`}
        maxWidth="4xl"
      >
        <div className="flex items-center justify-between gap-4 pb-4">
          <div className="flex-1">
            <InputSearch
              name="queue-members-search"
              variant="input"
              placeholder="Buscar por ramal ou nome..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onSearch={(value) => {
                setSearch(value);
                setPage(1);
              }}
            />
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => setAddOpen(true)}
            disabled={!queue}
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Adicionar membros
          </Button>
        </div>

        {isLoading ? (
          <Loading message="Carregando membros..." />
        ) : error ? (
          <p className="text-center text-sm text-destructive py-4">
            Erro ao carregar membros da fila.
          </p>
        ) : members.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="Nenhum membro na fila"
            description="Adicione operadores para começar a receber chamadas."
            compact
          />
        ) : filteredSorted.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="Nenhum resultado"
            description={`Nenhum membro corresponde a "${search}".`}
            compact
          />
        ) : (
          <>
            <DataTable.Root>
              <DataTable.Header>
                <DataTable.HeaderRow>
                  <DataTable.HeaderCell
                    sortable
                    sortKey="extension"
                    currentSort={sort}
                    onSort={handleSort}
                  >
                    Ramal
                  </DataTable.HeaderCell>
                  <DataTable.HeaderCell
                    sortable
                    sortKey="name"
                    currentSort={sort}
                    onSort={handleSort}
                  >
                    Nome
                  </DataTable.HeaderCell>
                  <DataTable.HeaderCell
                    sortable
                    sortKey="status"
                    currentSort={sort}
                    onSort={handleSort}
                  >
                    Status
                  </DataTable.HeaderCell>
                  <DataTable.HeaderCell align="right">
                    Ações
                  </DataTable.HeaderCell>
                </DataTable.HeaderRow>
              </DataTable.Header>
              <DataTable.Body>
                {pageRows.map((member) => {
                  const derived = deriveMemberStatus(member);
                  return (
                  <DataTable.Row key={member.extension}>
                    <DataTable.Cell className="font-semibold">
                      {member.extension}
                    </DataTable.Cell>
                    <DataTable.Cell>{member.name || "—"}</DataTable.Cell>
                    <DataTable.Cell>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`inline-block h-2 w-2 rounded-full ${BULLET_CLASS[derived.bullet]}`}
                        />
                        {derived.label}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell align="right">
                      <Tooltip content="Remover da fila">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeletingMember(member)}
                          aria-label={`Remover ${member.extension}`}
                          className="text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    </DataTable.Cell>
                  </DataTable.Row>
                  );
                })}
              </DataTable.Body>
            </DataTable.Root>

            <Pagination
              pagination={{
                page: currentPage,
                limit: PAGE_SIZE,
                total: filteredSorted.length,
                totalPages,
                hasNext: currentPage < totalPages,
                hasPrev: currentPage > 1,
              }}
              onPageChange={setPage}
            />
          </>
        )}
      </Dialog>

      <AddQueueMembersDialog
        queue={queue}
        currentMembers={members}
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={replaceMembers}
      />

      <ConfirmWithAwareness
        open={!!deletingMember}
        onClose={() => setDeletingMember(null)}
        onConfirm={handleDelete}
        title="Remover membro da fila"
        message={
          <>
            Quer mesmo remover o ramal{" "}
            <strong>{deletingMember?.extension}</strong>
            {deletingMember?.name ? ` (${deletingMember.name})` : ""} da fila{" "}
            <strong>{queue?.descr || queue?.extension}</strong>?
          </>
        }
        variant="danger"
        confirmText="Remover"
        isLoading={isDeleting}
      />
    </>
  );
}
