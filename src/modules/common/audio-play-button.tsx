/**
 * AudioPlayButton
 *
 * Botão Play das tabelas de Registros — chama `/files/convert-record/:id`
 * (idêntico ao projeto-mãe `ez-call-front`) para garantir que o arquivo
 * está disponível, então abre o player com o `file_id` retornado.
 *
 * @module modules/common/audio-play-button
 */

"use client";

import { useId, useState } from "react";
import { Play, Loader2 } from "lucide-react";
import { Tooltip } from "@/components";
import { filesApi } from "@/lib/api/files";
import { toast } from "@/lib/toast";
import { AudioPlayer } from "./audio-player";

// Evento global usado para "fechar players anteriores quando um novo abre".
// O detail.ownerId carrega o id do player que está abrindo; outros instances
// escutam e fecham quando o ownerId não é o deles.
const PLAYER_OPEN_EVENT = "audio-player:open";

interface AudioPlayButtonProps {
  fileId: string;
  title?: string;
  /**
   * Quando true, o botão aparece inerte (cinza, sem clique). Usado para
   * chamadas sem gravação — ex.: abandonadas na URA (`type='ABANDONEDINIVR'`).
   * Mantém o botão visível (premissa "desabilitar, não esconder") com tooltip
   * explicando o porquê. Usa `aria-disabled` (não o atributo `disabled` nativo)
   * para o Tooltip do Radix continuar abrindo no hover.
   */
  disabled?: boolean;
  /** Texto do tooltip quando `disabled` (default: sem gravação na URA). */
  disabledTooltip?: string;
}

export function AudioPlayButton({
  fileId,
  title,
  disabled = false,
  disabledTooltip = "Abandonada na URA — sem gravação",
}: AudioPlayButtonProps) {
  const ownerId = useId();
  const [loading, setLoading] = useState(false);
  const [playerFileId, setPlayerFileId] = useState<string | null>(null);
  // Posição do click é usada para abrir o player próximo do mouse (não no canto).
  const [anchorPos, setAnchorPos] = useState<{ x: number; y: number } | null>(
    null,
  );

  if (!fileId) return null;

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return; // sem gravação — botão inerte
    setAnchorPos({ x: e.clientX, y: e.clientY });
    setLoading(true);
    try {
      const res = await filesApi.convertRecord(fileId);
      const resolvedId = res?.file_id ?? fileId;
      // Avisa outros players ANTES de abrir o novo — eles param o áudio e
      // desmontam, evitando 2 áudios tocando simultâneos.
      window.dispatchEvent(
        new CustomEvent(PLAYER_OPEN_EVENT, { detail: { ownerId } }),
      );
      setPlayerFileId(resolvedId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      toast(`Erro ao preparar o áudio: ${msg}`, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Tooltip
        content={disabled ? disabledTooltip : "Ouvir gravação"}
      >
        <button
          type="button"
          onClick={handleClick}
          disabled={loading}
          aria-disabled={disabled || undefined}
          aria-label={disabled ? "Sem gravação" : "Ouvir gravação"}
          className={`inline-flex items-center justify-center w-9 h-9 rounded-md border border-border bg-background text-foreground transition disabled:opacity-50 disabled:cursor-not-allowed ${
            disabled ? "opacity-50 cursor-not-allowed" : "hover:bg-muted"
          }`}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
        </button>
      </Tooltip>
      {playerFileId && (
        <AudioPlayer
          fileId={playerFileId}
          title={title}
          anchorPos={anchorPos ?? undefined}
          ownerId={ownerId}
          onClose={() => setPlayerFileId(null)}
        />
      )}
    </>
  );
}
