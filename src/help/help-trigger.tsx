/**
 * Botão "?" que abre a Central de Ajuda do contexto atual.
 *
 * @module help/help-trigger
 */
"use client";

import React from "react";
import { HelpCircle } from "lucide-react";
import { Button } from "@/components";
import { useHelp } from "./help-provider";

interface HelpTriggerProps {
  className?: string;
  iconSize?: number;
  buttonSize?: "icon" | "icon-sm" | "icon-lg";
}

export function HelpTrigger({
  className,
  iconSize = 20,
  buttonSize = "icon",
}: HelpTriggerProps) {
  const { openHelp } = useHelp();
  return (
    <Button
      type="button"
      onClick={openHelp}
      variant="ghost"
      size={buttonSize}
      aria-label="Ajuda desta tela"
      className={className}
    >
      <HelpCircle size={iconSize} />
    </Button>
  );
}
