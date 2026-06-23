/**
 * OptionsButton
 *
 * Botão hambúrguer para abrir o drawer de opções de monitoramento.
 * Renderiza badge com contagem de filtros ativos quando > 0.
 *
 * @module modules/monitoring/_shared/options-button
 */

"use client";

import { Menu } from "lucide-react";
import { Button } from "@/components/Button";
import { Badge, Tooltip } from "@/components";

interface OptionsButtonProps {
  onClick: () => void;
  activeFiltersCount?: number;
}

export function OptionsButton({ onClick, activeFiltersCount = 0 }: OptionsButtonProps) {
  return (
    <Tooltip
      content={
        activeFiltersCount > 0
          ? `${activeFiltersCount} filtro(s) ativo(s)`
          : "Opções do monitoramento"
      }
    >
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={onClick}
        className="relative"
        aria-label="Opções do monitoramento"
      >
        <Menu size={18} />
        {activeFiltersCount > 0 && (
          <Badge
            variant="destructive"
            className="ml-1 h-5 min-w-5 px-1.5 text-[10px]"
            type="quantity"
            position="top-right"
          >
            {activeFiltersCount}
          </Badge>
        )}
      </Button>
    </Tooltip>
  );
}
