/**
 * StatusBullet
 *
 * Pílula circular usada nas colunas binárias (DND, Logado) da tabela de
 * agentes. Espelha `ExtensionInDND` / `ExtensionLogged` do ez-call-front:
 *  - Ativo: bullet sólido na cor `tone`
 *  - Inativo: outline cinza
 *
 * Tooltip ao hover mostra `activeLabel` / `inactiveLabel`.
 *
 * @module modules/monitoring/_shared/status-bullet
 */

"use client";

import { Tooltip } from "@/components";
import { cn } from "@/lib/utils";

interface StatusBulletProps {
  active: boolean;
  tone: "green" | "orange" | "red" | "blue";
  activeLabel: string;
  inactiveLabel: string;
}

const TONE_CLASSES: Record<
  StatusBulletProps["tone"],
  { solid: string; outline: string }
> = {
  green: {
    solid: "bg-green-500 hover:bg-green-400",
    outline: "border-muted-foreground/30 bg-muted hover:border-green-400",
  },
  orange: {
    solid: "bg-orange-500 hover:bg-orange-400",
    outline: "border-muted-foreground/30 bg-muted hover:border-orange-400",
  },
  red: {
    solid: "bg-red-500 hover:bg-red-400",
    outline: "border-muted-foreground/30 bg-muted hover:border-red-400",
  },
  blue: {
    solid: "bg-sky-500 hover:bg-sky-400",
    outline: "border-muted-foreground/30 bg-muted hover:border-sky-400",
  },
};

export function StatusBullet({
  active,
  tone,
  activeLabel,
  inactiveLabel,
}: StatusBulletProps) {
  const cls = TONE_CLASSES[tone];
  return (
    <Tooltip content={active ? activeLabel : inactiveLabel}>
      <span
        className={cn(
          "inline-block w-3 h-3 rounded-full transition-colors cursor-default",
          active ? cls.solid : cls.outline,
        )}
        aria-label={active ? activeLabel : inactiveLabel}
      />
    </Tooltip>
  );
}
