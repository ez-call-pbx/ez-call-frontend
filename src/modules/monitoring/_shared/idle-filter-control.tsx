/**
 * IdleFilterControl
 *
 * Controle compartilhado pelos três painéis de monitoramento (Agentes,
 * Filas, Ramais) para a opção "Considerar ociosos". Combina:
 *
 *  - Switch para habilitar/desabilitar a regra de ociosidade
 *  - Input de minutos (>= 3) com digitação livre, validação visual amber
 *    no draft inválido e auto-correção para 3 no blur
 *
 * Espelha o pareamento `showIdle` + `idleTimeFilter` do ez-call-front,
 * incluindo a regra "blur fora do range → reset para 3".
 *
 * @module modules/monitoring/_shared/idle-filter-control
 */

"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/Form";
import { Switch } from "@/components/Form";
import { cn } from "@/lib/utils";

interface IdleFilterControlProps {
  enabled: boolean;
  minutes: number;
  onEnabledChange: (v: boolean) => void;
  onMinutesChange: (v: number) => void;
  /** Nome único do switch — necessário em ambientes com múltiplos forms. */
  switchName?: string;
  /** Nome único do input — necessário em ambientes com múltiplos forms. */
  inputName?: string;
}

export function IdleFilterControl({
  enabled,
  minutes,
  onEnabledChange,
  onMinutesChange,
  switchName = "idleEnabled",
  inputName = "idleMinutes",
}: IdleFilterControlProps) {
  // Estado local string permite backspace completo. Commit (number) só
  // acontece quando o valor é válido (>= 3).
  const [draft, setDraft] = useState<string>(String(minutes));

  // Mantém o draft em sincronia se o valor externo mudar (ex: reset de filtros)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync controlado com prop externa "minutes"
    setDraft(String(minutes));
  }, [minutes]);

  const handleChange = (raw: string) => {
    const sanitized = raw.replace(/\D/g, "");
    setDraft(sanitized);
    if (sanitized === "") return;
    const parsed = parseInt(sanitized, 10);
    if (parsed >= 3) onMinutesChange(parsed);
  };

  const handleBlur = () => {
    const parsed = parseInt(draft, 10);
    if (isNaN(parsed) || parsed < 3) {
      setDraft("3");
      onMinutesChange(3);
    }
  };

  const draftValid =
    draft === "" ? false : parseInt(draft, 10) >= 3;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-foreground">Considerar ociosos</span>
        <Switch
          name={switchName}
          checked={enabled}
          onCheckedChange={onEnabledChange}
          forceStandalone
        />
      </div>
      {enabled && (
        <div className="space-y-1">
          <label
            htmlFor={inputName}
            className="text-xs font-medium text-muted-foreground"
          >
            Tempo mínimo de ociosidade (minutos)
          </label>
          <div className="relative">
            <Input
              name={inputName}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={draft}
              onChange={(e) => handleChange(e.target.value)}
              onBlur={handleBlur}
              placeholder="3"
              className={cn(
                "pr-10",
                !draftValid &&
                  "border-amber-400 focus:ring-amber-400 dark:border-amber-600",
              )}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
              min
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">
              Mínimo: 3 minutos
            </span>
            {!draftValid && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400">
                Será ajustado para 3 ao sair do campo
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
