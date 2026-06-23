"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { adminAuthApi } from "@/lib/api/auth";
import { getEzcallToken, clearEzcallToken } from "@/lib/api/base";
import { withBasePath } from "@/lib/base-path";
import type { AdminUser, AdminLoginRequest } from "@/types/auth";

interface AdminAuthContextValue {
  user: AdminUser | null;
  isLoading: boolean;
  isHydrated: boolean;
  isAuthenticated: boolean;
  login: (credentials: AdminLoginRequest) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  mutate: () => void;
  hasModule: (module: string) => boolean;
  isAdmin: () => boolean;
  /** Checa se o usuário possui a permissão fornecida (single ou OR). Sempre `false` antes do snapshot carregar. */
  hasPermission: (permission: string | string[]) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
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
      if (!getEzcallToken()) {
        setIsLoading(false);
        return;
      }

      try {
        const result = await adminAuthApi.check();
        if (cancelled) return;
        if (result.data) {
          setUser(result.data);
        } else {
          // Token inválido/expirado (401) → apaga o token stale antes de cair
          // na tela de login; senão a verificação dispara de novo a cada mount
          // e o 401 fica em loop. Erros transitórios (rede/500) preservam o
          // token (não é "token inválido" — o usuário pode seguir logado).
          if (result.status === 401) clearEzcallToken();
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

  const login = useCallback(async (credentials: AdminLoginRequest) => {
    const result = await adminAuthApi.login(credentials);
    if (result.error) return { error: result.error };
    const check = await adminAuthApi.check();
    if (check.data) setUser(check.data);
    return {};
  }, []);

  const logout = useCallback(async () => {
    await adminAuthApi.logout();
    setUser(null);
    // basePath do Next NÃO é aplicado a window.location.href (só a <Link>/router/redirect).
    // withBasePath = helper canônico ("" em DEV, "/ezcall" em PROD via NEXT_PUBLIC_BASE_PATH).
    window.location.href = withBasePath("/login");
  }, []);

  const mutate = useCallback(async () => {
    const result = await adminAuthApi.check();
    if (result.data) setUser(result.data);
    else setUser(null);
  }, []);

  const hasModule = useCallback(
    (module: string) => user?.modules?.includes(module) ?? false,
    [user],
  );

  const isAdmin = useCallback(() => user?.role === "ADMIN", [user]);

  const hasPermission = useCallback(
    (permission: string | string[]) => {
      const userPerms = user?.permissions ?? [];
      if (userPerms.length === 0) return false;
      const required = Array.isArray(permission) ? permission : [permission];
      return required.some((p) => userPerms.includes(p));
    },
    [user],
  );

  return (
    <AdminAuthContext.Provider
      value={{
        user: user ?? null,
        isLoading,
        isHydrated,
        isAuthenticated: !!user,
        login,
        logout,
        mutate,
        hasModule,
        isAdmin,
        hasPermission,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be inside AdminAuthProvider");
  return ctx;
}
