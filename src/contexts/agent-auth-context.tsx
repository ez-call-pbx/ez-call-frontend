"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { agentAuthApi } from "@/lib/api/agent-auth";
import { getEzcallAgentToken, clearEzcallAgentToken } from "@/lib/api/base";
import { withBasePath } from "@/lib/base-path";
import type { AgentUser, AgentLoginRequest } from "@/types/auth";

interface AgentAuthContextValue {
  user: AgentUser | null;
  isLoading: boolean;
  isHydrated: boolean;
  isAuthenticated: boolean;
  login: (credentials: AgentLoginRequest) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  removeDND: () => Promise<void>;
  mutate: () => void;
}

const AgentAuthContext = createContext<AgentAuthContextValue | null>(null);

export function AgentAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AgentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHydrated, setIsHydrated] = useState(false);

  // Garante consistência SSR→cliente antes de verificar auth
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com fase SSR→CSR
    setIsHydrated(true);
  }, []);

  // Verificar autenticação uma única vez ao montar — sem polling
  useEffect(() => {
    if (!isHydrated) return;

    let cancelled = false;

    const checkAuth = async () => {
      if (!getEzcallAgentToken()) {
        setIsLoading(false);
        return;
      }

      try {
        const result = await agentAuthApi.check();
        if (cancelled) return;
        if (result.data) {
          setUser(result.data);
        } else {
          // Token inválido/expirado (401) → apaga o token stale antes de cair
          // na tela de login; senão a verificação dispara de novo a cada mount
          // e o 401 fica em loop. Erros transitórios (rede/500) preservam o
          // token (não é "token inválido" — o usuário pode seguir logado).
          if (result.status === 401) clearEzcallAgentToken();
          setUser(null);
        }
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    checkAuth();
    return () => {
      cancelled = true;
    };
  }, [isHydrated]);

  const login = useCallback(async (credentials: AgentLoginRequest) => {
    const result = await agentAuthApi.login(credentials);
    if (result.error) return { error: result.error };
    const check = await agentAuthApi.check();
    if (check.data) setUser(check.data);
    return {};
  }, []);

  const logout = useCallback(async () => {
    await agentAuthApi.logout();
    setUser(null);
    // basePath do Next NÃO é aplicado a window.location.href (só a <Link>/router/redirect).
    // withBasePath = helper canônico ("" em DEV, "/ezcall" em PROD via NEXT_PUBLIC_BASE_PATH).
    window.location.href = withBasePath("/operator/login");
  }, []);

  const mutate = useCallback(async () => {
    const result = await agentAuthApi.check();
    if (result.data) setUser(result.data);
    else setUser(null);
  }, []);

  const removeDND = useCallback(async () => {
    await agentAuthApi.removeDND();
    await mutate();
  }, [mutate]);

  return (
    <AgentAuthContext.Provider
      value={{
        user: user ?? null,
        isLoading,
        isHydrated,
        isAuthenticated: !!user,
        login,
        logout,
        removeDND,
        mutate,
      }}
    >
      {children}
    </AgentAuthContext.Provider>
  );
}

export function useAgentAuth(): AgentAuthContextValue {
  const ctx = useContext(AgentAuthContext);
  if (!ctx) throw new Error("useAgentAuth must be inside AgentAuthProvider");
  return ctx;
}
