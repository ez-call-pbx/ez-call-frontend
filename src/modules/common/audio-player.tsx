/**
 * AudioPlayer
 *
 * Player flutuante e arrastável para gravações de chamadas. Espelha o
 * `AudioComponent` do projeto-mãe `ez-call-front` mas usa o design system
 * do v2 (Card, tokens de cor, ícones Lucide) e respeita o tema light/dark.
 *
 * Features:
 *  - Auto-play ao montar
 *  - Seek bar (barra de tempo clicável)
 *  - Volume slider + mute
 *  - Velocidade de reprodução cíclica (1x → 1.5x → 2x → 1x)
 *  - Botão fechar
 *  - Arrastável (handle no header)
 *
 * @module modules/common/audio-player
 */

"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Draggable from "react-draggable";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  X,
  Download,
} from "lucide-react";
import { filesApi } from "@/lib/api/files";

// Mesmo nome do evento usado pelo AudioPlayButton para "fechar players
// anteriores ao abrir um novo". Manter sincronizado.
const PLAYER_OPEN_EVENT = "audio-player:open";

interface AudioPlayerProps {
  fileId: string;
  title?: string;
  /**
   * Posição do click que abriu o player (em coordenadas de viewport).
   * Quando informada, o player aparece próximo do mouse (com offset e clamp
   * para não sair da janela). Quando omitida, cai no canto inferior direito.
   */
  anchorPos?: { x: number; y: number };
  /**
   * Identificador único do player (passado pelo AudioPlayButton via useId).
   * Usado para escutar o evento global `audio-player:open` e fechar quando
   * outro player diferente abrir — garante 1 player tocando por vez.
   */
  ownerId?: string;
  onClose: () => void;
}

function formatTime(s: number): string {
  if (!Number.isFinite(s) || s <= 0) return "0:00";
  const minutes = Math.floor(s / 60);
  const seconds = Math.floor(s % 60);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}:${String(mins).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function AudioPlayer({ fileId, title, anchorPos, ownerId, onClose }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const nodeRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.75);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [isLoading, setIsLoading] = useState(true);

  const src = filesApi.getRecordUrl(fileId);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.src = src;
    audio.volume = volume;
    audio.playbackRate = playbackRate;

    const onLoaded = () => {
      setIsLoading(false);
      setDuration(audio.duration || 0);
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    audio.load();
    audio.play().catch(() => {
      // Autoplay bloqueado pelo browser — usuário clica em ▶ manualmente.
    });

    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Fecha este player quando OUTRO AudioPlayButton dispara o evento global
  // de abertura (detail.ownerId diferente do nosso). Garante que apenas 1
  // player esteja ativo por vez. O cleanup do useEffect acima pausa o áudio
  // automaticamente quando o componente desmonta.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPlayerOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ ownerId?: string }>).detail;
      if (detail?.ownerId && detail.ownerId !== ownerId) {
        onClose();
      }
    };
    window.addEventListener(PLAYER_OPEN_EVENT, onPlayerOpen);
    return () => window.removeEventListener(PLAYER_OPEN_EVENT, onPlayerOpen);
  }, [ownerId, onClose]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) audio.pause();
    else audio.play().catch(() => {});
  }, [isPlaying]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const t = Number(e.target.value);
    audio.currentTime = t;
    setCurrentTime(t);
  }, []);

  const handleVolume = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const v = Number(e.target.value);
    audio.volume = v;
    setVolume(v);
    setMuted(v === 0);
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !muted;
    setMuted(!muted);
  }, [muted]);

  const cyclePlaybackRate = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    audio.playbackRate = next;
    setPlaybackRate(next as 1 | 1.5 | 2);
  }, [playbackRate]);

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  // Posição inicial: tenta seguir o click do mouse (anchorPos), com offset
  // para não sobrepor o cursor. Faz clamp para não sair do viewport. Sem
  // anchorPos, cai no canto inferior direito (24px de margem).
  //
  // NÃO usamos classes `bottom-6 right-6` no className porque o Draggable usa
  // transform — misturar os dois faz o elemento "saltar" no primeiro drag.
  const PLAYER_WIDTH = 380;
  const PLAYER_HEIGHT = 140;
  const CLICK_OFFSET = 12;
  const VIEWPORT_MARGIN = 12;
  const [defaultPos] = useState(() => {
    if (typeof window === "undefined") return { x: 0, y: 0 };

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (!anchorPos) {
      return {
        x: vw - PLAYER_WIDTH - 24,
        y: vh - PLAYER_HEIGHT - 24,
      };
    }

    // Preferência: aparecer abaixo + à direita do click. Se não couber,
    // espelha para o lado oposto (acima/à esquerda) — comportamento de tooltip.
    let x = anchorPos.x + CLICK_OFFSET;
    let y = anchorPos.y + CLICK_OFFSET;
    if (x + PLAYER_WIDTH + VIEWPORT_MARGIN > vw) {
      x = anchorPos.x - PLAYER_WIDTH - CLICK_OFFSET;
    }
    if (y + PLAYER_HEIGHT + VIEWPORT_MARGIN > vh) {
      y = anchorPos.y - PLAYER_HEIGHT - CLICK_OFFSET;
    }
    // Clamp final para garantir que continua dentro do viewport.
    x = Math.max(
      VIEWPORT_MARGIN,
      Math.min(x, vw - PLAYER_WIDTH - VIEWPORT_MARGIN),
    );
    y = Math.max(
      VIEWPORT_MARGIN,
      Math.min(y, vh - PLAYER_HEIGHT - VIEWPORT_MARGIN),
    );
    return { x, y };
  });

  return (
    <Draggable
      nodeRef={nodeRef as React.RefObject<HTMLElement>}
      handle=".drag-handle"
      defaultPosition={defaultPos}
    >
      <div
        ref={nodeRef}
        className="fixed top-0 left-0 z-[100] w-[380px] rounded-xl border border-border dark:border-white/15 bg-card text-card-foreground shadow-[0_10px_25px_-8px_rgba(0,0,0,0.5),0_30px_60px_-15px_rgba(0,0,0,0.6)] overflow-hidden"
        role="dialog"
        aria-label="Player de gravação"
      >
        {/* Header / drag handle */}
        <div className="drag-handle flex items-center justify-between gap-2 px-4 py-2.5 bg-muted/50 border-b border-border cursor-grab active:cursor-grabbing">
          <span className="text-xs font-medium text-foreground truncate flex-1">
            {title ?? "Gravação"}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar player"
            className="inline-flex items-center justify-center w-6 h-6 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hidden audio element */}
        <audio ref={audioRef} preload="metadata" />

        <div className="px-4 py-3 space-y-3">
          {/* Progress / seek */}
          <div className="space-y-1.5">
            <div className="relative h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-primary transition-[width]"
                style={{ width: `${progressPct}%` }}
              />
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                disabled={isLoading}
                aria-label="Posição da reprodução"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-muted-foreground tabular-nums">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3">
            {/* Play/Pause */}
            <button
              type="button"
              onClick={togglePlay}
              disabled={isLoading}
              aria-label={isPlaying ? "Pausar" : "Reproduzir"}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground shadow hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>

            {/* Volume */}
            <div className="flex items-center gap-1.5 flex-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Ativar som" : "Silenciar"}
                className="inline-flex items-center justify-center w-7 h-7 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={handleVolume}
                aria-label="Volume"
                className="flex-1 h-1 rounded-full appearance-none bg-muted accent-primary cursor-pointer"
              />
            </div>

            {/* Playback rate */}
            <button
              type="button"
              onClick={cyclePlaybackRate}
              aria-label="Velocidade de reprodução"
              className="text-xs font-mono font-medium px-2 py-1 rounded bg-muted hover:bg-muted/70 text-foreground transition min-w-[40px]"
            >
              {playbackRate}×
            </button>

            {/* Download */}
            <a
              href={filesApi.getDownloadUrl(fileId)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Baixar gravação"
              className="inline-flex items-center justify-center w-7 h-7 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition"
            >
              <Download className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </Draggable>
  );
}
