/**
 * TabRecycles — aba "Reciclagens" do detalhe da campanha.
 *
 * Histórico de rodadas de reciclagem com métricas derivadas dos attempts
 * carimbados: leads re-ativados, telefones, tentativas, contatados e taxa de
 * contato. Sem paginação (sub-recurso, lista pequena).
 *
 * Também é a dona do gatilho de reciclagem: o botão "Reciclar" do header da aba
 * abre o `RecycleDialog`, cujo estado (`recycleOpen`) vive aqui. (O antigo botão
 * no header da página foi removido — a feature ficou auto-contida na aba.)
 *
 * @module modules/dialer/campaign-detail/tab-recycles
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { Recycle } from "lucide-react";
import { useDialerRecycles } from "@/hooks/use-dialer-recycles";
import { recycleOutcomeLabel } from "@/modules/dialer/campaign-detail/attempt-status";
import { RecycleDialog } from "@/modules/dialer/campaign-detail/recycle-dialog";
import type { RecycleRow } from "@/types/dialer";
import { ActionBar } from "@/components/ActionBar";
import { Button } from "@/components";

interface TabRecyclesProps {
  campaignId: string | number;
}

/** Formata a data ISO do backend (dd/mm/aaaa hh:mm). */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TabRecycles({ campaignId }: TabRecyclesProps) {
  const router = useRouter();
  const { list } = useDialerRecycles(campaignId);
  const [recycleOpen, setRecycleOpen] = useState(false);

  // Deep-link: clicar numa rodada abre a aba Leads já filtrada por ela (espelha Mailing→Leads).
  // router.push com a URL completa (o goToTab da página dropa query params extras).
  const viewLeads = (recycleId: number) =>
    router.push(`/dialer/campaigns/${campaignId}?tab=leads&recycle_id=${recycleId}`);
  const rows: RecycleRow[] = list.data ?? [];
  const isLoading = list.isLoading;

  // Dialog de reciclagem controlado pela própria aba (estado local). Definido
  // uma vez e reaproveitado nos dois branches de render (vazio × tabela).
  const recycleDialog = (
    <RecycleDialog
      open={recycleOpen}
      campaignId={campaignId}
      onOpenChange={setRecycleOpen}
    />
  );

  if (!isLoading && rows.length === 0) {
    return (
      <div className="space-y-4">
        <Header onRecycle={() => setRecycleOpen(true)} />
        <EmptyState
          icon={Recycle}
          title="Nenhuma reciclagem ainda"
          description="Quando você reciclar leads sem-sucesso, cada rodada aparece aqui com suas métricas."
        />
        {recycleDialog}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Header onRecycle={() => setRecycleOpen(true)} />
      <DataTable.Root>
        <DataTable.Header>
          <DataTable.HeaderRow>
            <DataTable.HeaderCell align="right">Rodada</DataTable.HeaderCell>
            <DataTable.HeaderCell>Critério</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Leads</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">Telefones</DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">
              Tentativas
            </DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">
              Contatados
            </DataTable.HeaderCell>
            <DataTable.HeaderCell align="right">
              Taxa de contato
            </DataTable.HeaderCell>
            <DataTable.HeaderCell>Data</DataTable.HeaderCell>
          </DataTable.HeaderRow>
        </DataTable.Header>
        <DataTable.Body>
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <DataTable.Row key={`skel-${i}`}>
                  <DataTable.Cell align="right">
                    <SkeletonBar className="ml-auto h-4 w-10" />
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <SkeletonBar className="h-4 w-40" />
                  </DataTable.Cell>
                  {Array.from({ length: 5 }).map((__, j) => (
                    <DataTable.Cell key={j} align="right">
                      <SkeletonBar className="ml-auto h-4 w-12" />
                    </DataTable.Cell>
                  ))}
                  <DataTable.Cell>
                    <SkeletonBar className="h-4 w-28" />
                  </DataTable.Cell>
                </DataTable.Row>
              ))
            : rows.map((r) => (
                <DataTable.Row
                  key={r.id}
                  onClick={() => viewLeads(r.id)}
                  className="cursor-pointer"
                  title="Ver leads desta rodada"
                >
                  <DataTable.Cell align="right">
                    <span className="text-sm font-medium text-foreground">
                      #{r.id}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-xs text-muted-foreground">
                      {r.criteria && r.criteria.length > 0
                        ? r.criteria.map((k) => recycleOutcomeLabel(k)).join(", ")
                        : "—"}
                    </span>
                  </DataTable.Cell>
                  <DataTable.Cell align="right">{r.leads}</DataTable.Cell>
                  <DataTable.Cell align="right">{r.phones}</DataTable.Cell>
                  <DataTable.Cell align="right">{r.attempts}</DataTable.Cell>
                  <DataTable.Cell align="right">{r.contacted}</DataTable.Cell>
                  <DataTable.Cell align="right">
                    {(r.contact_rate * 100).toFixed(1)}%
                  </DataTable.Cell>
                  <DataTable.Cell>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(r.created_at)}
                    </span>
                  </DataTable.Cell>
                </DataTable.Row>
              ))}
        </DataTable.Body>
      </DataTable.Root>
      {recycleDialog}
    </div>
  );
}

function Header({ onRecycle }: { onRecycle: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h3 className="text-base font-semibold text-foreground">
          Reciclagens da campanha
        </h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          Rodadas de rediscagem de leads sem-sucesso, com métricas por rodada.
        </p>
      </div>
      <ActionBar className="!w-auto">
        <Button variant="secondary" size="md" onClick={onRecycle}>
          <Recycle size={16} /> Reciclar
        </Button>
      </ActionBar>
    </div>
  );
}
