"use client";

import { useMemo, useState } from "react";
import { Dialog } from "@/components";
import InputSearch from "@/components/InputSearch";
import Pagination from "@/components/Pagination";
import { MembersTable } from "./members-table";
import type { MemberRankRow, MemberMetricColumn } from "./members-table";

/**
 * AllMembersDialog — modal com a lista COMPLETA de membros (ramais/agentes) que
 * tiveram atividade no dia, com busca + paginação client-side. Aberto pelo
 * botão "Ver todos" do MembersRankingTable quando a lista excede o topN.
 *
 * A lista chega pré-ordenada (total desc) e já filtrada (só com atividade) do
 * backend; aqui só buscamos/paginamos em memória (cabe — é "quem produziu hoje").
 *
 * @module modules/common/all-members-dialog
 */

const PAGE_SIZE = 10;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  members: MemberRankRow[];
  metrics: MemberMetricColumn[];
  identityLabel?: string;
  showStatus?: boolean;
}

export function AllMembersDialog({
  open,
  onOpenChange,
  title,
  members,
  metrics,
  identityLabel,
  showStatus = true,
}: Props) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return members;
    return members.filter(
      (m) =>
        (m.name ?? "").toLowerCase().includes(term) ||
        m.extension.toLowerCase().includes(term),
    );
  }, [members, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} maxWidth="3xl">
      <div className="pb-4">
        <InputSearch
          name="all-members-search"
          variant="input"
          placeholder="Buscar por nome ou ramal..."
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

      <MembersTable
        members={pageRows}
        metrics={metrics}
        identityLabel={identityLabel}
        showStatus={showStatus}
        emptyMessage="Nenhum resultado para a busca."
      />

      {totalPages > 1 && (
        <div className="pt-4">
          <Pagination
            pagination={{
              page: currentPage,
              limit: PAGE_SIZE,
              total: filtered.length,
              totalPages,
              hasNext: currentPage < totalPages,
              hasPrev: currentPage > 1,
            }}
            onPageChange={setPage}
          />
        </div>
      )}
    </Dialog>
  );
}
