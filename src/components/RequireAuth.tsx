/**
 * Auth guards — EzCall dual-auth
 *
 * `AdminRequireAuth` protege rotas administrativas (token `ezcall_token`);
 * `AgentRequireAuth` protege o painel do operador (token `ezcall_agent_token`).
 * Redireciona para a tela de login correspondente quando não autenticado.
 *
 * @module components/RequireAuth
 */

"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useAgentAuth } from "@/hooks/use-agent-auth";

export function AdminRequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, isHydrated } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isHydrated) return;
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, isHydrated, router]);

  if (!isHydrated) return null;
  if (isLoading) return null;
  if (!isAuthenticated) return null;
  return <>{children}</>;
}

export function AgentRequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, isHydrated } = useAgentAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isHydrated) return;
    if (!isLoading && !isAuthenticated) {
      router.replace("/operator/login");
    }
  }, [isAuthenticated, isLoading, isHydrated, router]);

  if (!isHydrated) return null;
  if (isLoading) return null;
  if (!isAuthenticated) return null;
  return <>{children}</>;
}
