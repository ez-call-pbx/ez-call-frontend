/**
 * PauseSelector
 *
 * UI de pausa do operador. Estado dual:
 * - **Fora de pausa**: botão "Adicionar Pausa" que abre um Dialog
 *   com Select de pausas + confirmar. Espelha o legado conceitualmente
 *   (selecionar → ativar), mas em modal centralizado.
 * - **Em pausa**: badge com nome + cronômetro + botão Desativar (oculto
 *   quando LOCKED — operador precisa do unlock do supervisor).
 *
 * @module modules/operator/pause-selector
 */

"use client";

import { useState, useEffect } from "react";
import { Pause, PauseCircle, Coffee } from "lucide-react";
import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { Select } from "@/components/Form/Fields/Select";
import { usePauseList } from "@/hooks/use-operator";
import { operatorApi } from "@/lib/api/operator";
import { sec2time } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/modules/common";
import { toast } from "@/lib/toast";

interface EventStatus {
  name: string;
  // "PRODUTIVO" entra via WS quando a pausa é classificada como produtiva
  // pelo backend (Reunião, Treinamento, etc). Espelha o legado.
  status: "ABERTO" | "LATE" | "LOCKED" | "PRODUTIVO";
  eventTime: number;
  isLogin: boolean;
}

interface PauseSelectorProps {
  eventStatus?: EventStatus;
  projectId?: string;
  onMutate?: () => void;
  /** Quando true, bloqueia "Adicionar Pausa" (há tabulação pendente do discador). */
  blocked?: boolean;
}

export function PauseSelector({
  eventStatus,
  projectId,
  onMutate,
  blocked = false,
}: PauseSelectorProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPauseId, setSelectedPauseId] = useState<string>("");
  const [eventSeconds, setEventSeconds] = useState(eventStatus?.eventTime ?? 0);
  const [loading, setLoading] = useState(false);
  const { data: pauseList } = usePauseList(projectId);

  // Re-sync cronômetro quando o backend manda valor novo (reload, mutate).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com eventTime externo (vindo do WS/backend)
    setEventSeconds(eventStatus?.eventTime ?? 0);
  }, [eventStatus?.eventTime]);

  // Tick de 1s só quando em pausa.
  useEffect(() => {
    if (!eventStatus) return;
    const interval = setInterval(() => {
      setEventSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [eventStatus]);

  // Reseta seleção ao abrir o modal (sempre começa "em branco" — evita
  // confundir o usuário com escolha residual de uma sessão anterior).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset ao abrir/fechar modal (sync com `modalOpen`)
    if (modalOpen) setSelectedPauseId("");
  }, [modalOpen]);

  const isPaused = eventStatus && !eventStatus.isLogin;
  const isLate = eventStatus?.status === "LATE";
  const isLocked = eventStatus?.status === "LOCKED";

  const pauseOptions = pauseList.map((p) => ({
    value: String(p.id),
    label: p.name,
    // Descrição (muted) abaixo do nome nas opções do Select (DescriptionItem).
    description: p.description || undefined,
  }));

  // Pausa escolhida → alimenta o painel de detalhes (tipo/limite/tolerância).
  const selectedPause = pauseList.find((p) => String(p.id) === selectedPauseId);

  const handleConfirm = async () => {
    if (!selectedPauseId) return;
    setLoading(true);
    await operatorApi.startPause({ pause_id: selectedPauseId });
    setLoading(false);
    setModalOpen(false);
    onMutate?.();
  };

  const handleStopPause = async () => {
    setLoading(true);
    const res = await operatorApi.stopPause();
    setLoading(false);
    onMutate?.();
    if (res.data?.held_for_tabulation) {
      const n = res.data.pending_count ?? 0;
      toast(
        `Você tem ${n} tabulação(ões) pendente(s) — tabule em "Chamadas de hoje" para voltar a receber chamadas.`,
        "info",
      );
    }
  };

  // Em pausa → mostra badge + Desativar (se permitido).
  // Badge e botão compartilham `h-9` para alinhamento perfeito.
  if (isPaused) {
    return (
      <div className="flex items-center gap-2 select-none">
        <div
          className={cn(
            "h-9 flex items-center gap-2 px-3 rounded-lg text-sm font-medium",
            isLocked
              ? "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400"
              : isLate
                ? "bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-400"
                : "bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400",
          )}
        >
          <PauseCircle size={14} />
          <span>
            {eventStatus?.name} • {sec2time(eventSeconds)}
          </span>
        </div>
        {!isLocked && (
          <Button
            variant="destructive"
            size="sm"
            onClick={handleStopPause}
            disabled={loading}
            className="h-9"
          >
            <PauseCircle size={14} />
            Desativar
          </Button>
        )}
      </div>
    );
  }

  // Fora de pausa → botão único + modal de seleção.
  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        disabled={loading || blocked}
        title={blocked ? "Tabule a chamada pendente para liberar" : undefined}
        className="h-9 flex items-center gap-2 px-3 rounded-lg border text-sm font-medium transition-colors border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-950/50 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <Coffee size={14} />
        <span>Adicionar Pausa</span>
      </button>

      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title="Adicionar Pausa"
        maxWidth="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setModalOpen(false)}
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirm}
              disabled={!selectedPauseId || loading}
            >
              {loading ? "Ativando…" : "Confirmar"}
            </Button>
          </>
        }
      >
        {pauseOptions.length === 0 ? (
          <EmptyState
            icon={Pause}
            title="Nenhuma pausa disponível"
            description="Entre em contato com a coordenação."
            compact
          />
        ) : (
          <div className="space-y-3">
            <Select
              name="pause"
              label="Tipo de pausa"
              placeholder="Selecione uma pausa..."
              options={pauseOptions}
              value={selectedPauseId}
              onValueChange={setSelectedPauseId}
            />

            {selectedPause && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Detalhes da pausa
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
                      selectedPause.isProductive
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        selectedPause.isProductive
                          ? "bg-emerald-500"
                          : "bg-amber-500",
                      )}
                    />
                    {selectedPause.isProductive ? "Produtivo" : "Improdutivo"}
                  </span>
                </div>

                {selectedPause.description && (
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {selectedPause.description}
                  </p>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-md border border-border/60 bg-background/60 px-3 py-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Limite
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-foreground">
                      {selectedPause.limit
                        ? `${selectedPause.limit} min`
                        : "Sem limite"}
                    </div>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background/60 px-3 py-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Tolerância
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-foreground">
                      {selectedPause.tolerance
                        ? `${selectedPause.tolerance} min`
                        : "—"}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
