"use client";

/**
 * LeadDataTab — aba "Dados" do Lead 360 (admin, read-only).
 *
 * 3 seções: Identificação · Campos da campanha (com origem Importado×Agente + sinal de
 * oculto-ao-agente) · Última tabulação. O contraste de origem é a estrela visual:
 * 🟢 emerald = preenchido pelo agente · ⚪ slate = importado do mailing.
 *
 * @module modules/dialer/campaign-detail/lead-data-tab
 */

import { Card } from "@/components";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { User, ListChecks, Tag, EyeOff } from "lucide-react";
import { useDialerLeadData } from "@/hooks/use-dialer-lead-data";
import { flagsToOutcome, OUTCOME_META } from "./disposition-outcome";
import type { DialerLeadField } from "@/types/dialer";

/** Máscara CPF (11) / CNPJ (14); senão devolve cru. */
export function fmtDocument(doc: string | null): string {
  if (!doc) return "";
  const d = doc.replace(/\D/g, "");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return doc;
}

function fmtDateTime(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s.replace(" ", "T"));
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

const SOURCE_BADGE: Record<string, { label: string; cls: string }> = {
  MANUAL: {
    label: "Preenchido pelo agente",
    cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
  IMPORT: {
    label: "Importado",
    cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
};

function SectionHeader({ icon: Icon, children }: { icon: typeof User; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      <Icon size={14} />
      {children}
    </div>
  );
}

function Empty() {
  return <span className="text-muted-foreground">—</span>;
}

/** Par label/valor da Identificação. */
function InfoItem({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="break-words text-sm font-medium text-foreground">{value || <Empty />}</div>
    </div>
  );
}

function FieldRow({ field }: { field: DialerLeadField }) {
  const src = field.source ? SOURCE_BADGE[field.source] : null;
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <span>{field.label}</span>
          {!field.is_visible_to_agent && (
            <span
              className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground/80"
              title="Campo não visível ao agente durante a tabulação"
            >
              <EyeOff size={11} /> oculto ao agente
            </span>
          )}
        </div>
        <div className="mt-0.5 break-words text-sm font-medium text-foreground">
          {field.value || <Empty />}
        </div>
      </div>
      {src && (
        <span className={`mt-0.5 shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${src.cls}`}>
          {src.label}
        </span>
      )}
    </div>
  );
}

export function LeadDataTab({
  campaignId,
  leadId,
}: {
  campaignId: string | number;
  leadId: number | null;
}) {
  const { data, isLoading, error } = useDialerLeadData(campaignId, leadId, leadId != null);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonBar className="h-20 w-full" />
        <SkeletonBar className="h-32 w-full" />
        <SkeletonBar className="h-12 w-full" />
      </div>
    );
  }
  if (error) return <EmptyState icon={User} title="Erro" description={error} />;
  if (!data) return null;

  const { lead, fields, disposition, last_tabulation } = data;
  const outcome = disposition ? OUTCOME_META[flagsToOutcome(disposition)] : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Identificação */}
      <section className="space-y-2">
        <SectionHeader icon={User}>Identificação</SectionHeader>
        <Card className="grid grid-cols-1 gap-x-6 gap-y-3 p-3 sm:grid-cols-2">
          <InfoItem label="Nome" value={lead.name} />
          <InfoItem label="Documento" value={fmtDocument(lead.document)} />
          <InfoItem label="Email" value={lead.email} />
          <InfoItem label="Referência externa" value={lead.external_reference} />
        </Card>
      </section>

      {/* Campos da campanha */}
      <section className="space-y-2">
        <SectionHeader icon={ListChecks}>Campos da campanha</SectionHeader>
        {fields.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            className="border-none"
            title="Sem campos"
            description="Esta campanha não tem campos dinâmicos configurados."
          />
        ) : (
          <Card className="divide-y divide-border/60 p-0">
            {fields.map((f) => (
              <FieldRow key={f.field_id} field={f} />
            ))}
          </Card>
        )}
      </section>

      {/* Última tabulação */}
      {disposition && (
        <section className="space-y-2">
          <SectionHeader icon={Tag}>Última tabulação</SectionHeader>
          <Card className="flex flex-wrap items-center gap-2 p-3">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${outcome?.pillClass ?? ""}`}
            >
              {disposition.name}
            </span>
            {last_tabulation && (
              <span className="text-xs text-muted-foreground">
                por {last_tabulation.agent_name ?? "—"} · {fmtDateTime(last_tabulation.at)}
              </span>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
