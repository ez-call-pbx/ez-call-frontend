/**
 * RecycleDialog — modal de reciclagem de leads sem-sucesso.
 *
 * Mostra os baldes elegíveis do preview (desfecho + contagem), com checkbox por
 * balde. Ao confirmar, re-ativa os leads dos baldes marcados (rediscagem numa
 * nova rodada) e exibe quantos foram reciclados + o número da rodada.
 *
 * Não toca chamadas vivas, listas arquivadas nem leads bloqueados — a
 * elegibilidade é decidida no backend.
 *
 * @module modules/dialer/campaign-detail/recycle-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { Loading } from "@/components";
import { Checkbox } from "@/components/Form";
import { EmptyState } from "@/modules/common";
import { useDialerRecycles } from "@/hooks/use-dialer-recycles";
import { recycleOutcomeLabel } from "./attempt-status";
import { toast } from "@/lib/toast";
import { Recycle } from "lucide-react";

interface RecycleDialogProps {
  open: boolean;
  campaignId: string | number;
  onOpenChange: (open: boolean) => void;
}

export function RecycleDialog({
  open,
  campaignId,
  onOpenChange,
}: RecycleDialogProps) {
  // Só busca o preview quando aberto (campaignId null fecha as chaves SWR).
  const { preview, recycleAction } = useDialerRecycles(
    open ? campaignId : null,
  );
  const [sel, setSel] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const buckets = preview.data?.buckets ?? [];

  const toggle = (outcome: string) =>
    setSel((s) =>
      s.includes(outcome) ? s.filter((x) => x !== outcome) : [...s, outcome],
    );

  const handleClose = (next: boolean) => {
    if (!next) setSel([]);
    onOpenChange(next);
  };

  const handleSubmit = async () => {
    if (sel.length === 0) return;
    setIsLoading(true);
    try {
      const r = await recycleAction(sel);
      toast(
        `${r?.leads_count ?? 0} lead(s) reciclado(s) (rodada #${r?.recycle_id}).`,
        "success",
      );
      setSel([]);
      onOpenChange(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Erro ao reciclar.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="Reciclar leads sem-sucesso"
      maxWidth="lg"
      footer={
        buckets.length > 0 ? (
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => handleClose(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={sel.length === 0 || isLoading}
              onClick={handleSubmit}
            >
              <Recycle size={16} /> Reciclar selecionados
            </Button>
          </>
        ) : undefined
      }
    >
      {preview.isLoading ? (
        <div className="py-8">
          <Loading />
        </div>
      ) : buckets.length === 0 ? (
        <EmptyState
          icon={Recycle}
          className="border-none bg-transparent"
          title="Nada para reciclar"
          description="Não há leads elegíveis no momento. Marque tabulações como recicláveis e deixe leads terminarem sem contato."
        />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Re-ativa leads de no-contato para uma nova rodada de discagem. Não
            toca chamadas em andamento, listas arquivadas ou leads bloqueados.
            Selecione os desfechos cujos leads você quer rediscar.
          </p>
          {buckets.map((b) => (
            <label
              key={b.outcome}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-3 py-2 hover:bg-muted/50"
            >
              <span className="flex items-center gap-2">
                <Checkbox
                  name={`recycle-bucket-${b.outcome}`}
                  checked={sel.includes(b.outcome)}
                  onCheckedChange={() => toggle(b.outcome)}
                />
                <span className="text-sm text-foreground">
                  {recycleOutcomeLabel(b.outcome, b.label)}
                </span>
              </span>
              <strong className="text-sm text-foreground">{b.leads}</strong>
            </label>
          ))}
          <p className="mt-1 text-xs text-muted-foreground">
            Total elegível: {preview.data?.total_eligible ?? 0}
          </p>
        </div>
      )}
    </Dialog>
  );
}
