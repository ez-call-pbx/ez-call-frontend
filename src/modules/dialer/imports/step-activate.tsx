/**
 * StepActivate — Step 4 do wizard: acompanha processamento + ativa.
 *
 * - Polling do status do import (via `useImportPolling`, refresh 2s enquanto PROCESSING).
 * - Quando COMPLETED: mostra 3 KPI cards (total/válidos/inválidos), botão de
 *   "Ver erros" e botão "Ativar campanha".
 * - Quando FAILED: mensagem + opção "Tentar novamente" (volta ao Step 1).
 *
 * @module modules/dialer/imports/step-activate
 */

"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import {
  Loader2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
} from "lucide-react";
import {
  useImportPolling,
  useDialerImportActions,
} from "@/hooks/use-dialer-imports";
import { toast } from "@/lib/toast";
import { ImportErrorsDialog } from "../campaign-detail/import-errors-dialog";
import type { WizardState } from "./wizard-types";

interface StepActivateProps {
  state: WizardState;
  onFinish: () => void;
  onRestart: () => void;
}

interface KpiCardProps {
  label: string;
  value: number;
  tone: "neutral" | "success" | "danger";
}

function KpiCard({ label, value, tone }: KpiCardProps) {
  const toneClass =
    tone === "success"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "danger"
        ? "text-red-600 dark:text-red-400"
        : "text-foreground";

  return (
    <div className="rounded-xl border bg-card p-4 text-center">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}

export function StepActivate({
  state,
  onFinish,
  onRestart,
}: StepActivateProps) {
  const { importData, isPolling } = useImportPolling(state.importId);
  const { activateAction } = useDialerImportActions();
  const [activating, setActivating] = useState(false);
  const [errorsOpen, setErrorsOpen] = useState(false);

  if (!importData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Loader2 size={36} className="animate-spin text-primary mb-2" />
        <p className="text-sm text-foreground">Aguardando status do processamento...</p>
      </div>
    );
  }

  const handleActivate = async () => {
    if (!state.importId) return;
    setActivating(true);
    try {
      const result = await activateAction(state.importId);
      toast(
        `${result?.activated_leads ?? "?"} lead(s) liberados para o dialer.`,
        "success",
      );
      onFinish();
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao ativar.",
        "error",
      );
    } finally {
      setActivating(false);
    }
  };

  // ── PROCESSING ─────────────────────────────────────────────────────────
  if (importData.status === "QUEUED" || importData.status === "PROCESSING" || isPolling) {
    const pct =
      importData.total_rows > 0
        ? Math.round(
            (importData.processed_rows / importData.total_rows) * 100,
          )
        : 0;
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Loader2 size={36} className="animate-spin text-amber-600 mb-3" />
        <p className="text-sm font-medium text-foreground">
          Processando arquivo...
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          {importData.processed_rows} de {importData.total_rows} linhas ({pct}%)
        </p>
        <div className="mt-4 w-full max-w-md h-2 rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-amber-500 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  // ── FAILED ─────────────────────────────────────────────────────────────
  if (importData.status === "FAILED") {
    return (
      <div className="space-y-4">
        <div className="flex flex-col items-center text-center py-8">
          <XCircle size={36} className="text-destructive mb-2" />
          <p className="text-sm font-medium text-foreground">
            Falha no processamento
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-md">
            O worker não conseguiu processar o arquivo. Verifique os erros
            (se houver) ou tente novamente com outro arquivo.
          </p>
        </div>
        <div className="flex items-center justify-between">
          <Button variant="secondary" size="md" onClick={onRestart}>
            Tentar outro arquivo
          </Button>
          <Button variant="primary" size="md" onClick={onFinish}>
            Fechar
          </Button>
        </div>
      </div>
    );
  }

  // ── COMPLETED ──────────────────────────────────────────────────────────
  const isAlreadyActivated = importData.activated_at !== null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center text-center py-2">
        <CheckCircle2 size={36} className="text-emerald-600 mb-2" />
        <p className="text-sm font-medium text-foreground">
          Processamento concluído
        </p>
        {isAlreadyActivated && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
            Já ativado em{" "}
            {new Date(importData.activated_at!).toLocaleString("pt-BR")}
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <KpiCard label="Total" value={importData.total_rows} tone="neutral" />
        <KpiCard label="Válidos" value={importData.valid_rows} tone="success" />
        <KpiCard
          label="Inválidos"
          value={importData.invalid_rows}
          tone={importData.invalid_rows > 0 ? "danger" : "neutral"}
        />
      </div>

      {importData.invalid_rows > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-900/50 dark:bg-amber-900/20">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="flex-1">
            <p className="text-amber-900 dark:text-amber-200">
              {importData.invalid_rows} linha(s) rejeitada(s) durante o
              processamento (telefone faltando ou inválido).
            </p>
            <button
              type="button"
              onClick={() => setErrorsOpen(true)}
              className="mt-1 text-xs underline text-amber-900/80 dark:text-amber-300 hover:text-amber-900"
            >
              Ver detalhes
            </button>
          </div>
        </div>
      )}

      {!isAlreadyActivated && importData.valid_rows > 0 && (
        <div className="flex items-start gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>
            Após ativar, <strong className="text-foreground">{importData.valid_rows}</strong>{" "}
            lead(s) serão liberados para o dialer começar a discar.
          </span>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button variant="secondary" size="md" onClick={onFinish}>
          Fechar sem ativar
        </Button>
        {!isAlreadyActivated && importData.valid_rows > 0 && (
          <Button
            variant="primary"
            size="md"
            onClick={handleActivate}
            disabled={activating}
          >
            {activating ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Liberando...
              </>
            ) : (
              <>✓ Liberar leads</>
            )}
          </Button>
        )}
        {isAlreadyActivated && (
          <Button variant="primary" size="md" onClick={onFinish}>
            Concluir
          </Button>
        )}
      </div>

      <ImportErrorsDialog
        open={errorsOpen}
        importItem={importData}
        onOpenChange={setErrorsOpen}
      />
    </div>
  );
}
