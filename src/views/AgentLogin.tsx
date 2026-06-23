/**
 * Login do Agente Page
 *
 * Autenticação dedicada para agentes/operadores do call center.
 *
 * Visual: espelha o layout split-screen do Login admin (`views/Login.tsx`)
 * para consistência da plataforma — mesma estrutura, mesma proporção,
 * mesmos campos. Diferencia por:
 *   - Paleta slate/grafite no hero (admin é indigo) — visual "operacional,
 *     sem distração". Logo roxa contrasta forte e fica protagonista.
 *   - Bullets contextualizados ao operador (atendimento, pausas, status).
 *   - Badge "Painel do Operador" no header do form em slate.
 *   - Botão "Entrar" slate-700 (acento da paleta) — diferencia do botão
 *     primary roxo do admin.
 *   - Mesma `EzCallLogo` da área autenticada (consistência de marca).
 *
 * Backend: login espera CPF com máscara (`777.777.777-77`) — vide memo
 * `feedback-agent-login-cpf-masked`. Não normalizar antes de enviar.
 *
 * @module views/AgentLogin
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMaskito } from "@maskito/react";
import {
  Lock,
  Headphones,
  CheckCircle,
  PhoneCall,
  Coffee,
  Activity,
} from "lucide-react";
import { useAgentAuth } from "@/hooks/use-agent-auth";
import { APP_NAME } from "@/environments";
import { Input } from "@/components/Form";
import { Button } from "@/components/Button";
import EzCallLogo from "@/components/EzCallLogo";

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

export function AgentLogin() {
  const { login } = useAgentAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cpfRef = useMaskito({ options: cpfMaskOptions });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // Backend grava `agent_login` com máscara CPF (000.000.000-00) — enviar
    // exatamente como digitado preserva o match. Espelha o legado.
    const result = await login({
      username,
      password,
    });

    setLoading(false);

    if (result.error) {
      setError(result.error);
    } else {
      router.replace("/operator/dashboard");
    }
  };

  return (
    <div className="min-h-screen bg-secondary flex items-center justify-center p-6 font-sans">
      <div className="max-w-5xl w-full bg-card rounded-2xl border border-border overflow-hidden flex min-h-[640px] shadow-xl shadow-border/50">
        {/* Left Side - Branding (Operator Slate/Graphite) */}
        <div className="w-1/2 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-white p-16 flex flex-col justify-between relative overflow-hidden hidden md:flex">
          {/* Background pattern */}
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                "radial-gradient(circle, #ffffff 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />

          <div className="relative z-10">
            <div className="flex items-center space-x-3 mb-12">
              <EzCallLogo className="w-32 h-auto text-white" />
            </div>
            <h2 className="text-5xl font-bold leading-tight mb-8 tracking-tight text-white">
              Atenda com mais foco e controle.
            </h2>
            <p className="text-slate-300 text-lg leading-relaxed max-w-md">
              O painel do operador concentra fila, pausas e status em uma
              única tela — pra você atender sem distração.
            </p>
          </div>

          <div className="relative z-10 space-y-6">
            <div className="flex items-center space-x-4">
              <div className="bg-slate-700/60 p-2 rounded-full">
                <PhoneCall size={20} className="text-slate-200" />
              </div>
              <span className="text-slate-200 text-base font-medium">
                Atendimento direto na fila
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <div className="bg-slate-700/60 p-2 rounded-full">
                <Coffee size={20} className="text-slate-200" />
              </div>
              <span className="text-slate-200 text-base font-medium">
                Controle de pausas e bloqueios
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <div className="bg-slate-700/60 p-2 rounded-full">
                <Activity size={20} className="text-slate-200" />
              </div>
              <span className="text-slate-200 text-base font-medium">
                Status em tempo real
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <div className="bg-slate-700/60 p-2 rounded-full">
                <CheckCircle size={20} className="text-slate-200" />
              </div>
              <span className="text-slate-200 text-base font-medium">
                Notificações de supervisão
              </span>
            </div>
          </div>
        </div>

        {/* Right Side - Login Form */}
        <div className="w-full md:w-1/2 p-16 flex flex-col justify-center bg-card">
          {/* Logo no topo (visível também no mobile, onde o hero some) */}
          <div className="md:hidden mb-8 flex justify-center">
            <EzCallLogo className="w-28 h-auto" />
          </div>

          <div className="mb-10">
            {/* Badge contextual — evita confusão com o login admin */}
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold uppercase tracking-wider mb-4">
              <Headphones size={14} />
              Painel do Operador
            </span>
            <h3 className="text-3xl font-bold text-foreground mb-3 tracking-tight">
              Faça login para atender
            </h3>
            <p className="text-muted-foreground text-base">
              Bem-vindo de volta ao {APP_NAME}.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm rounded-xl px-4 py-3">
                {error}
              </div>
            )}

            {/* CPF — input nativo com maskito (Input catalogado não suporta
                callback refs externos sem refactor). Estilo casa com o Input
                do admin. */}
            <div className="flex flex-col gap-2">
              <label
                htmlFor="username"
                className="text-sm font-medium text-foreground"
              >
                CPF
              </label>
              <input
                id="username"
                ref={cpfRef}
                type="text"
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={username}
                onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
                required
                disabled={loading}
                className="w-full bg-card dark:bg-secondary border border-border rounded-lg px-4 py-2.5 text-sm outline-none transition-all hover:border-primary focus:border-primary disabled:opacity-60"
              />
            </div>

            <div className="relative">
              <div className="absolute left-4 top-[2.75rem] flex items-center pointer-events-none text-muted-foreground z-10">
                <Lock size={20} />
              </div>
              <Input
                name="password"
                label="Senha"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                disabled={loading}
                className="pl-12"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={loading}
              className="w-full !bg-slate-800 hover:!bg-slate-900 dark:!bg-slate-700 dark:hover:!bg-slate-600"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Entrando...
                </span>
              ) : (
                "Entrar"
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
