"use client";

/**
 * LeadDetailSheet — "Lead 360": SlideOver com header de perfil persistente + abas
 * Histórico (timeline) e Dados (identificação + campos + tabulação). Read-only.
 * `initialTab` define qual aba abre (vem do menu "⋮" da linha).
 *
 * @module modules/dialer/campaign-detail/lead-detail-sheet
 */

import SlideOver from "@/components/SlideOver";
import { Tabs } from "@/components/Tabs";
import { History, FileText } from "lucide-react";
import { LeadHistoryTab } from "./lead-history-tab";
import { LeadDataTab, fmtDocument } from "./lead-data-tab";
import { LEAD_STATUS_LABEL, LEAD_STATUS_CLASSES } from "../leads/lead-status";
import type { Lead } from "@/types/dialer";
import { Badge } from "@/components";

interface LeadDetailSheetProps {
  campaignId: string | number;
  lead: Lead | null;
  isOpen: boolean;
  onClose: () => void;
}

/** Iniciais p/ o avatar (até 2 letras). */
function initials(name: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (
    parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

export function LeadDetailSheet({
  campaignId,
  lead,
  isOpen,
  onClose,
}: LeadDetailSheetProps) {
  const leadId = lead?.id ?? null;

  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      title="Detalhe do lead"
      width="lg"
    >
      <div className="flex h-full flex-col gap-4">
        {lead && (
          <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
              {initials(lead.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-semibold text-foreground">
                  {lead.name || "(sem nome)"}
                </span>
                <span
                  className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${LEAD_STATUS_CLASSES[lead.status]}`}
                >
                  {LEAD_STATUS_LABEL[lead.status]}
                </span>
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {[
                  fmtDocument(lead.document),
                  lead.email,
                  `${lead.attempts_count} tentativa(s)`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </div>
        )}

        {/* Dados é a aba ativa por padrão; Histórico é a segunda. key remonta por lead (abre em Dados). */}
        <Tabs key={leadId ?? "x"} defaultValue="data" variant="pill">
          <Tabs.List className="w-full justify-start">
            <Tabs.Trigger value="data">
              <FileText size={15} className="mr-1.5" />
              Dados
            </Tabs.Trigger>
            <Tabs.Trigger value="history" className="relative">
              <History size={15} className="mr-1.5" />
              Histórico{" "}
              <Badge position={"top-right"} type="quantity">
                {lead ? lead.attempts_count : ""}
              </Badge>
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="data" className="pt-4">
            <LeadDataTab campaignId={campaignId} leadId={leadId} />
          </Tabs.Content>
          <Tabs.Content value="history" className="pt-4">
            <LeadHistoryTab campaignId={campaignId} leadId={leadId} />
          </Tabs.Content>
        </Tabs>
      </div>
    </SlideOver>
  );
}
