"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { Lock, AlertTriangle } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMaskito } from "@maskito/react";
import { operatorApi } from "@/lib/api/operator";
import { sec2time } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const schema = z.object({
  username: z.string().min(1, "Usuário obrigatório"),
  password: z.string().min(1, "Senha obrigatória"),
});

type FormData = z.infer<typeof schema>;

interface PageLockModalProps {
  eventTime: number;
  eventName: string;
  /**
   * `true` quando a pausa estourou o `limit` (status = LATE). Não chega a
   * LOCKED ainda, mas o operador já está em atraso. Espelha o legado, que
   * trocava o ícone para variant laranja quando LATE.
   */
  eventLate?: boolean;
  /**
   * Tempo (em segundos) ANTES do evento virar LATE — `pause.limit * 60`.
   * Vem do WS no campo `eventLate` (nome enganoso) e é mapeado pelo hook.
   */
  pauseLimit?: number;
  /**
   * Tempo TOTAL (em segundos) ANTES do evento virar LOCKED — já inclui
   * tolerance. Vem do WS no campo `eventLimit`.
   */
  totalLimit?: number;
  onUnlockSuccess: () => void;
}

/**
 * Painel de countdown — 1 contador grande no centro mostrando o tempo
 * restante até o **próximo marco**, com uma linha discreta abaixo
 * mostrando o marco seguinte.
 *
 * - **ABERTO**: grande = "Restante da pausa" (até virar LATE), sub =
 *   "bloqueio em HH:MM:SS" (até virar LOCKED).
 * - **LATE**: grande = "Até bloqueio" (laranja/vermelho), sub mostra há
 *   quanto tempo o operador está em atraso.
 *
 * `Math.max(0, ...)` evita negativos quando o relógio do client
 * desincroniza com o server (atraso na transição LATE/LOCKED).
 */
function CountdownPanel({
  elapsed,
  pauseLimit,
  totalLimit,
  isLate,
}: {
  elapsed: number;
  pauseLimit: number;
  totalLimit: number;
  isLate: boolean;
}) {
  const remainingToLate = Math.max(0, pauseLimit - elapsed);
  const remainingToLock = Math.max(0, totalLimit - elapsed);
  const overdue = Math.max(0, elapsed - pauseLimit);

  // Próximo marco que interessa: se já está em LATE, o que importa é o
  // bloqueio; senão, é o atraso. O secundário sempre mostra o marco
  // posterior, em linha discreta.
  const main = isLate
    ? { label: "Restante até bloqueio", value: remainingToLock }
    : { label: "Restante da pausa", value: remainingToLate };

  const subPrefix = isLate ? "em atraso há" : "bloqueio em";
  const subValue = isLate ? overdue : remainingToLock;

  const mainCloseToZero = main.value <= 10;
  const mainClass = isLate
    ? mainCloseToZero
      ? "text-red-600 dark:text-red-400 animate-pulse"
      : "text-orange-600 dark:text-orange-400"
    : mainCloseToZero
      ? "text-red-600 dark:text-red-400"
      : "text-foreground";

  return (
    <div className="mt-4 rounded-xl border border-border bg-card/40 px-4 py-4 text-center">
      <p className="text-[10px] uppercase tracking-wide font-semibold text-muted-foreground">
        {main.label}
      </p>
      <p
        className={cn(
          "text-4xl font-bold font-mono leading-none mt-1 tabular-nums",
          mainClass,
        )}
      >
        {sec2time(main.value)}
      </p>
      <p className="text-xs text-muted-foreground mt-2">
        {subPrefix}{" "}
        <span className="font-mono font-semibold text-foreground">
          {sec2time(subValue)}
        </span>
      </p>
    </div>
  );
}

const cpfMaskOptions = {
  mask: [
    /\d/,
    /\d/,
    /\d/,
    ".",
    /\d/,
    /\d/,
    /\d/,
    ".",
    /\d/,
    /\d/,
    /\d/,
    "-",
    /\d/,
    /\d/,
  ],
};

export function PageLockModal({
  eventTime,
  eventName,
  eventLate = false,
  pauseLimit,
  totalLimit,
  onUnlockSuccess,
}: PageLockModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Timer interno — espelha o legado (AgentLayout/PageLockModal.js:13-21).
  // Re-sync com eventTime quando muda (ex.: server reenvia event-status com
  // valor atualizado). Sem este timer o tempo fica congelado no modal.
  const [elapsedSeconds, setElapsedSeconds] = useState(eventTime);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com prop externa `eventTime` vinda do WS/backend
    setElapsedSeconds(eventTime);
  }, [eventTime]);
  useEffect(() => {
    const id = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const maskitoRef = useMaskito({ options: cpfMaskOptions });
  const rhfRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  // Register username field but keep ref separate so we can merge with maskito
  const { ref: registerRef, ...registerProps } = register("username");

  // Merged callback ref: apply both maskito and RHF registration ref
  const mergedRef = useCallback(
    (el: HTMLInputElement | null) => {
      maskitoRef(el);
      rhfRef.current = el;
      registerRef(el);
    },
    [maskitoRef, registerRef],
  );

  const onSubmit = async (data: FormData) => {
    setIsSubmitting(true);
    setServerError(null);
    // Backend grava `agent_login` COM máscara (`777.777.777-77`) e busca
    // por igualdade exata. Remover a máscara aqui → "Usuário não encontrado".
    // Espelha o legado (memória `agent-login-cpf-masked`).
    const result = await operatorApi.unlock({
      username: data.username,
      password: data.password,
    });
    setIsSubmitting(false);
    if (result.error) {
      setServerError(result.error);
    } else {
      onUnlockSuccess();
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-md mx-4 p-8 flex flex-col items-center gap-6">
        {/* Icon — troca para alerta laranja quando LATE.
            Espelha o legado (PageLockModal.js:49-58) que usava gradient
            laranja para indicar atraso. */}
        <div
          className={cn(
            "w-16 h-16 rounded-full flex items-center justify-center transition-colors",
            eventLate
              ? "bg-orange-100 dark:bg-orange-950/30"
              : "bg-blue-100 dark:bg-blue-950/30",
          )}
        >
          {eventLate ? (
            <AlertTriangle
              size={32}
              className="text-orange-600 dark:text-orange-400"
            />
          ) : (
            <Lock size={32} className="text-blue-600 dark:text-blue-400" />
          )}
        </div>

        {/* Title + badge LATE */}
        <div className="text-center w-full">
          <h2 className="text-xl font-bold text-foreground">
            Estação de trabalho bloqueada
          </h2>
          <p className="text-muted-foreground text-sm mt-1">{eventName}</p>
          {eventLate && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-400 bg-orange-100 dark:bg-orange-950/30 px-2.5 py-1 rounded-full">
              <AlertTriangle size={12} />
              Em atraso — pausa excedeu o tempo permitido
            </p>
          )}

          {/* 1 contador grande + sub — renderiza só quando temos os limites
              (caso contrário, o modal cai para o layout legado sem countdown). */}
          {pauseLimit !== undefined && totalLimit !== undefined && (
            <CountdownPanel
              elapsed={elapsedSeconds}
              pauseLimit={pauseLimit}
              totalLimit={totalLimit}
              isLate={eventLate}
            />
          )}
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="w-full flex flex-col gap-4"
        >
          {serverError && (
            <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm rounded-lg px-3 py-2">
              {serverError}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-foreground">CPF</label>
            <input
              {...registerProps}
              ref={mergedRef}
              type="text"
              inputMode="numeric"
              placeholder="000.000.000-00"
              onInput={(e) =>
                setValue("username", (e.target as HTMLInputElement).value, {
                  shouldValidate: true,
                })
              }
              className={cn(
                "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors",
                errors.username
                  ? "border-red-400 focus:border-red-500"
                  : "border-border focus:border-primary",
              )}
            />
            {errors.username && (
              <p className="text-xs text-red-500">{errors.username.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-foreground">Senha</label>
            <input
              {...register("password")}
              type="password"
              placeholder="••••••••"
              className={cn(
                "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors",
                errors.password
                  ? "border-red-400 focus:border-red-500"
                  : "border-border focus:border-primary",
              )}
            />
            {errors.password && (
              <p className="text-xs text-red-500">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-primary text-primary-foreground rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors"
          >
            {isSubmitting ? "Desbloqueando..." : "Desbloquear"}
          </button>
        </form>
      </div>
    </div>
  );
}
