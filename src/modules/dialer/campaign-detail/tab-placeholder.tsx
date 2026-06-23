/**
 * TabPlaceholder — Estado vazio padronizado para abas em construção.
 *
 * Cada aba do detalhe da campanha (Agentes, Tabulações, Campos dinâmicos,
 * Mailing) começa com este placeholder enquanto não é implementada nos
 * PRs A5–A7. Quando ficar pronta, basta substituir o uso.
 *
 * @module modules/dialer/campaign-detail/tab-placeholder
 */

"use client";

import type { LucideIcon } from "lucide-react";
import { EmptyState } from "@/modules/common";

interface TabPlaceholderProps {
  icon: LucideIcon;
  title: string;
  pr: string; // ex.: "PR-A5"
  description?: string;
}

export function TabPlaceholder({
  icon,
  title,
  pr,
  description,
}: TabPlaceholderProps) {
  return (
    <div className="py-8">
      <EmptyState
        icon={icon}
        title={title}
        description={
          description ??
          `Esta seção está em construção (${pr} do plano do Discador). A camada de dados já está pronta — só falta a UI.`
        }
      />
    </div>
  );
}
