/**
 * PresentationToggle
 *
 * Item do menu do usuário (Sidebar) que ativa/desativa o Modo Apresentação.
 * Visível apenas para admins (role === "ADMIN").
 *
 * @module components/PresentationToggle
 */

"use client";

import { Presentation } from "lucide-react";
import { mutate } from "swr";
import { Button } from "@/components/Button";
import { usePresentationMode, isDemoBuild } from "@/lib/presentation/gate";
import { useAdminAuth } from "@/contexts/admin-auth-context";

export function PresentationToggle({
  onAfterToggle,
}: {
  onAfterToggle?: () => void;
}) {
  const { user } = useAdminAuth();
  const { enabled, toggle } = usePresentationMode();

  if (user?.role !== "ADMIN") return null;

  // No build estático o modo apresentação é permanente — exibe apenas o selo.
  // Early-return colocado APÓS todos os hooks (respeita as Regras dos Hooks).
  if (isDemoBuild()) {
    return (
      <span
        className="text-xs font-medium text-muted-foreground"
        title="Ambiente de demonstração"
      >
        🎭 Modo apresentação
      </span>
    );
  }

  const handleClick = () => {
    toggle();
    // Força todos os hooks SWR ativos a refazer fetch — chamadas passam
    // a ser interceptadas (ou param de ser) por withPresentation conforme
    // o novo estado do gate.
    mutate(() => true, undefined, { revalidate: true });
    onAfterToggle?.();
  };

  return (
    <Button
      onClick={handleClick}
      variant="ghost"
      size="sm"
      className="w-full justify-start"
    >
      <Presentation size={16} />
      <span className="flex-1 text-left">Modo apresentação</span>
      <span
        className={`text-xs font-medium ${
          enabled ? "text-amber-600" : "text-muted-foreground"
        }`}
      >
        {enabled ? "ATIVO" : "OFF"}
      </span>
    </Button>
  );
}
