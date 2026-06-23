/**
 * Login Page (EzCall admin)
 *
 * Tela de autenticação do painel administrativo. Usa `useAdminAuth` (token
 * dedicado `ezcall_token`, JWT Bearer). O painel do operador tem rota e
 * componente separados em `AgentLogin`.
 *
 * @module views/Login
 */

"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, CheckCircle } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/Button";
import EzCallLogo from "@/components/EzCallLogo";
import { Input } from "@/components/Form";
import { APP_NAME } from "@/environments";
import { useAdminAuth } from "@/hooks/use-admin-auth";

export function LoginView() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading: authLoading } = useAdminAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated && !authLoading) {
      router.push("/");
    }
  }, [isAuthenticated, authLoading, router]);

  const handleLogin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLoading(true);
      setError("");

      try {
        const result = await login({ username, password, remember: false });
        if (result.error) {
          setError(result.error || "Erro ao fazer login. Verifique suas credenciais.");
          toast(result.error || "Erro ao fazer login", "error");
        } else {
          toast("Login realizado com sucesso!", "success");
          router.push("/");
        }
      } catch {
        setError("Erro de conexão com o servidor");
        toast("Erro de conexão com o servidor", "error");
      } finally {
        setLoading(false);
      }
    },
    [username, password, login, router],
  );

  return (
    <div className="min-h-screen bg-secondary flex items-center justify-center p-6 font-sans">
      <div className="max-w-5xl w-full bg-card rounded-2xl border border-border overflow-hidden flex min-h-[640px] shadow-xl shadow-border/50">
        {/* Left Side - Branding */}
        <div className="w-1/2 bg-gradient-to-br from-indigo-900 via-indigo-800 to-indigo-900 dark:from-indigo-950 dark:via-indigo-900 dark:to-indigo-950 text-white p-16 flex flex-col justify-between relative overflow-hidden hidden md:flex">
          <div
            className="absolute inset-0 opacity-[0.03]"
            style={{
              backgroundImage: "radial-gradient(circle, #ffffff 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />
          <div className="relative z-10">
            <div className="flex items-center space-x-3 mb-12">
              <EzCallLogo className="w-32 h-auto text-white" />
            </div>
            <h2 className="text-5xl font-bold leading-tight mb-8 tracking-tight text-white">
              Plataforma de atendimento inteligente.
            </h2>
            <p className="text-indigo-100 dark:text-indigo-200 text-lg leading-relaxed max-w-md">
              Gerencie equipes, filas e ramais com controle total em tempo real.
            </p>
          </div>
          <div className="relative z-10 space-y-6">
            {["Monitoramento em tempo real", "Call Center & PBX integrados", "Gestão de agentes e pausas"].map((item) => (
              <div key={item} className="flex items-center space-x-4">
                <div className="bg-indigo-500/20 dark:bg-indigo-500/30 p-2 rounded-full">
                  <CheckCircle size={20} className="text-indigo-400 dark:text-indigo-300" />
                </div>
                <span className="text-indigo-100 dark:text-indigo-200 text-base font-medium">{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Side - Login Form */}
        <div className="w-full md:w-1/2 p-16 flex flex-col justify-center bg-card">
          <div className="mb-12">
            <h3 className="text-3xl font-bold text-foreground mb-3 tracking-tight">
              Acesse sua conta
            </h3>
            <p className="text-muted-foreground text-base">
              Bem-vindo de volta ao {APP_NAME}.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-8">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            <div className="relative">
              <div className="absolute left-4 top-[2.75rem] flex items-center pointer-events-none text-muted-foreground z-10">
                <Mail size={20} />
              </div>
              <Input
                name="username"
                label="Usuário"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="seu.usuario"
                disabled={loading}
                className="pl-12"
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
              disabled={loading}
              variant="primary"
              size="lg"
              className="w-full shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 hover:-translate-y-0.5"
            >
              {loading ? (
                <span className="flex items-center justify-center">
                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Entrando...
                </span>
              ) : (
                <>Entrar <ArrowRight size={18} /></>
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
