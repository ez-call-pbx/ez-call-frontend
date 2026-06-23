"use client";

import { useRouter } from "next/navigation";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "./empty-state";
import { LiveStatusBadge } from "./live-status-badge";

/**
 * MembersTable — renderizador puro do ranking de membros (ramais do depto /
 * agentes do projeto / membros da fila). Linha clicável navega ao resumo
 * individual (row.link). Colunas de métrica configuráveis.
 *
 * Sem topN nem modal: o fatiamento "Top N + Ver todos" fica no wrapper
 * `MembersRankingTable`, e a lista paginada/buscável no `AllMembersDialog` —
 * ambos reusam ESTE renderizador, evitando duplicar a renderização da linha.
 *
 * @module modules/common/members-table
 */

export interface MemberRankRow {
  id: string;
  name: string | null;
  extension: string;
  link: string;
  live_status?: string | null;
  [key: string]: unknown;
}

export interface MemberMetricColumn {
  label: string;
  /** Render do valor da célula a partir da linha. */
  value: (row: MemberRankRow) => React.ReactNode;
  align?: "left" | "right";
}

interface Props {
  members: MemberRankRow[];
  metrics: MemberMetricColumn[];
  /** Rótulo da 1ª coluna (identidade). Default "Membro". */
  identityLabel?: string;
  /** Mostrar a coluna de status ao vivo. Default true. */
  showStatus?: boolean;
  isLoading?: boolean;
  emptyMessage?: string;
}

export function MembersTable({
  members,
  metrics,
  identityLabel = "Membro",
  showStatus = true,
  isLoading = false,
  emptyMessage = "Nenhum membro com dados no período.",
}: Props) {
  const router = useRouter();

  if (!isLoading && members.length === 0) {
    return <EmptyState title={emptyMessage} />;
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>{identityLabel}</DataTable.HeaderCell>
          {showStatus && <DataTable.HeaderCell>Status</DataTable.HeaderCell>}
          {metrics.map((m) => (
            <DataTable.HeaderCell key={m.label} align={m.align ?? "right"}>
              {m.label}
            </DataTable.HeaderCell>
          ))}
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {members.map((row) => (
          <DataTable.Row
            key={row.id ?? row.extension}
            onClick={() => router.push(row.link)}
            className="cursor-pointer"
          >
            <DataTable.Cell>
              <div className="flex flex-col">
                <span className="font-medium text-foreground">{row.name ?? row.extension}</span>
                <span className="text-xs text-muted-foreground">Ramal {row.extension}</span>
              </div>
            </DataTable.Cell>
            {showStatus && (
              <DataTable.Cell>
                <LiveStatusBadge status={row.live_status} />
              </DataTable.Cell>
            )}
            {metrics.map((m) => (
              <DataTable.Cell key={m.label} align={m.align ?? "right"}>
                {m.value(row)}
              </DataTable.Cell>
            ))}
          </DataTable.Row>
        ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
