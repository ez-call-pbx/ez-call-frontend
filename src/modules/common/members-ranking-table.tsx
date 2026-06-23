"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components";
import { MembersTable } from "./members-table";
import { AllMembersDialog } from "./all-members-dialog";
import type { MemberRankRow, MemberMetricColumn } from "./members-table";

/**
 * MembersRankingTable — ranking de membros de uma entidade agregada
 * (ramais do depto / agentes do projeto / membros da fila).
 *
 * Por padrão renderiza a lista inteira (comportamento legado, usado pela Fila).
 * Quando `topN` é definido e a lista excede topN, mostra só os top N inline +
 * botão "Ver todos" que abre o `AllMembersDialog` (lista completa, buscável e
 * paginada). Mantém a aba "Resumo" enxuta em deptos/projetos com muitos membros.
 *
 * @module modules/common/members-ranking-table
 */

export type { MemberRankRow, MemberMetricColumn } from "./members-table";

interface Props {
  members: MemberRankRow[];
  metrics: MemberMetricColumn[];
  /** Rótulo da 1ª coluna (identidade). Default "Membro". */
  identityLabel?: string;
  /** Mostrar a coluna de status ao vivo. Default true. */
  showStatus?: boolean;
  isLoading?: boolean;
  emptyMessage?: string;
  /** Quando definido, mostra só os top N inline + botão "Ver todos" (modal). */
  topN?: number;
  /** Título do modal "Ver todos". Default "Todos os membros". */
  dialogTitle?: string;
  /** Substantivo plural p/ o botão "Ver todos os N {itemNoun}". Default "membros". */
  itemNoun?: string;
}

export function MembersRankingTable({
  members,
  metrics,
  identityLabel = "Membro",
  showStatus = true,
  isLoading = false,
  emptyMessage = "Nenhum membro com dados no período.",
  topN,
  dialogTitle = "Todos os membros",
  itemNoun = "membros",
}: Props) {
  const [showAll, setShowAll] = useState(false);

  const hasMore = typeof topN === "number" && members.length > topN;
  const visible = hasMore ? members.slice(0, topN) : members;

  return (
    <>
      <MembersTable
        members={visible}
        metrics={metrics}
        identityLabel={identityLabel}
        showStatus={showStatus}
        isLoading={isLoading}
        emptyMessage={emptyMessage}
      />

      {hasMore && (
        <div className="mt-3 flex justify-center">
          <Button variant="link" size="sm" onClick={() => setShowAll(true)}>
            Ver todos os {members.length} {itemNoun}
            <ChevronRight className="ml-0.5 h-4 w-4" />
          </Button>
        </div>
      )}

      {hasMore && (
        <AllMembersDialog
          open={showAll}
          onOpenChange={setShowAll}
          title={dialogTitle}
          members={members}
          metrics={metrics}
          identityLabel={identityLabel}
          showStatus={showStatus}
        />
      )}
    </>
  );
}
