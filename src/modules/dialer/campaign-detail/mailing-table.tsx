/**
 * MailingTable — listagem unificada de mailings (1 linha por lista, fundida com
 * o import mais recente). Reusa ImportStatus (badge + polling). Substitui o par
 * ListSection + ImportTable.
 *
 * Colunas dedicadas de métricas (comparáveis entre listas) — ordenáveis
 * client-side (poucas listas por campanha, sem ida ao servidor): Contatos,
 * Discados, Contato (taxa), Concl., Esgot., TMA. Métricas secundárias
 * (tent./lead, pendentes, %discado) ficam em tooltip.
 *
 * @module modules/dialer/campaign-detail/mailing-table
 */

"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { Button } from "@/components/Button";
import { RowActionsMenu } from "@/components";
import { Tooltip } from "@/components/Tooltip";
import { Badge } from "@/components/Badge";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Mail, CheckCircle2, AlertTriangle, Trash2, Archive, ArchiveRestore, Users, Clock } from "lucide-react";
import { ImportStatus } from "./import-status";
import type { MailingListItem, Import } from "@/types/dialer";

interface MailingTableProps {
  mailings: MailingListItem[];
  isLoading?: boolean;
  /** Estamos vendo os arquivados? Muda as ações disponíveis por linha. */
  showingArchived?: boolean;
  onActivate: (im: Import) => void;
  onViewErrors: (im: Import) => void;
  onViewLeads: (m: MailingListItem) => void;
  onDelete: (m: MailingListItem) => void;
  onArchive: (m: MailingListItem) => void;
  onRestore: (m: MailingListItem) => void;
}

function formatDate(iso: string | null) {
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

/** Taxa 0..1 → "NN%". */
function pct(rate: number) {
  return `${Math.round((rate ?? 0) * 100)}%`;
}

/** Segundos → "Xm SSs" / "Ss" / "—". */
function formatTalk(seconds: number) {
  if (!seconds || seconds <= 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m${s.toString().padStart(2, "0")}s` : `${s}s`;
}

/** Cor do texto da taxa de contato por faixa de qualidade (verde/âmbar/vermelho). */
function contactRateClass(rate: number) {
  if (rate >= 0.5) return "text-green-700 dark:text-green-400";
  if (rate >= 0.25) return "text-amber-700 dark:text-amber-500";
  return "text-red-700 dark:text-red-400";
}

/** Accessors numéricos para ordenação client-side das colunas de métrica. */
const SORT_ACCESSORS: Record<string, (m: MailingListItem) => number> = {
  total: (m) => m.metrics?.total ?? m.lead_count ?? 0,
  dialed: (m) => m.metrics?.dialed ?? 0,
  contact: (m) => m.metrics?.contact_rate ?? 0,
  completed: (m) => m.metrics?.completed ?? 0,
  exhausted: (m) => m.metrics?.exhausted ?? 0,
  tma: (m) => m.metrics?.talk_avg_seconds ?? 0,
};

export function MailingTable({
  mailings,
  isLoading = false,
  showingArchived = false,
  onActivate,
  onViewErrors,
  onViewLeads,
  onDelete,
  onArchive,
  onRestore,
}: MailingTableProps) {
  const [sort, setSort] = useState<{ sortBy: string; sortOrder: "ASC" | "DESC" }>({
    sortBy: "",
    sortOrder: "DESC",
  });

  const handleSort = (sortBy: string, sortOrder: "ASC" | "DESC") =>
    setSort({ sortBy, sortOrder });

  const sorted = useMemo(() => {
    const acc = SORT_ACCESSORS[sort.sortBy];
    if (!acc) return mailings; // sem ordenação ativa → ordem original (id desc)
    const dir = sort.sortOrder === "ASC" ? 1 : -1;
    return [...mailings].sort((a, b) => (acc(a) - acc(b)) * dir);
  }, [mailings, sort]);

  if (!isLoading && mailings.length === 0) {
    return (
      <EmptyState
        icon={Mail}
        title={showingArchived ? "Nenhum mailing arquivado" : "Nenhum mailing"}
        description={
          showingArchived
            ? "Mailings arquivados aparecem aqui."
            : "Crie um mailing importando um arquivo de contatos."
        }
      />
    );
  }

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell>Mailing</DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable
            sortKey="total"
            currentSort={sort}
            onSort={handleSort}
          >
            Contatos
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable
            sortKey="dialed"
            currentSort={sort}
            onSort={handleSort}
          >
            Discados
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable
            sortKey="contact"
            currentSort={sort}
            onSort={handleSort}
          >
            Contato
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable
            sortKey="completed"
            currentSort={sort}
            onSort={handleSort}
          >
            Concl.
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable
            sortKey="exhausted"
            currentSort={sort}
            onSort={handleSort}
          >
            Esgot.
          </DataTable.HeaderCell>
          <DataTable.HeaderCell
            align="right"
            sortable
            sortKey="tma"
            currentSort={sort}
            onSort={handleSort}
          >
            TMA
          </DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {isLoading
          ? Array.from({ length: 3 }).map((_, i) => (
              <DataTable.Row key={`skel-${i}`}>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-48" />
                </DataTable.Cell>
                <DataTable.Cell>
                  <SkeletonBar className="h-4 w-28" />
                </DataTable.Cell>
                {Array.from({ length: 6 }).map((__, j) => (
                  <DataTable.Cell key={`m-${j}`} align="right">
                    <SkeletonBar className="h-4 w-10 ml-auto" />
                  </DataTable.Cell>
                ))}
                <DataTable.Cell align="right">
                  <SkeletonBar className="h-4 w-20 ml-auto" />
                </DataTable.Cell>
              </DataTable.Row>
            ))
          : sorted.map((m) => {
              const im = m.import;
              const mt = m.metrics;
              const has = !!mt && mt.total > 0;
              const dialPct = has && mt.total > 0 ? mt.dialed / mt.total : 0;
              const complPct = has && mt.total > 0 ? mt.completed / mt.total : 0;
              const dash = (
                <span className="text-xs text-muted-foreground">—</span>
              );
              return (
                <DataTable.Row key={m.id}>
                  <DataTable.Cell>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {m.name}
                        </span>
                        {m.archived_at && (
                          <Badge variant="secondary">Arquivado</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        #{m.id} • {formatDate(im?.created_at ?? m.created_at)}
                      </p>
                    </div>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    {/* Badge de ESTADO EFETIVO do mailing (não jargão de import): Ativo / Pronto /
                        Concluído; processando/falhou mantém o ImportStatus (com polling). */}
                    {!im ? (
                      <span className="text-xs text-muted-foreground">Sem import</span>
                    ) : im.status === "COMPLETED" ? (
                      <div className="flex flex-col gap-1">
                        {im.activated_at ? (
                          <>
                            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-400">
                              <CheckCircle2 size={12} /> Ativo
                            </span>
                            <span className="text-xs text-muted-foreground">
                              ativada em {formatDate(im.activated_at)}
                            </span>
                          </>
                        ) : im.can_activate ? (
                          <>
                            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                              <Clock size={12} /> Pronto para ativar
                            </span>
                            <span className="text-xs text-muted-foreground">
                              aguardando liberação
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                              <CheckCircle2 size={12} /> Concluído
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {im.valid_rows} válida(s)
                            </span>
                          </>
                        )}
                      </div>
                    ) : (
                      <ImportStatus importItem={im} />
                    )}
                  </DataTable.Cell>
                  {/* Contatos = leads REAIS da lista (lead_count/total), não as linhas do
                      import (que ficam stale quando leads são add/removidos depois). */}
                  <DataTable.Cell align="right">
                    <span className="text-sm font-medium tabular-nums text-foreground">
                      {mt?.total ?? m.lead_count ?? 0}
                    </span>
                  </DataTable.Cell>
                  {/* Discados = leads com ≥1 tentativa (+ % do total). Tooltip: esforço. */}
                  <DataTable.Cell align="right">
                    {has ? (
                      <Tooltip
                        content={
                          <span className="text-xs">
                            {mt.attempts_per_lead} tent./lead · {mt.attempts}{" "}
                            tentativa(s) · {mt.pending} pendente(s)
                          </span>
                        }
                      >
                        <span className="cursor-default text-sm tabular-nums">
                          {mt.dialed}
                          <span className="ml-1 text-xs text-muted-foreground">
                            ({pct(dialPct)})
                          </span>
                        </span>
                      </Tooltip>
                    ) : (
                      dash
                    )}
                  </DataTable.Cell>
                  {/* Contato = contatados/discados, colorido por faixa de qualidade. */}
                  <DataTable.Cell align="right">
                    {has && mt.dialed > 0 ? (
                      <span
                        className={`text-sm font-medium tabular-nums ${contactRateClass(mt.contact_rate)}`}
                      >
                        {pct(mt.contact_rate)}
                      </span>
                    ) : (
                      dash
                    )}
                  </DataTable.Cell>
                  {/* Concl. = leads COMPLETED (+ % do total). */}
                  <DataTable.Cell align="right">
                    {has ? (
                      <span className="text-sm tabular-nums">
                        {mt.completed}
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({pct(complPct)})
                        </span>
                      </span>
                    ) : (
                      dash
                    )}
                  </DataTable.Cell>
                  {/* Esgot. = leads INVALID (terminais sem contato). */}
                  <DataTable.Cell align="right">
                    {has ? (
                      <span className="text-sm tabular-nums">{mt.exhausted}</span>
                    ) : (
                      dash
                    )}
                  </DataTable.Cell>
                  {/* TMA = tempo médio de fala das atendidas. */}
                  <DataTable.Cell align="right">
                    {has && mt.talk_avg_seconds > 0 ? (
                      <span className="text-sm tabular-nums">
                        {formatTalk(mt.talk_avg_seconds)}
                      </span>
                    ) : (
                      dash
                    )}
                  </DataTable.Cell>
                  <DataTable.Cell align="right">
                    <div className="flex items-center justify-end gap-2">
                      {im && im.invalid_rows > 0 && (
                        <Tooltip content="Ver linhas rejeitadas">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onViewErrors(im)}
                          >
                            <AlertTriangle size={14} />
                            {im.invalid_rows}
                          </Button>
                        </Tooltip>
                      )}
                      {im && im.can_activate && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => onActivate(im)}
                        >
                          Liberar leads
                        </Button>
                      )}
                      <RowActionsMenu
                        actions={[
                          {
                            icon: Users,
                            label: "Ver leads",
                            onClick: () => onViewLeads(m),
                          },
                          ...(m.archived_at
                            ? [
                                {
                                  icon: ArchiveRestore,
                                  label: "Restaurar",
                                  onClick: () => onRestore(m),
                                },
                              ]
                            : m.can_delete
                              ? [
                                  {
                                    icon: Trash2,
                                    label: "Excluir",
                                    variant: "danger" as const,
                                    onClick: () => onDelete(m),
                                  },
                                ]
                              : [
                                  {
                                    icon: Archive,
                                    label: "Arquivar",
                                    onClick: () => onArchive(m),
                                  },
                                ]),
                        ]}
                      />
                    </div>
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })}
      </DataTable.Body>
    </DataTable.Root>
  );
}
