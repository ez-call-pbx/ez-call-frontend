"use client";

import { useEffect, useState } from "react";
import { Lock, User, ShieldCheck, CheckCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { operatorApi } from "@/lib/api/operator";
import { sec2time } from "@/lib/formatters";
import { cn } from "@/lib/utils";

type Tab = "agent" | "coordinator";

const coordinatorSchema = z.object({
  username: z.string().min(1, "Usuário obrigatório"),
  password: z.string().min(1, "Senha obrigatória"),
  reason: z.string().min(20, "Motivo deve ter ao menos 20 caracteres"),
});

type CoordinatorFormData = z.infer<typeof coordinatorSchema>;

interface EventLockModalProps {
  eventName: string;
  eventDelay: number;
  onUnlockSuccess: () => void;
}

export function EventLockModal({
  eventName,
  eventDelay,
  onUnlockSuccess,
}: EventLockModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>("agent");
  const [agentSent, setAgentSent] = useState(false);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [coordError, setCoordError] = useState<string | null>(null);
  const [coordLoading, setCoordLoading] = useState(false);

  // Timer interno — espelha o legado. Re-sync com eventDelay quando muda
  // (server pode reenviar event-status atualizado durante o modal aberto).
  const [elapsedSeconds, setElapsedSeconds] = useState(eventDelay);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com prop externa `eventDelay` vinda do WS/backend
    setElapsedSeconds(eventDelay);
  }, [eventDelay]);
  useEffect(() => {
    const id = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CoordinatorFormData>({
    resolver: zodResolver(coordinatorSchema),
  });

  const handleAgentRequest = async () => {
    setAgentLoading(true);
    setAgentError(null);
    const result = await operatorApi.unlockRequest({ type: "agent" });
    setAgentLoading(false);
    if (result.error) {
      setAgentError(result.error);
    } else {
      setAgentSent(true);
    }
  };

  const handleCoordinatorSubmit = async (data: CoordinatorFormData) => {
    setCoordLoading(true);
    setCoordError(null);
    const result = await operatorApi.unlockRequest({
      type: "coordinator",
      username: data.username,
      password: data.password,
      reason: data.reason,
    });
    setCoordLoading(false);
    if (result.error) {
      setCoordError(result.error);
    } else {
      onUnlockSuccess();
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-5 border-b border-border">
          <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/30 flex items-center justify-center flex-shrink-0">
            <Lock size={20} className="text-red-600 dark:text-red-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              Evento bloqueado
            </h2>
            <p className="text-xs text-muted-foreground">
              {eventName} •{" "}
              <span className="font-mono">{sec2time(elapsedSeconds)}</span> em atraso
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          <button
            onClick={() => setActiveTab("agent")}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors",
              activeTab === "agent"
                ? "text-primary border-b-2 border-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <User size={14} />
            Agente
          </button>
          <button
            onClick={() => setActiveTab("coordinator")}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors",
              activeTab === "coordinator"
                ? "text-primary border-b-2 border-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ShieldCheck size={14} />
            Coordenador
          </button>
        </div>

        {/* Tab content */}
        <div className="p-6">
          {activeTab === "agent" && (
            <div className="flex flex-col items-center gap-4 text-center">
              {agentSent ? (
                <div className="flex flex-col items-center gap-3 py-4">
                  <CheckCircle
                    size={48}
                    className="text-emerald-500 dark:text-emerald-400"
                  />
                  <p className="text-sm font-medium text-foreground">
                    Solicitação enviada com sucesso
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Aguarde a aprovação do coordenador.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Solicite o desbloqueio ao coordenador responsável.
                  </p>
                  {agentError && (
                    <div className="w-full bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm rounded-lg px-3 py-2">
                      {agentError}
                    </div>
                  )}
                  <button
                    onClick={handleAgentRequest}
                    disabled={agentLoading}
                    className="w-full bg-primary text-primary-foreground rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors"
                  >
                    {agentLoading ? "Enviando..." : "Solicitar Desbloqueio"}
                  </button>
                </>
              )}
            </div>
          )}

          {activeTab === "coordinator" && (
            <form
              onSubmit={handleSubmit(handleCoordinatorSubmit)}
              className="flex flex-col gap-4"
            >
              {coordError && (
                <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm rounded-lg px-3 py-2">
                  {coordError}
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-foreground">
                  Usuário Coordenador
                </label>
                <input
                  {...register("username")}
                  type="text"
                  placeholder="Usuário"
                  className={cn(
                    "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors",
                    errors.username
                      ? "border-red-400 focus:border-red-500"
                      : "border-border focus:border-primary",
                  )}
                />
                {errors.username && (
                  <p className="text-xs text-red-500">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-foreground">
                  Senha
                </label>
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
                  <p className="text-xs text-red-500">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-foreground">
                  Motivo
                </label>
                <textarea
                  {...register("reason")}
                  rows={3}
                  placeholder="Descreva o motivo do desbloqueio (mínimo 20 caracteres)..."
                  className={cn(
                    "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors resize-none",
                    errors.reason
                      ? "border-red-400 focus:border-red-500"
                      : "border-border focus:border-primary",
                  )}
                />
                {errors.reason && (
                  <p className="text-xs text-red-500">{errors.reason.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={coordLoading}
                className="w-full bg-primary text-primary-foreground rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 transition-colors"
              >
                {coordLoading ? "Desbloqueando..." : "Autorizar Desbloqueio"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
