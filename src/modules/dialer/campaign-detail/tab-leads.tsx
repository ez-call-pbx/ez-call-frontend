/**
 * TabLeads — aba "Leads" do detalhe da campanha.
 *
 * Listagem (LeadFilters + LeadTable + Pagination) + botão "Novo lead" (LeadDialog).
 * Lê `list_id` da URL (deep-link da aba Mailing). Filtros em memória (syncUrl:false).
 *
 * @module modules/dialer/campaign-detail/tab-leads
 */

"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Lead } from "@/types/dialer";
import { LeadDetailSheet } from "./lead-detail-sheet";
import { mutate } from "swr";
import { ActionBar } from "@/components/ActionBar";
import { Button } from "@/components/Button";
import { Plus, Download } from "lucide-react";
import { dialerLeadsDownloadUrl } from "@/lib/api/dialer";
import { blockDownloadInDemo } from "@/lib/presentation/demo-guards";
import Pagination from "@/components/Pagination";
import { useDialerLeads } from "@/hooks/use-dialer-leads";
import { useDialerLists } from "@/hooks/use-dialer-lists";
import { useDialerRecycles } from "@/hooks/use-dialer-recycles";
import { recycleOutcomeLabel } from "./attempt-status";
import { LeadTable } from "@/modules/dialer/leads/lead-table";
import { LeadFilters } from "@/modules/dialer/leads/lead-filters";
import { LeadDialog } from "./lead-dialog";

interface TabLeadsProps {
  campaignId: string | number;
}

export function TabLeads({ campaignId }: TabLeadsProps) {
  const searchParams = useSearchParams();
  const listId = searchParams.get("list_id");
  const recycleId = searchParams.get("recycle_id");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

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
    refetch,
  } = useDialerLeads(campaignId, { listId, recycleId });

  const leads = useMemo(() => data ?? [], [data]);

  const { lists } = useDialerLists(campaignId);
  const mailingOptions = useMemo(
    () => lists.map((l) => ({ value: String(l.id), label: l.name })),
    [lists],
  );

  // Opções de rodada de reciclagem p/ o filtro (mesma fonte da aba Reciclagens).
  const { list: recyclesList } = useDialerRecycles(campaignId);
  const recycleOptions = useMemo(
    () =>
      (recyclesList.data ?? []).map((r) => ({
        value: String(r.id),
        label: `#${r.id} — ${(r.criteria ?? []).map((k) => recycleOutcomeLabel(k)).join(", ") || "—"}`,
      })),
    [recyclesList.data],
  );

  const handleCreated = () => {
    refetch();
    // Atualiza a listagem de mailings (lista nova + lead_count) nas duas visões.
    mutate(
      (key) =>
        typeof key === "string" &&
        key.startsWith(`/dialer/campaigns/${campaignId}/lists/`),
    );
  };

  const handleDownload = () => {
    if (blockDownloadInDemo()) return;
    window.open(dialerLeadsDownloadUrl(campaignId, filters), "_blank");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">Leads</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Leads são os contatos que serão ligados pelo discador. Cada lead
            pertence a um mailing.
          </p>
        </div>
        <ActionBar className="!w-auto">
          <Button
            variant="primary"
            size="md"
            onClick={() => setDialogOpen(true)}
          >
            <Plus size={16} /> Novo lead
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={handleDownload}
          >
            <Download size={16} /> Exportar
          </Button>
          <LeadFilters
            filters={filters}
            activeCount={activeFiltersCount}
            onApply={applyFilters}
            onClear={clearFilters}
            mailingOptions={mailingOptions}
            recycleOptions={recycleOptions}
          />
        </ActionBar>
      </div>

      <LeadTable
        leads={leads}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
        onRowClick={setSelectedLead}
      />

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <LeadDialog
        open={dialogOpen}
        campaignId={campaignId}
        onOpenChange={setDialogOpen}
        onCreated={handleCreated}
      />

      <LeadDetailSheet
        campaignId={campaignId}
        lead={selectedLead}
        isOpen={selectedLead !== null}
        onClose={() => setSelectedLead(null)}
      />
    </div>
  );
}
