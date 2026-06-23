/**
 * FullscreenButton
 *
 * Alterna a página entre modo normal e fullscreen do browser
 * (`document.documentElement.requestFullscreen()` / `document.exitFullscreen()`).
 * Compartilhado pelos painéis de monitoramento (Agentes, Filas, Ramais).
 *
 * Observações:
 *  - Fullscreen API exige user gesture (click direto) — por isso não é
 *    possível restaurar o estado automaticamente após reload.
 *  - Listener em `fullscreenchange` mantém o ícone sincronizado quando o
 *    usuário sai do fullscreen via tecla `Esc` ou outras vias.
 *  - Se a API não estiver disponível (ex: iframe sem `allowfullscreen`),
 *    o botão fica desabilitado.
 *
 * @module modules/monitoring/_shared/fullscreen-button
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/Button";
import { Tooltip } from "@/components/Tooltip";

function isFullscreenAvailable(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.documentElement.requestFullscreen);
}

export function FullscreenButton() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const available = isFullscreenAvailable();

  useEffect(() => {
    if (typeof document === "undefined") return;
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    // Sync inicial (caso usuário entre na rota já em fullscreen, raro)
    handler();
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const toggle = useCallback(async () => {
    if (!isFullscreenAvailable()) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Pode falhar se o usuário negou permissão ou se estamos em iframe
      // restrito. Silencioso — `fullscreenchange` reverte o estado se for
      // o caso.
    }
  }, []);

  if (!available) return null;

  return (
    <Tooltip content={isFullscreen ? "Sair de tela cheia" : "Tela cheia"}>
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={toggle}
        aria-label={isFullscreen ? "Sair de tela cheia" : "Tela cheia"}
        aria-pressed={isFullscreen}
      >
        {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      </Button>
    </Tooltip>
  );
}
