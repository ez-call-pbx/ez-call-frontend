/**
 * AudioDownloadButton
 *
 * Botão Download da gravação. Espelha o botão do projeto-mãe
 * `ez-call-front` — abre o `/files/download-record/:id` em nova janela.
 *
 * @module modules/common/audio-download-button
 */

"use client";

import { Download } from "lucide-react";
import { Tooltip } from "@/components";
import { filesApi } from "@/lib/api/files";

interface AudioDownloadButtonProps {
  fileId: string;
  /**
   * Quando true, renderiza um <span> inerte (cinza) em vez do link — para
   * chamadas sem gravação (ex.: abandonadas na URA). Mantém o ícone visível
   * com tooltip explicando, em vez de esconder.
   */
  disabled?: boolean;
  /** Texto do tooltip quando `disabled` (default: sem gravação na URA). */
  disabledTooltip?: string;
}

export function AudioDownloadButton({
  fileId,
  disabled = false,
  disabledTooltip = "Abandonada na URA — sem gravação",
}: AudioDownloadButtonProps) {
  if (!fileId) return null;

  if (disabled) {
    return (
      <Tooltip content={disabledTooltip}>
        <span
          aria-disabled="true"
          aria-label="Sem gravação"
          className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-border bg-background text-foreground opacity-50 cursor-not-allowed"
        >
          <Download className="w-4 h-4" />
        </span>
      </Tooltip>
    );
  }

  return (
    <Tooltip content="Baixar gravação">
      <a
        href={filesApi.getDownloadUrl(fileId)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Baixar gravação"
        className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-border bg-background hover:bg-muted text-foreground transition"
      >
        <Download className="w-4 h-4" />
      </a>
    </Tooltip>
  );
}
