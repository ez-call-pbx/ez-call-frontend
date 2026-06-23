/**
 * PresentationBanner
 *
 * Banner permanente que aparece quando o Modo Apresentação está ativo.
 * Renderizado no app/layout.tsx (root) para cobrir TODAS as rotas, inclusive
 * o painel do agente.
 *
 * - Botão "Resetar" limpa todos os datasets do IndexedDB (via reset() do
 *   gate hook) e dispara um mutate global do SWR para re-seed automático.
 * - Botão "×" oculta o banner por sessão (sessionStorage) sem desativar
 *   o modo — útil para prints sem o aviso visível.
 *
 * @module components/PresentationBanner
 */

"use client";

import { useEffect, useState } from "react";
import { Presentation, X } from "lucide-react";
import { mutate } from "swr";
import { usePresentationMode, isDemoBuild } from "@/lib/presentation/gate";
import { Confirm } from "@/components/Dialog";
import { toast } from "@/lib/toast";

const DISMISS_KEY = "ezcall_demo_banner_dismissed";

export function PresentationBanner() {
  const { enabled, reset } = usePresentationMode();
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [resetOpen, setResetOpen] = useState<boolean>(false);

  // Lê estado de dismiss do sessionStorage ao montar e quando `enabled` muda.
  useEffect(() => {
    if (typeof window === "undefined") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com sessionStorage externo
    setDismissed(window.sessionStorage.getItem(DISMISS_KEY) === "1");
  }, [enabled]);

  // Adiciona padding-top ao body quando banner está visível, para que o
  // conteúdo da página não fique escondido atrás do banner fixo.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const shouldPad = enabled && !dismissed;
    if (shouldPad) {
      document.body.classList.add("pt-9");
      return () => document.body.classList.remove("pt-9");
    }
  }, [enabled, dismissed]);

  // Escuta o evento de reseed automático (disparado pelo client.ts quando
  // a versão de uma factory diverge da que está no IndexedDB). Mostra um
  // toast informativo para que o admin saiba que os dados foram atualizados.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onReseed = (e: Event) => {
      const detail = (e as CustomEvent<{ dataset: string }>).detail;
      toast(
        `Dataset de demo "${detail.dataset}" foi atualizado para a versão atual.`,
        "info",
      );
    };
    window.addEventListener("ezcall:demo-reseed", onReseed);
    return () => window.removeEventListener("ezcall:demo-reseed", onReseed);
  }, []);

  if (!enabled || dismissed) return null;

  const handleReset = async () => {
    await reset();
    mutate(() => true, undefined, { revalidate: true });
    setResetOpen(false);
  };

  const handleDismiss = () => {
    window.sessionStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <>
      <div
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center gap-3 h-9 bg-amber-50 border-b border-amber-200 text-amber-900 text-sm"
        role="status"
      >
        <Presentation size={14} />
        <span>
          {isDemoBuild() ? (
            <strong>Ambiente de demonstração</strong>
          ) : (
            <strong>Modo apresentação ativo</strong>
          )}{" "}
          · Dados sintéticos
        </span>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="ml-2 underline hover:no-underline text-xs"
        >
          Resetar
        </button>
        {/* Botão de fechar: oculta o banner por sessão (sessionStorage) sem
            desativar o modo. Disponível tanto no toggle runtime quanto no build
            demo — uma vez fechado, permanece fechado na sessão. */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Fechar banner"
          className="absolute right-1 top-0 bottom-0 flex items-center justify-center px-2 hover:bg-amber-100 rounded"
        >
          <X size={14} className="pointer-events-none" />
        </button>
      </div>

      <Confirm
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleReset}
        title="Resetar dados de demonstração"
        message="Isso vai apagar todas as alterações feitas em modo apresentação e recarregar o seed inicial. Continuar?"
        confirmText="Resetar"
        cancelText="Cancelar"
        variant="danger"
      />
    </>
  );
}
