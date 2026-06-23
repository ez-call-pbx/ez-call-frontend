/**
 * LeadTable — tabela paginada de leads de uma campanha.
 *
 * Read-only no MVP do Escopo B. Colunas:
 *   - Nome / Documento (1 célula com 2 linhas)
 *   - Status (badge semântico por LeadStatus)
 *   - Telefones (count + ✓ se algum foi answered)
 *   - Tentativas (attempts_count)
 *   - Última atividade (last_attempt_at ou updated_at)
 *
 * Clicar na linha abre o LeadDetailSheet (Dados + Histórico).
 *
 * @module modules/dialer/leads/lead-table
 */

"use client";

import { DataTable } from "@/components/DataTable";
import { Badge } from "@/components/Badge";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Users, CheckCircle2 } from "lucide-react";
import type { Lead } from "@/types/dialer";
import { LEAD_STATUS_LABEL, LEAD_STATUS_CLASSES } from "./lead-status";

interface LeadTableProps {
  leads: Lead[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onRowClick?: (lead: Lead) => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function LeadTable({
  leads,
  isLoading = false,
  currentSort,
  onSort,
  onRowClick,
}: LeadTableProps) {
  if (!isLoading && leads.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Nenhum lead"
        description="Esta campanha ainda não tem leads. Importe um mailing pela aba Mailing."
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Lead
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="status"
            currentSort={currentSort}
            onSort={onSort}
          >
            Status
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Mailing</DataTable.HeaderCell>
          <DataTable.HeaderCell>Telefones</DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable={!!onSort}
            sortKey="attempts_count"
            currentSort={currentSort}
            onSort={onSort}
          >
            Tentativas
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            sortable={!!onSort}
            sortKey="last_attempt_at"
            currentSort={currentSort}
            onSort={onSort}
          >
            Última atividade
          </DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-40" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-20" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-28" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-8 ml-auto" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-24" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : leads.map((lead) => {
              const phones = lead.phones ?? [];
              const hasAnswered = phones.some((p) => p.status === "ANSWERED");
              return (
                <DataTable.Row
                  key={lead.id}
                  onClick={onRowClick ? () => onRowClick(lead) : undefined}
                  className={onRowClick ? "cursor-pointer" : undefined}
                >
                  <DataTable.Cell>
                    <div>
                      <span className="text-sm font-medium text-foreground">
                        {lead.name ?? (
                          <em className="text-muted-foreground">sem nome</em>
                        )}
                      </span>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {lead.document ?? lead.email ?? `#${lead.id}`}
                      </p>
                    </div>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${LEAD_STATUS_CLASSES[lead.status]}`}
                    >
                      {LEAD_STATUS_LABEL[lead.status]}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    {lead.list ? (
                      <span className="inline-flex items-center gap-1.5 text-sm text-foreground">
                        {lead.list.name}
                        {lead.list.archived_at && (
                          <Badge variant="secondary" className="opacity-30">
                            Arquivado
                          </Badge>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </DataTable.Cell>
                  <DataTable.Cell>
                    {phones.length === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-foreground">
                          {phones.length}
                        </span>
                        {hasAnswered && (
                          <CheckCircle2
                            size={14}
                            className="text-emerald-600 dark:text-emerald-400"
                          />
                        )}
                      </div>
                    )}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <span className="text-sm text-foreground">
                      {lead.attempts_count}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(lead.last_attempt_at ?? lead.updated_at)}
                    </span>
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
