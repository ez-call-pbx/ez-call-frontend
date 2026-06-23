/**
 * LoginTimer
 *
 * Mostra "Tempo Logado: HH:MM:SS" no header do operador. Mantém timer
 * interno que incrementa a cada 1s; re-sincroniza com o backend quando
 * `loginTime` muda (após reload, mutate, etc).
 *
 * Antes vivia embutido no PauseSelector — extraído para ficar como
 * elemento próprio do header.
 *
 * @module modules/operator/login-timer
 */

"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { sec2time } from "@/lib/formatters";

interface LoginTimerProps {
  /** Tempo logado em segundos vindo do backend (`user.logintime`). */
  loginTime?: number;
}

export function LoginTimer({ loginTime = 0 }: LoginTimerProps) {
  const [seconds, setSeconds] = useState(loginTime);

  // Re-sync quando o backend manda valor novo (reload, mutate)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com prop externa `loginTime` vinda do backend
    setSeconds(loginTime);
  }, [loginTime]);

  // Tick de 1s
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Clock size={14} />
      <span>Tempo Logado:</span>
      <span className="font-mono font-semibold text-foreground">
        {sec2time(seconds)}
      </span>
    </div>
  );
}
