"use client";

import React from "react";
import NextDynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { AdminAuthProvider } from "@/contexts/admin-auth-context";
import Layout from "@/components/Layout";
import {
  LayoutSlotsProvider,
  useLayoutSlots,
} from "@/components/LayoutSlots";
import { PreferenceProvider } from "@/lib/preferences";

export const dynamic = "force-dynamic";

const AdminRequireAuth = NextDynamic(
  () => import("@/components/RequireAuth").then((m) => m.AdminRequireAuth),
  { ssr: false },
);

/**
 * Wrapper do shell admin. Quando a rota pertence a `/monitoring/*`,
 * NÃO envolve com `<Layout>` admin — esse segmento usa shell próprio
 * (MonitoringShell) definido em `monitoring/layout.tsx`. Sidebar admin
 * fica persistente nas demais rotas via Provider que continua montado.
 */
function PersistentLayoutShell({ children }: { children: React.ReactNode }) {
  const { setTitleSlot, setActionsSlot, full, stickyFriendly } =
    useLayoutSlots();
  const pathname = usePathname() ?? "";
  const isMonitoring = pathname.startsWith("/monitoring");

  if (isMonitoring) {
    return <>{children}</>;
  }

  return (
    <Layout
      titleSlotRef={setTitleSlot}
      actionsSlotRef={setActionsSlot}
      full={full}
      stickyFriendly={stickyFriendly}
    >
      {children}
    </Layout>
  );
}

/**
 * Conecta o `PreferenceProvider` a um identificador estável do usuário.
 *
 * Extrai o `sub` (user id) do payload do JWT token. JWT muda a cada
 * login mas o `sub` é o mesmo usuário — preferências persistem entre
 * sessões.
 *
 * Por que não usar `useAdminAuth().user`?
 *   - O context só popula após `/auth/check` resolver (assíncrono).
 *   - Durante o primeiro render, user é null → cai em "anonymous" e
 *     grava preferências com prefixo errado, perdidas na hidratação.
 *
 * Por que ler do localStorage direto?
 *   - Token está disponível instantaneamente no primeiro paint.
 *   - Não depende de fetch/async/context.
 */
function decodeJwtUid(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    // base64url → base64 padrão
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "="));
    const payload = JSON.parse(json) as { uid?: string | number; sub?: string | number };
    // EzCall usa `uid`; mantém fallback para `sub` padrão.
    const id = payload.uid ?? payload.sub;
    return id != null ? String(id) : null;
  } catch {
    return null;
  }
}

function readUserKey(): string {
  if (typeof window === "undefined") return "anonymous";
  const t = window.localStorage.getItem("ezcall_token");
  if (!t) return "anonymous";
  const uid = decodeJwtUid(t);
  return uid ? `u_${uid}` : "anonymous";
}

function UserScopedPreferences({ children }: { children: React.ReactNode }) {
  // Lazy initial state — lê do localStorage no primeiro render.
  const [userKey, setUserKey] = React.useState<string>(() => readUserKey());

  // Detecta login/logout (token gravado/removido na mesma aba ou em outra).
  // Polling 500ms é suficiente — login é raro e custo é desprezível.
  React.useEffect(() => {
    const interval = setInterval(() => {
      const next = readUserKey();
      setUserKey((prev) => (prev === next ? prev : next));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  return (
    <PreferenceProvider userId={userKey}>{children}</PreferenceProvider>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminAuthProvider>
      <AdminRequireAuth>
        <UserScopedPreferences>
          <LayoutSlotsProvider>
            <PersistentLayoutShell>{children}</PersistentLayoutShell>
          </LayoutSlotsProvider>
        </UserScopedPreferences>
      </AdminRequireAuth>
    </AdminAuthProvider>
  );
}
