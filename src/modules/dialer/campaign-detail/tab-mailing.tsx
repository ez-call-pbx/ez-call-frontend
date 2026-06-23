/**
 * TabMailing — aba "Mailing" do detalhe da campanha.
 *
 * Listagem única de mailings (MailingTable) + "Novo mailing" (wizard unificado).
 * Ativar import + ver erros são geridos aqui (Confirm + ImportErrorsDialog).
 *
 * @module modules/dialer/campaign-detail/tab-mailing
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { ActionBar } from "@/components/ActionBar";
import { Tabs } from "@/components/Tabs";
import { Confirm, ConfirmWithAwareness } from "@/components/Dialog";
import { Plus } from "lucide-react";
import { toast } from "@/lib/toast";
import { useDialerLists } from "@/hooks/use-dialer-lists";
import { useDialerImportActions } from "@/hooks/use-dialer-imports";
import { MailingTable } from "./mailing-table";
import { ImportErrorsDialog } from "./import-errors-dialog";
import { ImportWizard } from "../imports/import-wizard";
import type { Import, MailingListItem } from "@/types/dialer";

interface TabMailingProps {
  campaignId: string | number;
}

export function TabMailing({ campaignId }: TabMailingProps) {
  const router = useRouter();
  const [view, setView] = useState<"active" | "archived">("active");
  const showingArchived = view === "archived";

  const { lists, isLoading, deleteMailing, archiveMailing, restoreMailing } =
    useDialerLists(campaignId, { archived: showingArchived });
  const { activateAction } = useDialerImportActions();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [confirmActivate, setConfirmActivate] = useState<Import | null>(null);
  const [activating, setActivating] = useState(false);
  const [errorsImport, setErrorsImport] = useState<Import | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<MailingListItem | null>(
    null,
  );
  const [confirmArchive, setConfirmArchive] = useState<MailingListItem | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const handleActivate = async () => {
    if (!confirmActivate) return;
    setActivating(true);
    try {
      const result = await activateAction(confirmActivate.id);
      toast(
        `${result?.activated_leads ?? "?"} lead(s) liberado(s) para o dialer.`,
        "success",
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao ativar.", "error");
    } finally {
      setActivating(false);
      setConfirmActivate(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await deleteMailing(confirmDelete.id);
      toast("Mailing excluído.", "success");
    } catch (e) {
      // 409 (já discou / corrida) cai aqui: orienta arquivar; a lista revalida e
      // a ação da linha vira "Arquivar" sozinha.
      toast(
        e instanceof Error ? e.message : "Não foi possível excluir o mailing.",
        "error",
      );
    } finally {
      setBusy(false);
      setConfirmDelete(null);
    }
  };

  const handleArchive = async () => {
    if (!confirmArchive) return;
    setBusy(true);
    try {
      await archiveMailing(confirmArchive.id);
      toast("Mailing arquivado.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao arquivar.", "error");
    } finally {
      setBusy(false);
      setConfirmArchive(null);
    }
  };

  const handleRestore = async (m: MailingListItem) => {
    try {
      await restoreMailing(m.id);
      toast("Mailing restaurado.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao restaurar.", "error");
    }
  };

  const handleViewLeads = (m: MailingListItem) => {
    router.push(`/dialer/campaigns/${campaignId}?tab=leads&list_id=${m.id}`);
  };

  const deleteContacts = confirmDelete?.import?.total_rows ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">Mailing</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Cada mailing é uma lista importada de um arquivo. Depois de
            processado, ative-o para o discador começar a ligar.
          </p>
        </div>
        <ActionBar className="!w-auto">
          <Button
            variant="primary"
            size="md"
            onClick={() => setWizardOpen(true)}
          >
            <Plus size={16} /> Novo mailing
          </Button>
        </ActionBar>
      </div>
      {/* Toggle SEMPRE visível: ao entrar em Arquivados (mesmo vazio) o filtro precisa persistir —
          senão o usuário fica preso (e uma campanha com tudo arquivado nunca alcançaria os arquivados).
          A mensagem de vazio ("Nenhum mailing arquivado") aparece na MailingTable abaixo. */}
      <Tabs
        value={view}
        onValueChange={(v) => setView(v as "active" | "archived")}
        variant="pill"
      >
        <Tabs.List>
          <Tabs.Trigger value="active">Ativos</Tabs.Trigger>
          <Tabs.Trigger value="archived">Arquivados</Tabs.Trigger>
        </Tabs.List>
      </Tabs>

      <MailingTable
        mailings={lists}
        isLoading={isLoading}
        showingArchived={showingArchived}
        onActivate={setConfirmActivate}
        onViewErrors={setErrorsImport}
        onViewLeads={handleViewLeads}
        onDelete={setConfirmDelete}
        onArchive={setConfirmArchive}
        onRestore={handleRestore}
      />

      <ImportWizard
        open={wizardOpen}
        campaignId={campaignId}
        onOpenChange={(o) => {
          setWizardOpen(o);
          if (!o) setView("active");
        }}
      />

      <Confirm
        open={!!confirmActivate}
        onClose={() => !activating && setConfirmActivate(null)}
        onConfirm={handleActivate}
        title="Liberar leads"
        message={
          confirmActivate
            ? `Após liberar, ${confirmActivate.valid_rows} lead(s) deste mailing serão disponibilizados para o discador. Esta ação não pode ser desfeita.`
            : ""
        }
        confirmText={activating ? "Liberando..." : "Liberar leads"}
        cancelText="Cancelar"
        isLoading={activating}
      />

      <ConfirmWithAwareness
        open={!!confirmDelete}
        onClose={() => !busy && setConfirmDelete(null)}
        onConfirm={handleDelete}
        title="Excluir mailing"
        message={
          confirmDelete ? (
            <>
              Excluir o mailing <strong>{confirmDelete.name}</strong> e seus{" "}
              <strong>{deleteContacts}</strong> contato(s)? Esta ação é
              irreversível e remove os dados do banco.
            </>
          ) : (
            ""
          )
        }
        confirmText={busy ? "Excluindo..." : "Excluir"}
        cancelText="Cancelar"
        variant="danger"
        isLoading={busy}
      />

      <Confirm
        open={!!confirmArchive}
        onClose={() => !busy && setConfirmArchive(null)}
        onConfirm={handleArchive}
        title="Arquivar mailing"
        message={
          confirmArchive
            ? `Arquivar "${confirmArchive.name}"? Ele sai da listagem mas os dados e a auditoria são preservados. Você pode restaurá-lo depois.`
            : ""
        }
        confirmText={busy ? "Arquivando..." : "Arquivar"}
        cancelText="Cancelar"
        isLoading={busy}
      />

      <ImportErrorsDialog
        open={!!errorsImport}
        importItem={errorsImport}
        onOpenChange={() => setErrorsImport(null)}
      />
    </div>
  );
}
