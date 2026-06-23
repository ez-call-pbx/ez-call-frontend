/**
 * BootSplash
 *
 * Splash de boot em tela cheia: anima o logo EzCall (estilo "Montagem") a cada
 * carregamento completo da página (sem armazenar nada — não é "1x/sessão") e
 * depois se desmonta. A animação é 100% CSS (vide `.boot-splash` em globals.css).
 * Este componente só renderiza o overlay e o remove do DOM ao fim da janela de
 * animação (cleanup), sem ler estado de sessão — assim o markup inicial é idêntico
 * em SSR e no primeiro render do cliente (paridade de hidratação).
 *
 * @module components/BootSplash
 */
"use client";

import { useEffect, useState } from "react";
import EzCallLogo from "./EzCallLogo";

/** Montagem (~1,4s) + pausa (~0,3s) + fade-out (0,5s) + folga para cleanup. */
const SPLASH_TOTAL_MS = 2200;

export default function BootSplash() {
  // `false` no SSR e no 1º render do cliente (paridade de hidratação): o overlay
  // sempre existe no HTML inicial e é removido do DOM ao fim do timer abaixo.
  const [done, setDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDone(true), SPLASH_TOTAL_MS);
    return () => clearTimeout(timer);
  }, []);

  if (done) return null;

  return (
    <div className="boot-splash" aria-hidden="true">
      <EzCallLogo className="boot-splash__logo" title="EzCall" />
    </div>
  );
}
