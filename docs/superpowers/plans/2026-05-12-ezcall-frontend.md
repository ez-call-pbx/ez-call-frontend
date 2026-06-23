# EzCall Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `ez-call-frontend` by copying the base project (`ezcrm/versions/base/frontend`) and replacing its JWT/localStorage auth with EzCall's cookie-based dual-profile auth, then implementing all EzCall modules following the base's component patterns.

**Architecture:** Copy base project wholesale, then make surgical changes: 3 files for auth replacement, new module classes in `lib/api/`, new hooks in `hooks/`, new views in `views/`, new module components in `modules/`. Base components (DataTable, Form, Dialog, FilterDrawer, etc.) are used as-is.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind + shadcn/ui, react-hook-form + Zod, SWR, Sonner, recharts, socket.io-client, @maskito/react

**Source of truth:** Visual/structure → base project at `/Users/carlos/root/ezcrm/versions/base/frontend`. Logic/fields/endpoints → current production at `/Users/carlos/root/ezcall/versions/producao/v2/ez-call-front`.

---

## Phase 1 — Bootstrap & Auth Replacement

### Task 1: Copy base project and configure environments

**Files:**
- Copy entire `/Users/carlos/root/ezcrm/versions/base/frontend` → `/Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend`
- Modify: `ez-call-frontend/src/environments.ts`
- Modify: `ez-call-frontend/.env.local` (create)

- [ ] **Step 1: Copy base project**

```bash
# From the v2 directory
cp -r /Users/carlos/root/ezcrm/versions/base/frontend/. \
      /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/

# Verify docs folder preserved
ls /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend/docs/
# Expected: specs/ superpowers/ (both should appear)
```

- [ ] **Step 2: Rewrite `src/environments.ts` for EzCall**

Replace the entire file content:

```typescript
export const BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:88/ezcall/api";

export const WS_SERVER_URL =
  process.env.NEXT_PUBLIC_SERVER_WS_URL ||
  "ws://localhost:88/ezcall/ws/ez-call-server-ws";

export const WS_AGENT_URL =
  process.env.NEXT_PUBLIC_AGENT_WS_URL ||
  "ws://localhost:88/ezcall/ws/ez-call-agent-ws";

// Legacy alias kept for api/config.ts compatibility
export const CLIENT_API_BASE = BASE_URL;
```

- [ ] **Step 3: Create `.env.local`**

```bash
NEXT_PUBLIC_BACKEND_URL=http://localhost:88/ezcall/api
NEXT_PUBLIC_SERVER_WS_URL=ws://localhost:88/ezcall/ws/ez-call-server-ws
NEXT_PUBLIC_AGENT_WS_URL=ws://localhost:88/ezcall/ws/ez-call-agent-ws
```

- [ ] **Step 4: Install dependencies and verify build**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
npm install
# Add react-draggable (not in base):
npm install react-draggable
npm install --save-dev @types/react-draggable
npm run build
# Expected: build completes (may have type errors from base's own modules — acceptable at this step)
```

- [ ] **Step 5: Commit**

```bash
git init
git add -A
git commit -m "feat: bootstrap from base project (ezcrm)"
```

---

### Task 2: Replace `src/lib/api/base.ts` — cookie auth

**Files:**
- Modify: `src/lib/api/base.ts`

- [ ] **Step 1: Replace `base.ts` entirely**

```typescript
import { API_CONFIG } from "./config";

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
  status?: number;
}

export class ApiService {
  private baseUrl: string;

  constructor(baseUrl: string = API_CONFIG.BASE_URL) {
    this.baseUrl = baseUrl;
  }

  protected async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<ApiResponse<T>> {
    try {
      const finalEndpoint = endpoint.startsWith("/")
        ? endpoint
        : `/${endpoint}`;
      const url = `${this.baseUrl}${finalEndpoint}`;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        ...(options.headers as Record<string, string>),
      };

      const response = await fetch(url, {
        ...options,
        headers,
        credentials: "include",
      });

      if (response.status === 204) {
        return { data: undefined as T };
      }

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        return {
          error: `Erro ao processar resposta: ${response.status} ${response.statusText}`,
        };
      }

      if (!response.ok) {
        const errorData = data as { error?: string; message?: string };
        const errorMessage =
          errorData?.message ||
          errorData?.error ||
          `Erro ${response.status}: ${response.statusText}`;

        if (response.status === 401) {
          const isLoginRequest =
            options.method === "POST" &&
            (finalEndpoint.endsWith("/auth/login/") ||
              finalEndpoint.endsWith("/painel-agentes/login/"));

          if (typeof window !== "undefined" && !isLoginRequest) {
            const isAgentRoute = window.location.pathname.startsWith("/operador");
            window.location.href = isAgentRoute ? "/operador/login" : "/login";
          }

          return { error: errorMessage, status: 401 };
        }

        return { error: errorMessage, status: response.status };
      }

      return { data: data as T };
    } catch (error) {
      console.error("API Request Error:", error);
      return { error: "Erro de conexão com o servidor" };
    }
  }

  protected async get<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: "GET" });
  }

  protected async post<T>(
    endpoint: string,
    data: Record<string, unknown> | object,
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  protected async put<T>(
    endpoint: string,
    data: Record<string, unknown> | object,
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  protected async patch<T>(
    endpoint: string,
    data: Record<string, unknown> | object,
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  protected async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: "DELETE" });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/api/base.ts
git commit -m "feat: replace ApiService auth — cookie credentials, remove Bearer token"
```

---

### Task 3: Replace `src/lib/swr.ts` — cookie fetcher

**Files:**
- Modify: `src/lib/swr.ts`

- [ ] **Step 1: Check existing swr.ts**

```bash
cat src/lib/swr.ts
```

- [ ] **Step 2: Replace fetcher content**

Find the exported fetcher function and replace it. The file likely has a `swrFetcher` or `fetcher` export — replace it with:

```typescript
import { BASE_URL } from "@/environments";

export const swrFetcher = async (url: string) => {
  const fullUrl = url.startsWith("http") ? url : `${BASE_URL}${url}`;

  const res = await fetch(fullUrl, {
    credentials: "include",
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      const isAgentRoute = window.location.pathname.startsWith("/operador");
      window.location.href = isAgentRoute ? "/operador/login" : "/login";
    }
    return;
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(error.message || `HTTP ${res.status}`);
  }

  return res.json();
};
```

Keep any other exports (SWR config, provider, etc.) that the base file has intact.

- [ ] **Step 3: Commit**

```bash
git add src/lib/swr.ts
git commit -m "feat: replace SWR fetcher — cookie credentials, remove Bearer token"
```

---

### Task 4: Create `src/types/auth.ts`

**Files:**
- Create: `src/types/auth.ts`

- [ ] **Step 1: Create auth types**

```typescript
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: "ADMIN" | "USER";
  modules: string[];
  active: boolean;
}

export interface AdminLoginRequest {
  username: string;
  password: string;
  remember: boolean;
}

export interface AgentUser {
  id: string;
  name: string;
  extension: string;
  project: { id: string; name: string };
  project_id: string;
  shift: "INTEGRAL" | "MANHA" | "TARDE";
  entry_time: string;
  break1_time: string;
  lunch_time: string;
  break2_time: string;
  exit_time: string;
}

export interface AgentLoginRequest {
  username: string;
  password: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/types/auth.ts
git commit -m "feat: add EzCall auth types (AdminUser, AgentUser)"
```

---

### Task 5: Create `src/lib/api/auth.ts` and `src/lib/api/agent-auth.ts`

**Files:**
- Modify: `src/lib/api/auth.ts`
- Create: `src/lib/api/agent-auth.ts`

- [ ] **Step 1: Rewrite `src/lib/api/auth.ts`**

```typescript
import { ApiService } from "./base";
import type { AdminLoginRequest, AdminUser } from "@/types/auth";

class AdminAuthApiService extends ApiService {
  async check() {
    return this.get<AdminUser>("/auth/check/");
  }

  async login(credentials: AdminLoginRequest) {
    return this.post<AdminUser>("/auth/login/", credentials);
  }

  async logout() {
    return this.put<void>("/auth/logout/", {});
  }

  async getProfile() {
    return this.get<AdminUser>("/auth/profile/");
  }

  async updateProfile(data: Partial<AdminUser>) {
    return this.put<AdminUser>("/auth/profile/", data);
  }

  async resetPassword(data: { password: string; confirm_password: string }) {
    return this.post<void>("/auth/reset-password/", data);
  }
}

export const adminAuthApi = new AdminAuthApiService();
```

- [ ] **Step 2: Create `src/lib/api/agent-auth.ts`**

```typescript
import { ApiService } from "./base";
import type { AgentLoginRequest, AgentUser } from "@/types/auth";

class AgentAuthApiService extends ApiService {
  async check() {
    return this.get<AgentUser>("/painel-agentes/check/");
  }

  async login(credentials: AgentLoginRequest) {
    return this.post<AgentUser>("/painel-agentes/login/", credentials);
  }

  async logout() {
    return this.put<void>("/painel-agentes/logout/", {});
  }

  async getProfile() {
    return this.get<AgentUser>("/painel-agentes/profile/");
  }

  async removeDND() {
    return this.post<void>("/painel-agentes/remove-dnd/", {});
  }
}

export const agentAuthApi = new AgentAuthApiService();
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/auth.ts src/lib/api/agent-auth.ts
git commit -m "feat: EzCall auth API services (admin cookie + agent cookie)"
```

---

### Task 6: Create `src/contexts/admin-auth-context.tsx` and `src/hooks/use-admin-auth.ts`

**Files:**
- Create: `src/contexts/admin-auth-context.tsx`
- Create: `src/hooks/use-admin-auth.ts`
- Delete: `src/hooks/use-auth.ts` (or keep but replace content)

- [ ] **Step 1: Create `src/contexts/admin-auth-context.tsx`**

```typescript
"use client";

import {
  createContext,
  useContext,
  useCallback,
  type ReactNode,
} from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { adminAuthApi } from "@/lib/api/auth";
import type { AdminUser, AdminLoginRequest } from "@/types/auth";

interface AdminAuthContextValue {
  user: AdminUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: AdminLoginRequest) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  mutate: () => void;
  hasModule: (module: string) => boolean;
  isAdmin: () => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const {
    data: user,
    isLoading,
    mutate,
  } = useSWR<AdminUser>("/auth/check/", swrFetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
    dedupingInterval: 10_000,
    shouldRetryOnError: false,
  });

  const login = useCallback(async (credentials: AdminLoginRequest) => {
    const result = await adminAuthApi.login(credentials);
    if (result.error) return { error: result.error };
    await mutate();
    return {};
  }, [mutate]);

  const logout = useCallback(async () => {
    await adminAuthApi.logout();
    await mutate(undefined, { revalidate: false });
    window.location.href = "/login";
  }, [mutate]);

  const hasModule = useCallback(
    (module: string) => user?.modules?.includes(module) ?? false,
    [user],
  );

  const isAdmin = useCallback(() => user?.role === "ADMIN", [user]);

  return (
    <AdminAuthContext.Provider
      value={{
        user: user ?? null,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        mutate,
        hasModule,
        isAdmin,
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
```

- [ ] **Step 2: Create `src/hooks/use-admin-auth.ts`**

```typescript
// Re-export from context for backwards compatibility and shorter import path
export { useAdminAuth } from "@/contexts/admin-auth-context";
```

- [ ] **Step 3: Commit**

```bash
git add src/contexts/admin-auth-context.tsx src/hooks/use-admin-auth.ts
git commit -m "feat: admin auth context + hook (cookie-based, SWR polling)"
```

---

### Task 7: Create `src/contexts/agent-auth-context.tsx` and `src/hooks/use-agent-auth.ts`

**Files:**
- Create: `src/contexts/agent-auth-context.tsx`
- Create: `src/hooks/use-agent-auth.ts`

- [ ] **Step 1: Create `src/contexts/agent-auth-context.tsx`**

```typescript
"use client";

import {
  createContext,
  useContext,
  useCallback,
  type ReactNode,
} from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { agentAuthApi } from "@/lib/api/agent-auth";
import type { AgentUser, AgentLoginRequest } from "@/types/auth";

interface AgentAuthContextValue {
  user: AgentUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: AgentLoginRequest) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  removeDND: () => Promise<void>;
  mutate: () => void;
}

const AgentAuthContext = createContext<AgentAuthContextValue | null>(null);

export function AgentAuthProvider({ children }: { children: ReactNode }) {
  const {
    data: user,
    isLoading,
    mutate,
  } = useSWR<AgentUser>("/painel-agentes/check/", swrFetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    dedupingInterval: 5_000,
    shouldRetryOnError: false,
  });

  const login = useCallback(async (credentials: AgentLoginRequest) => {
    const result = await agentAuthApi.login(credentials);
    if (result.error) return { error: result.error };
    await mutate();
    return {};
  }, [mutate]);

  const logout = useCallback(async () => {
    await agentAuthApi.logout();
    await mutate(undefined, { revalidate: false });
    window.location.href = "/operador/login";
  }, [mutate]);

  const removeDND = useCallback(async () => {
    await agentAuthApi.removeDND();
    await mutate();
  }, [mutate]);

  return (
    <AgentAuthContext.Provider
      value={{
        user: user ?? null,
        isLoading,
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
```

- [ ] **Step 2: Create `src/hooks/use-agent-auth.ts`**

```typescript
export { useAgentAuth } from "@/contexts/agent-auth-context";
```

- [ ] **Step 3: Commit**

```bash
git add src/contexts/agent-auth-context.tsx src/hooks/use-agent-auth.ts
git commit -m "feat: agent auth context + hook (cookie-based)"
```

---

### Task 8: Adapt RequireAuth and create route group layouts

**Files:**
- Modify: `src/components/RequireAuth.tsx`
- Create: `src/app/(auth)/layout.tsx`
- Create: `src/app/(protected)/layout.tsx`
- Create: `src/app/(agent)/layout.tsx`

- [ ] **Step 1: Read current RequireAuth**

```bash
cat src/components/RequireAuth.tsx
```

- [ ] **Step 2: Replace RequireAuth with two variants**

Overwrite `src/components/RequireAuth.tsx`:

```typescript
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "@/hooks/use-admin-auth";

export function AdminRequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) return null;
  if (!isAuthenticated) return null;
  return <>{children}</>;
}

export function AgentRequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAgentAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/operador/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) return null;
  if (!isAuthenticated) return null;
  return <>{children}</>;
}
```

Add import at top:

```typescript
import { useAgentAuth } from "@/hooks/use-agent-auth";
```

- [ ] **Step 3: Create `src/app/(auth)/layout.tsx`**

```typescript
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
```

- [ ] **Step 4: Create `src/app/(protected)/layout.tsx`**

```typescript
import { AdminAuthProvider } from "@/contexts/admin-auth-context";
import { AdminRequireAuth } from "@/components/RequireAuth";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminAuthProvider>
      <AdminRequireAuth>{children}</AdminRequireAuth>
    </AdminAuthProvider>
  );
}
```

- [ ] **Step 5: Create `src/app/(agent)/layout.tsx`**

```typescript
import { AgentAuthProvider } from "@/contexts/agent-auth-context";
import { AgentRequireAuth } from "@/components/RequireAuth";

export default function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AgentAuthProvider>
      <AgentRequireAuth>{children}</AgentRequireAuth>
    </AgentAuthProvider>
  );
}
```

- [ ] **Step 6: Commit**

```bash
git add src/components/RequireAuth.tsx \
        src/app/\(auth\)/layout.tsx \
        src/app/\(protected\)/layout.tsx \
        src/app/\(agent\)/layout.tsx
git commit -m "feat: dual RequireAuth + route group layouts (admin + agent)"
```

---

### Task 9: Migrate existing base routes to (protected) group + create login page

**Files:**
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(protected)/page.tsx` (placeholder)
- Delete or move: existing `src/app/page.tsx`, `src/app/login/` from base

- [ ] **Step 1: Check what routes the base has**

```bash
ls src/app/
find src/app -name "page.tsx" | sort
```

- [ ] **Step 2: Create admin login page**

Create `src/app/(auth)/login/page.tsx`:

```typescript
import { LoginView } from "@/views/Login";

export default function LoginPage() {
  return <LoginView />;
}
```

- [ ] **Step 3: Create placeholder protected home**

Create `src/app/(protected)/page.tsx`:

```typescript
import { DashboardView } from "@/views/Dashboard";

export default function DashboardPage() {
  return <DashboardView />;
}
```

- [ ] **Step 4: Create placeholder views**

Create `src/views/Login.tsx`:

```typescript
"use client";

import { useState } from "react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useRouter } from "next/navigation";

export function LoginView() {
  const { login } = useAdminAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setLoading(true);
    setError(null);

    const result = await login({
      username: data.get("username") as string,
      password: data.get("password") as string,
      remember: false,
    });

    setLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      router.replace("/");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-80">
        <h1 className="text-2xl font-bold">EzCall</h1>
        {error && <p className="text-red-500 text-sm">{error}</p>}
        <input name="username" placeholder="Usuário" className="border rounded p-2" required />
        <input name="password" type="password" placeholder="Senha" className="border rounded p-2" required />
        <button type="submit" disabled={loading} className="bg-blue-600 text-white rounded p-2">
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </div>
  );
}
```

Create `src/views/Dashboard.tsx`:

```typescript
"use client";

import { useAdminAuth } from "@/hooks/use-admin-auth";

export function DashboardView() {
  const { user, logout } = useAdminAuth();
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Dashboard</h1>
      <p>Bem-vindo, {user?.name}</p>
      <button onClick={logout} className="mt-4 text-red-500">Sair</button>
    </div>
  );
}
```

- [ ] **Step 5: Verify dev server starts**

```bash
npm run dev &
sleep 5
curl -s http://localhost:3000/login | head -20
# Expected: HTML response with login page content
kill %1
```

- [ ] **Step 6: Commit**

```bash
git add src/app src/views/Login.tsx src/views/Dashboard.tsx
git commit -m "feat: login page + protected dashboard stub — auth flow working"
```

---

## Phase 2 — Foundation Utilities

### Task 10: Add EzCall formatters to `src/lib/formatters.ts`

**Files:**
- Modify: `src/lib/formatters.ts`

- [ ] **Step 1: Check existing formatters**

```bash
cat src/lib/formatters.ts
```

- [ ] **Step 2: Append EzCall formatters at end of file**

```typescript
// EzCall-specific formatters

export function sec2time(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function callType(type: string): string {
  const map: Record<string, string> = {
    INCOMING: "Recebida",
    OUTGOING: "Realizada",
    ANSWEREDINQUEUE: "Atendida na Fila",
    TOTAL: "Total",
  };
  return map[type] ?? type;
}

export function disposition(value: string): string {
  const map: Record<string, string> = {
    ANSWERED: "Atendida",
    "NO ANSWER": "Não Atendida",
    BUSY: "Ocupado",
    FAILED: "Falhou",
  };
  return map[value] ?? value;
}

export function camelSentence(str: string): string {
  return str?.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) ?? "";
}

export function formatDate(isoString: string): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleDateString("pt-BR");
}

export function formatDateTime(isoString: string): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleTimeString("pt-BR");
}

export function formatDateTimeFull(isoString: string): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleString("pt-BR");
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/formatters.ts
git commit -m "feat: add EzCall formatters (sec2time, callType, disposition, etc.)"
```

---

### Task 11: Create all EzCall type files

**Files:**
- Create: `src/types/pbx.ts`
- Create: `src/types/call-center.ts`
- Create: `src/types/queues.ts`
- Create: `src/types/call-records.ts`
- Create: `src/types/monitoring.ts`
- Create: `src/types/operator.ts`
- Create: `src/types/reports.ts`
- Create: `src/types/user.ts`
- Create: `src/types/phone-list.ts`
- Create: `src/types/common.ts`

- [ ] **Step 1: Create `src/types/common.ts`**

```typescript
export interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ApiListResponse<T> {
  data: T[];
  pagination: PaginationState;
}

export type SortOrder = "ASC" | "DESC";
```

- [ ] **Step 2: Create `src/types/pbx.ts`**

```typescript
export interface Department {
  id: string;
  name: string;
  active: boolean;
  extensions_count?: number;
}

export interface Extension {
  extension: string;
  name: string;
  password?: string;
  account_code: string;
  department_id: string;
  department_name?: string;
  phone1?: string;
  phone2?: string;
  email?: string;
  skype?: string;
  active: boolean;
}

export interface PbxDashboard {
  total_extensions: number;
  active_extensions: number;
  total_departments: number;
  calls_today: number;
  calls_chart: Array<{ hour: string; total: number; incoming: number; outgoing: number }>;
  departments_overview: Array<{ name: string; extensions: number }>;
}
```

- [ ] **Step 3: Create `src/types/call-center.ts`**

```typescript
export interface Project {
  id: string;
  name: string;
  active: boolean;
  agents_count?: number;
  pauses?: string[];
}

export interface Pause {
  id: string;
  name: string;
  description: string;
  type: "PRODUTIVO" | "IMPRODUTIVO";
  limit: number;
  tolerance: number;
  active: boolean;
  projects?: string[];
}

export interface Agent {
  id: string;
  extension: string;
  name: string;
  account_code: string;
  agent_login: string;
  agent_password?: string;
  project_id: string;
  project_name?: string;
  shift: "INTEGRAL" | "MANHA" | "TARDE";
  entry_time: string;
  break1_time: string;
  lunch_time: string;
  break2_time: string;
  exit_time: string;
  login_hour_active: string;
  login_lock_active: string;
  phone1?: string;
  phone2?: string;
  email?: string;
  observation?: string;
  active: boolean;
}

export interface CallCenterDashboard {
  total_agents: number;
  active_agents: number;
  total_projects: number;
  calls_today: number;
  calls_chart: Array<{ hour: string; total: number; incoming: number; outgoing: number }>;
  projects_overview: Array<{ name: string; agents: number }>;
}
```

- [ ] **Step 4: Create `src/types/queues.ts`**

```typescript
export interface Queue {
  id: string;
  name: string;
  strategy: string;
  timeout: number;
  active: boolean;
  members_count?: number;
}

export interface QueueMember {
  extension: string;
  name: string;
  state: string;
  paused: boolean;
}

export interface SlaReport {
  queue_id: string;
  queue_name: string;
  total: number;
  answered: number;
  abandoned: number;
  sla_percent: number;
  avg_wait: number;
  max_wait: number;
  avg_talk: number;
  answered_0_10: number;
  answered_10_20: number;
  answered_20_30: number;
  answered_30_60: number;
  answered_60_120: number;
  answered_120_more: number;
  abandoned_0_10: number;
  abandoned_10_20: number;
  abandoned_20_30: number;
  abandoned_30_60: number;
  abandoned_60_120: number;
  abandoned_120_more: number;
}

export interface QueuesDashboard {
  total_queues: number;
  calls_today: number;
  calls_chart: Array<{ hour: string; total: number; answered: number; abandoned: number }>;
  stacked_data: Array<{ queue: string; answered: number; abandoned: number }>;
}
```

- [ ] **Step 5: Create `src/types/call-records.ts`**

```typescript
export interface CallRecord {
  linkedid: string;
  uniqueid: string;
  calldate: string;
  extension: string;
  name: string;
  dst: string;
  duration: number;
  billsec: number;
  disposition: "ANSWERED" | "NO ANSWER" | "BUSY" | "FAILED";
  queue_id?: string;
  queue_name?: string;
  type?: "INCOMING" | "OUTGOING";
  recordingfile?: string;
}

export interface CallRecordsDashboard {
  total_incoming: number;
  total_outgoing: number;
  total_internal: number;
  answered_rate: number;
  calls_chart: Array<{ hour: string; incoming: number; outgoing: number }>;
  overview: Array<{ type: string; count: number }>;
}
```

- [ ] **Step 6: Create `src/types/monitoring.ts`**

```typescript
export type ExtensionStatusCode = "0" | "1" | "2" | "3" | "4" | "5" | "6";

export type AgentStatusAlias =
  | "offline"
  | "disponivel"
  | "indisponivel"
  | "ocupado"
  | "originando"
  | "recebendo"
  | "emuso"
  | "ocioso"
  | "pausa_produtiva"
  | "pausa_improdutiva";

export type WsSubject =
  | "initialize"
  | "extensions-dnd"
  | "extensions-status"
  | "extensions-calls"
  | "agents-idle"
  | "agent-login"
  | "agent-logout"
  | "agent-event-added"
  | "agent-event-update"
  | "agent-event-removed"
  | "unlock-request"
  | "device-state-change"
  | "error";

export interface MonitoringWsMessage {
  subject: WsSubject;
  content: unknown;
}

export interface AgentEventStatus {
  extension: string;
  name: string;
  status: "ABERTO" | "LATE" | "LOCKED";
  eventTime: number;
  eventLate: number;
  eventLimit: number;
  delay: number;
  start: string;
  isLogin: boolean;
}

export interface AgentMonitoringState {
  extension: string;
  name: string;
  project_id?: string;
  project_name?: string;
  shift?: string;
  status: AgentStatusAlias;
  statusAlias: AgentStatusAlias;
  event?: AgentEventStatus;
  channel?: string;
  isIdle: boolean;
  isOffline: boolean;
}

export interface ExtensionMonitoringState {
  extension: string;
  name: string;
  status: ExtensionStatusCode;
  channel?: string;
  calldate?: string;
  src?: string;
  dst?: string;
  dnd?: boolean;
}

export interface QueueMonitoringState {
  id: string;
  name: string;
  members: QueueMemberMonitoring[];
  waiting_calls: WaitingCall[];
}

export interface QueueMemberMonitoring {
  extension: string;
  name: string;
  state: string;
  paused: boolean;
  calls_taken: number;
}

export interface WaitingCall {
  channel: string;
  wait: number;
  position: number;
  caller_id: string;
}
```

- [ ] **Step 7: Create `src/types/operator.ts`**

```typescript
export interface OperatorLastCall {
  id: string;
  type: "INCOMING" | "OUTGOING";
  disposition: string;
  duration: number;
  billsec: number;
  calldate: string;
  src?: string;
  dst?: string;
}

export interface OperatorLastEvent {
  id: string;
  name: string;
  type: "PRODUTIVO" | "IMPRODUTIVO";
  start: string;
  end?: string;
  duration?: number;
  isLate: boolean;
}

export interface OperatorDashboardData {
  agent: {
    name: string;
    extension: string;
    project_name: string;
    status: string;
    statusAlias: string;
  };
  today: {
    calls: number;
    talk_time: number;
    avg_talk: number;
    productive_pause: number;
    improductive_pause: number;
    idle_time: number;
  };
  last_calls: OperatorLastCall[];
  last_events: OperatorLastEvent[];
  calls_chart: Array<{ slot: string; incoming: number; outgoing: number }>;
  journey_chart: Array<{ slot: string; status: string }>;
}
```

- [ ] **Step 8: Create remaining type files**

`src/types/reports.ts`:
```typescript
export interface PbxAnalyticRow {
  extension: string;
  name: string;
  total: number;
  incoming: number;
  outgoing: number;
  answered: number;
  unanswered: number;
  duration: number;
  billsec: number;
}

export interface PbxSyntheticRow {
  date: string;
  total: number;
  incoming: number;
  outgoing: number;
  answered: number;
  unanswered: number;
}

export interface CcAnalyticRow {
  extension: string;
  name: string;
  project_name: string;
  total: number;
  incoming: number;
  answered: number;
  unanswered: number;
  tme: number;
  tma: number;
  tmr: number;
  productive_pause: number;
  improductive_pause: number;
  login_time: number;
}

export interface PauseReportRow {
  extension: string;
  name: string;
  pause_name: string;
  pause_type: string;
  start: string;
  end?: string;
  duration: number;
  limit: number;
  tolerance: number;
  isLate: boolean;
}

export interface UnlockReportRow {
  id: string;
  extension: string;
  agent_name: string;
  pause_name: string;
  unlock_time: string;
  reason: string;
  unlocked_by: string;
  event_start: string;
  event_limit: number;
  event_late: number;
}
```

`src/types/user.ts`:
```typescript
export interface SystemUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: "ADMIN" | "USER";
  modules: string[];
  active: boolean;
}
```

`src/types/phone-list.ts`:
```typescript
export interface PhoneContact {
  id: string;
  name: string;
  extension?: string;
  phone1?: string;
  phone2?: string;
  email?: string;
  department?: string;
  active: boolean;
}
```

- [ ] **Step 9: Commit**

```bash
git add src/types/
git commit -m "feat: all EzCall TypeScript type definitions"
```

---

## Phase 3 — Sidebar and Navigation

### Task 12: Adapt Sidebar/Layout for EzCall modules

**Files:**
- Modify: `src/components/Layout.tsx` (or wherever sidebar nav config lives in base)
- Create: `src/components/SubNav.tsx`
- Create: `src/config/nav.ts`

- [ ] **Step 1: Inspect the base layout and sidebar**

```bash
cat src/components/Layout.tsx
cat src/components/Sidebar.tsx 2>/dev/null || echo "no Sidebar.tsx"
find src -name "*.tsx" | xargs grep -l "navItems\|sidebar\|navigation" | head -5
```

- [ ] **Step 2: Create `src/config/nav.ts`**

```typescript
import type { AdminUser } from "@/types/auth";

export interface NavItem {
  label: string;
  href: string;
  icon?: string;
  subtitle?: string;
  module?: string;
  always?: boolean;
  adminOnly?: boolean;
}

export const adminNavItems: NavItem[] = [
  { label: "Home", href: "/", always: true },
  { label: "PABX", href: "/pbx", subtitle: "Gerenciamento", module: "pbx" },
  { label: "Call Center", href: "/call-center", subtitle: "Gerenciamento", module: "callcenter" },
  { label: "Filas", href: "/queues", subtitle: "Gerenciamento", always: true },
  { label: "Registros", href: "/call-records", subtitle: "de Chamadas", always: true },
  { label: "Monitoramento", href: "/monitoring", subtitle: "Tempo real", always: true },
  { label: "Usuários", href: "/users", adminOnly: true },
  { label: "Lista Telefônica", href: "/phone-list", always: true },
];

export function getVisibleNavItems(user: AdminUser): NavItem[] {
  return adminNavItems.filter((item) => {
    if (item.adminOnly && user.role !== "ADMIN") return false;
    if (item.always) return true;
    if (item.module) return user.modules.includes(item.module);
    return true;
  });
}
```

- [ ] **Step 3: Adapt the base Layout/Sidebar**

Read the base layout to understand how nav items are passed, then update it to use `getVisibleNavItems(user)` from `src/config/nav.ts`. The exact edit depends on the base's implementation. The goal: sidebar renders EzCall modules filtered by `user.modules`.

- [ ] **Step 4: Create `src/components/SubNav.tsx`**

```typescript
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface SubNavItem {
  label: string;
  href: string;
}

interface SubNavProps {
  items: SubNavItem[];
}

export function SubNav({ items }: SubNavProps) {
  const pathname = usePathname();

  return (
    <nav className="border-b mb-6">
      <div className="flex gap-1">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 transition-colors",
              pathname === item.href || pathname.startsWith(item.href + "/")
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export const PbxSubNav = () => (
  <SubNav items={[
    { label: "Dashboard", href: "/pbx" },
    { label: "Departamentos", href: "/pbx/departamentos" },
    { label: "Ramais", href: "/pbx/ramais" },
    { label: "Rel. Analítico", href: "/pbx/relatorios/analitico" },
    { label: "Rel. Sintético", href: "/pbx/relatorios/sintetico" },
  ]} />
);

export const CallCenterSubNav = () => (
  <SubNav items={[
    { label: "Dashboard", href: "/call-center" },
    { label: "Projetos", href: "/call-center/projetos" },
    { label: "Pausas", href: "/call-center/pausas" },
    { label: "Operadores", href: "/call-center/operadores" },
    { label: "Rel. Analítico", href: "/call-center/relatorios/analitico" },
    { label: "Rel. Sintético", href: "/call-center/relatorios/sintetico" },
    { label: "Rel. Pausas", href: "/call-center/relatorios/pausas" },
    { label: "Desbloqueios", href: "/call-center/relatorios/desbloqueios" },
  ]} />
);

export const QueuesSubNav = () => (
  <SubNav items={[
    { label: "Dashboard", href: "/queues" },
    { label: "Filas", href: "/queues/filas" },
    { label: "SLA", href: "/queues/sla" },
  ]} />
);

export const CallRecordsSubNav = () => (
  <SubNav items={[
    { label: "Dashboard", href: "/call-records" },
    { label: "Recebidas", href: "/call-records/incoming" },
    { label: "Realizadas", href: "/call-records/outgoing" },
    { label: "Internas", href: "/call-records/internal" },
  ]} />
);

export const MonitoringSubNav = ({ isAdmin }: { isAdmin: boolean }) => (
  <SubNav items={[
    { label: "Dashboard", href: "/monitoring" },
    { label: "Agentes", href: "/monitoring/agents" },
    { label: "Filas", href: "/monitoring/queues" },
    { label: "Ramais", href: "/monitoring/extensions" },
    ...(isAdmin ? [{ label: "Overview", href: "/monitoring/overview" }] : []),
  ]} />
);
```

- [ ] **Step 5: Commit**

```bash
git add src/config/nav.ts src/components/SubNav.tsx src/components/Layout.tsx
git commit -m "feat: EzCall nav config + SubNav component for module tabs"
```

---

## Phase 4 — Module PABX (validates full pattern)

### Task 13: Create PABX API service and hook

**Files:**
- Create: `src/lib/api/pbx.ts`
- Create: `src/hooks/use-pbx.ts`

- [ ] **Step 1: Create `src/lib/api/pbx.ts`**

```typescript
import { ApiService } from "./base";
import type { Department, Extension, PbxDashboard } from "@/types/pbx";
import type { ApiListResponse } from "@/types/common";

class PbxApiService extends ApiService {
  // Departments
  async listDepartments(params: string) {
    return this.get<ApiListResponse<Department>>(`/pbx/departments/?${params}`);
  }
  async getDepartment(id: string) {
    return this.get<Department>(`/pbx/departments/${id}`);
  }
  async createDepartment(data: object) {
    return this.post<Department>("/pbx/departments/", data);
  }
  async updateDepartment(id: string, data: object) {
    return this.put<Department>(`/pbx/departments/${id}`, data);
  }
  async deleteDepartment(id: string) {
    return this.delete<void>(`/pbx/departments/${id}`);
  }
  async listDepartmentsFlat() {
    return this.get<Department[]>("/pbx/departments/list");
  }

  // Extensions
  async listExtensions(params: string) {
    return this.get<ApiListResponse<Extension>>(`/pbx/extensions/?${params}`);
  }
  async getExtension(ext: string) {
    return this.get<Extension>(`/pbx/extensions/${ext}`);
  }
  async createExtension(data: object) {
    return this.post<Extension>("/pbx/extensions/", data);
  }
  async updateExtension(ext: string, data: object) {
    return this.put<Extension>(`/pbx/extensions/${ext}`, data);
  }
  async deleteExtension(ext: string) {
    return this.delete<void>(`/pbx/extensions/${ext}`);
  }

  // Reports
  async getAnalytic(params: string) {
    return this.get<unknown>(`/pbx/reports/historic/analytic/?${params}`);
  }
  async getSynthetic(params: string) {
    return this.get<unknown>(`/pbx/reports/historic/synthetic/?${params}`);
  }

  // Dashboard
  async getDashboard() {
    return this.get<PbxDashboard>("/dashboards/pbx/");
  }
}

export const pbxApi = new PbxApiService();
```

- [ ] **Step 2: Create `src/hooks/use-pbx.ts`**

```typescript
"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import { pbxApi } from "@/lib/api/pbx";
import { useGenericData } from "./use-generic";
import {
  invalidateAllForPrefix,
  invalidateItemForPrefix,
} from "./use-generic-cache";
import type { Department, Extension } from "@/types/pbx";

// ─── Departments ────────────────────────────────────────────

function usePbxDepartmentsList() {
  return useGenericData<Department>({
    fetcher: (params) => pbxApi.listDepartments(params),
    cacheKeyPrefix: "pbx-departments",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

function usePbxDepartmentActions() {
  const useDepartment = (id: string | null) =>
    useSWR(id ? `/pbx/departments/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Department>) => {
    const result = await pbxApi.createDepartment(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-departments");
    return result.data;
  };

  const updateAction = async (id: string, data: Partial<Department>) => {
    const result = await pbxApi.updateDepartment(id, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-departments");
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await pbxApi.deleteDepartment(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("pbx-departments", id);
  };

  return { useDepartment, createAction, updateAction, deleteAction };
}

export function usePbxDepartments() {
  return { ...usePbxDepartmentsList(), ...usePbxDepartmentActions() };
}

// ─── Extensions ─────────────────────────────────────────────

function usePbxExtensionsList() {
  return useGenericData<Extension>({
    fetcher: (params) => pbxApi.listExtensions(params),
    cacheKeyPrefix: "pbx-extensions",
    defaultSortBy: "extension",
    defaultSortOrder: "ASC",
  });
}

function usePbxExtensionActions() {
  // Note: extension field is the ID (string number), not a UUID
  const useExtension = (ext: string | null) =>
    useSWR(ext ? `/pbx/extensions/${ext}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: Partial<Extension>) => {
    const result = await pbxApi.createExtension(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-extensions");
    return result.data;
  };

  const updateAction = async (ext: string, data: Partial<Extension>) => {
    const result = await pbxApi.updateExtension(ext, data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("pbx-extensions");
    return result.data;
  };

  const deleteAction = async (ext: string) => {
    const result = await pbxApi.deleteExtension(ext);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("pbx-extensions", ext);
  };

  return { useExtension, createAction, updateAction, deleteAction };
}

export function usePbxExtensions() {
  return { ...usePbxExtensionsList(), ...usePbxExtensionActions() };
}

// ─── Dashboard ──────────────────────────────────────────────

export function usePbxDashboard() {
  return useSWR("/dashboards/pbx/", swrFetcher, {
    refreshInterval: 60_000,
  });
}

// ─── Flat lists for selects ─────────────────────────────────

export function useDepartmentOptions() {
  return useSWR("/pbx/departments/list", swrFetcher);
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/pbx.ts src/hooks/use-pbx.ts
git commit -m "feat: PBX API service + hooks (departments, extensions, dashboard)"
```

---

### Task 14: PABX module components — Departments CRUD

**Files:**
- Create: `src/modules/pbx/departments/department-validation.ts`
- Create: `src/modules/pbx/departments/department-form.tsx`
- Create: `src/modules/pbx/departments/department-table.tsx`
- Create: `src/modules/pbx/departments/department-dialog.tsx`
- Create: `src/modules/pbx/departments/department-filters.tsx`
- Create: `src/modules/pbx/departments/index.ts`

- [ ] **Step 1: Check existing base Form and DataTable imports**

```bash
grep -r "from.*components/Form" src/modules/ 2>/dev/null | head -3
grep -r "from.*DataTable" src/modules/ 2>/dev/null | head -3
# Use these import paths exactly
```

- [ ] **Step 2: Create `department-validation.ts`**

```typescript
import { z } from "zod";

export const departmentSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório").max(100),
  active: z.boolean().default(false),
});

export type DepartmentFormValues = z.infer<typeof departmentSchema>;
```

- [ ] **Step 3: Create `department-form.tsx`**

Look at an existing form in `src/modules/` of the base to get the exact import paths for `Form`, `Input`, `Switch`, etc., then write:

```typescript
"use client";

import { memo } from "react";
import { Form } from "@/components/Form";
import { Input } from "@/components/Form/Fields/Input";
import { Switch } from "@/components/Form/Fields/Switch";
import { departmentSchema, type DepartmentFormValues } from "./department-validation";

interface DepartmentFormProps {
  mode?: "create" | "update";
  defaultValues?: Partial<DepartmentFormValues>;
  onSubmit: (data: DepartmentFormValues) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export const DepartmentForm = memo(function DepartmentForm({
  mode = "create",
  defaultValues,
  onSubmit,
  onCancel,
  isLoading,
}: DepartmentFormProps) {
  return (
    <Form
      schema={departmentSchema}
      defaultValues={defaultValues}
      onSubmit={onSubmit}
      onCancel={onCancel}
      isLoading={isLoading}
    >
      <Input
        name="name"
        label="Nome do departamento"
        placeholder="Ex: Financeiro"
        required
      />
      <Switch name="active" label="Ativo" />
    </Form>
  );
});
```

- [ ] **Step 4: Create `department-table.tsx`**

Inspect `src/components/DataTable.tsx` in the base to confirm compound component names, then:

```typescript
"use client";

import { DataTable } from "@/components/DataTable";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { MoreHorizontal } from "lucide-react";
import type { Department } from "@/types/pbx";
import type { GenericSortState } from "@/hooks/use-generic";

interface DepartmentTableProps {
  departments: Department[];
  isLoading: boolean;
  currentSort: GenericSortState;
  onSort: (sortBy: string, order?: "ASC" | "DESC") => void;
  onEdit: (dept: Department) => void;
  onDelete: (dept: Department) => void;
}

export function DepartmentTable({
  departments,
  isLoading,
  currentSort,
  onSort,
  onEdit,
  onDelete,
}: DepartmentTableProps) {
  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Carregando...</div>;

  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell
            sortable
            sortKey="name"
            currentSort={currentSort}
            onSort={onSort}
          >
            Nome
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {departments.length === 0 ? (
          <DataTable.Row>
            <DataTable.Cell colSpan={3}>
              <div className="text-center text-muted-foreground py-8">
                Nenhum departamento encontrado.
              </div>
            </DataTable.Cell>
          </DataTable.Row>
        ) : (
          departments.map((dept) => (
            <DataTable.Row key={dept.id}>
              <DataTable.Cell>{dept.name}</DataTable.Cell>
              <DataTable.Cell>
                <Badge variant={dept.active ? "success" : "secondary"}>
                  {dept.active ? "Ativo" : "Inativo"}
                </Badge>
              </DataTable.Cell>
              <DataTable.Cell align="right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onEdit(dept)}>
                      Editar
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => onDelete(dept)}
                    >
                      Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </DataTable.Cell>
            </DataTable.Row>
          ))
        )}
      </DataTable.Body>
    </DataTable.Root>
  );
}
```

- [ ] **Step 5: Create `department-dialog.tsx`**

```typescript
"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePbxDepartments } from "@/hooks/use-pbx";
import { DepartmentForm } from "./department-form";
import type { DepartmentFormValues } from "./department-validation";

interface DepartmentDialogProps {
  open: boolean;
  departmentId: string | null;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function DepartmentDialog({
  open,
  departmentId,
  onOpenChange,
  onSuccess,
}: DepartmentDialogProps) {
  const { useDepartment, createAction, updateAction } = usePbxDepartments();
  const { data: department, isLoading } = useDepartment(
    departmentId ?? null,
  );
  const isEditing = !!departmentId;

  const handleSubmit = async (data: DepartmentFormValues) => {
    if (isEditing) {
      await updateAction(departmentId, data);
    } else {
      await createAction(data);
    }
    onOpenChange(false);
    onSuccess?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar Departamento" : "Novo Departamento"}
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="p-4 text-center text-muted-foreground">Carregando...</div>
        ) : (
          <DepartmentForm
            mode={isEditing ? "update" : "create"}
            defaultValues={department ?? undefined}
            onSubmit={handleSubmit}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 6: Create `department-filters.tsx`**

```typescript
"use client";

import { FilterDrawer } from "@/components/FilterDrawer";
import { Input } from "@/components/ui/input";
import type { GenericFilterState } from "@/hooks/use-generic";

interface DepartmentFiltersProps {
  filters: GenericFilterState;
  activeCount: number;
  onApply: (filters: Partial<GenericFilterState>) => void;
  onClear: () => void;
}

export function DepartmentFilters({
  filters,
  activeCount,
  onApply,
  onClear,
}: DepartmentFiltersProps) {
  return (
    <FilterDrawer
      activeCount={activeCount}
      onClear={onClear}
      onApply={(values) => onApply(values)}
      defaultValues={filters}
    >
      <div className="flex flex-col gap-4">
        <div>
          <label className="text-sm font-medium mb-1 block">Busca</label>
          <Input
            name="search"
            defaultValue={filters.search as string ?? ""}
            placeholder="Buscar departamento..."
          />
        </div>
      </div>
    </FilterDrawer>
  );
}
```

- [ ] **Step 7: Create `index.ts`**

```typescript
export { DepartmentDialog } from "./department-dialog";
export { DepartmentForm } from "./department-form";
export { DepartmentTable } from "./department-table";
export { DepartmentFilters } from "./department-filters";
export * from "./department-validation";
```

- [ ] **Step 8: Commit**

```bash
git add src/modules/pbx/departments/
git commit -m "feat: PABX departments module — CRUD components"
```

---

### Task 15: PABX Departments view and route

**Files:**
- Create: `src/views/PbxDepartamentos.tsx`
- Create: `src/app/(protected)/pbx/departamentos/page.tsx`

- [ ] **Step 1: Create `src/views/PbxDepartamentos.tsx`**

```typescript
"use client";

import { useState, useMemo } from "react";
import { usePbxDepartments } from "@/hooks/use-pbx";
import { DepartmentTable } from "@/modules/pbx/departments/department-table";
import { DepartmentDialog } from "@/modules/pbx/departments/department-dialog";
import { DepartmentFilters } from "@/modules/pbx/departments/department-filters";
import { PbxSubNav } from "@/components/SubNav";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/Pagination";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import type { Department } from "@/types/pbx";

export default function PbxDepartamentos() {
  const {
    data,
    isLoading,
    pagination,
    goToPage,
    filters,
    activeFiltersCount,
    applyFilters,
    clearFilters,
    sorts,
    applySort,
    deleteAction,
  } = usePbxDepartments();

  const items = useMemo(() => data || [], [data]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Department | null>(null);
  const [deleteChecked, setDeleteChecked] = useState(false);

  const handleEdit = (dept: Department) => {
    setEditingId(dept.id);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await deleteAction(deletingItem.id);
      toast.success("Departamento excluído!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao excluir");
    } finally {
      setDeletingItem(null);
      setDeleteChecked(false);
    }
  };

  return (
    <div>
      <PbxSubNav />

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Departamentos</h1>
        <div className="flex gap-2">
          <DepartmentFilters
            filters={filters}
            activeCount={activeFiltersCount}
            onApply={applyFilters}
            onClear={clearFilters}
          />
          <Button
            onClick={() => {
              setEditingId(null);
              setDialogOpen(true);
            }}
          >
            Adicionar Novo
          </Button>
        </div>
      </div>

      <DepartmentTable
        departments={items}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
        onEdit={handleEdit}
        onDelete={setDeletingItem}
      />

      <Pagination pagination={pagination} onPageChange={goToPage} />

      <DepartmentDialog
        open={dialogOpen}
        departmentId={editingId}
        onOpenChange={setDialogOpen}
      />

      <AlertDialog
        open={!!deletingItem}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingItem(null);
            setDeleteChecked(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Quer mesmo excluir <strong>{deletingItem?.name}</strong>? Essa
              ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-start gap-3 p-4 bg-muted rounded-md text-sm">
            <Checkbox
              id="delete-confirm"
              checked={deleteChecked}
              onCheckedChange={(v) => setDeleteChecked(!!v)}
            />
            <label htmlFor="delete-confirm" className="cursor-pointer leading-snug">
              Estou ciente de que sou responsável pela exclusão do registro e
              posso responder em casos de auditoria.
            </label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={!deleteChecked}
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
```

- [ ] **Step 2: Create `src/app/(protected)/pbx/departamentos/page.tsx`**

```typescript
import PbxDepartamentos from "@/views/PbxDepartamentos";

export default function Page() {
  return <PbxDepartamentos />;
}
```

- [ ] **Step 3: Verify no TypeScript errors**

```bash
npx tsc --noEmit 2>&1 | head -30
```

Fix any errors shown before continuing.

- [ ] **Step 4: Commit**

```bash
git add src/views/PbxDepartamentos.tsx src/app/\(protected\)/pbx/departamentos/
git commit -m "feat: PABX Departamentos page — full CRUD with compliance delete"
```

---

## Phase 5 — Remaining Modules (follow same pattern)

> Each remaining module follows the exact same pattern established in Phase 4. The files to create per module are listed below. Implement each following the Task 13–15 pattern: API service → hook → module components → view → route.

### Task 16: PABX Extensions (Ramais)

**Key difference:** `extension` string is the resource ID (not UUID). All CRUD operations use `extension` as the identifier.

**Files to create:**
- `src/modules/pbx/extensions/extension-validation.ts`
- `src/modules/pbx/extensions/extension-form.tsx`
- `src/modules/pbx/extensions/extension-table.tsx`
- `src/modules/pbx/extensions/extension-dialog.tsx`
- `src/modules/pbx/extensions/extension-filters.tsx`
- `src/modules/pbx/extensions/index.ts`
- `src/views/PbxRamais.tsx`
- `src/app/(protected)/pbx/ramais/page.tsx`

**Zod schema:**
```typescript
export const extensionSchema = z.object({
  extension: z.string().min(4).max(20).regex(/^[_A-Za-z0-9]+$/, "Apenas letras, números e underline"),
  name: z.string().min(4).max(50),
  password: z.string().min(4).max(255).regex(/^[_A-Za-z0-9]+$/).optional(),
  account_code: z.string().min(2).max(255).regex(/^[_A-Za-z0-9]+$/),
  department_id: z.string().min(1, "Departamento é obrigatório"),
  phone1: z.string().optional().or(z.literal("")),
  phone2: z.string().optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  skype: z.string().min(4).max(150).optional().or(z.literal("")),
  active: z.boolean().default(true),
});

export const createExtensionSchema = extensionSchema.extend({
  password: z.string().min(4).max(255).regex(/^[_A-Za-z0-9]+$/),
});
export const updateExtensionSchema = extensionSchema;
```

**In `extension-form.tsx`:** `extension` field is `readOnly` when `mode === 'update'`. `department_id` uses a Select populated via `useDepartmentOptions()` SWR hook. Phone fields use `@maskito/react` mask.

**Hook note:** Use `useExtension(ext)` — `ext` is the extension string, passed to `/pbx/extensions/${ext}`.

- [ ] Follow pattern from Task 13–15 to implement all files, commit at end:

```bash
git add src/modules/pbx/extensions/ src/views/PbxRamais.tsx src/app/\(protected\)/pbx/ramais/
git commit -m "feat: PABX Ramais (extensions) — CRUD, extension-as-ID, department select"
```

---

### Task 17: PABX Reports (Analítico + Sintético)

**Files to create:**
- `src/modules/pbx/reports/pbx-report-filters.tsx`
- `src/modules/pbx/reports/pbx-analytic-table.tsx`
- `src/modules/pbx/reports/pbx-synthetic-table.tsx`
- `src/modules/pbx/reports/index.ts`
- `src/views/PbxRelatorioAnalitico.tsx`
- `src/views/PbxRelatorioSintetico.tsx`
- `src/app/(protected)/pbx/relatorios/analitico/page.tsx`
- `src/app/(protected)/pbx/relatorios/sintetico/page.tsx`

**Notes:**
- Filters: DatesBetween (max 30 days) + SearchFilter inside FilterDrawer
- Table includes: extension, name, total, incoming, outgoing, answered, unanswered, duration (via `sec2time()`), recordingfile (AudioPlayer button)
- Download button calls `GET /pbx/reports/historic/analytic/?${params}&download=true` (triggers browser file download)
- Audio player: on clicking play, fetch `/files/load-record/{uniqueid}` and render `AudioPlayer` component

- [ ] Implement all files, commit:

```bash
git add src/modules/pbx/reports/ src/views/PbxRelatorio*.tsx src/app/\(protected\)/pbx/relatorios/
git commit -m "feat: PABX reports (analítico + sintético) with date filters and audio player"
```

---

### Task 18: PABX Dashboard

**Files:**
- `src/modules/pbx/dashboard/pbx-dashboard.tsx`
- `src/modules/pbx/dashboard/pbx-call-chart.tsx` — AreaChart (recharts) with series: total, incoming, outgoing per hour
- `src/modules/pbx/dashboard/pbx-department-overview.tsx` — PieChart (recharts) with department → extensions
- `src/views/Pbx.tsx`
- `src/app/(protected)/pbx/page.tsx`

- [ ] Implement with recharts. Use `usePbxDashboard()` hook. Commit:

```bash
git add src/modules/pbx/dashboard/ src/views/Pbx.tsx src/app/\(protected\)/pbx/page.tsx
git commit -m "feat: PABX dashboard — recharts area + pie charts"
```

---

### Task 19: Call Center API + hook

Create `src/lib/api/call-center.ts` and `src/hooks/use-call-center.ts` following the same pattern as `pbx.ts` / `use-pbx.ts`.

**Endpoints in `call-center.ts`:**
```typescript
// Projects
listProjects(params), getProject(id), createProject(data), updateProject(id, data), deleteProject(id), listProjectsFlat()
// Pauses
listPauses(params), getPause(id), createPause(data), updatePause(id, data), deletePause(id), listPausesFlat()
// Agents
listAgents(params), getAgent(id), createAgent(data), updateAgent(id, data), deleteAgent(id)
// Reports
getAnalytic(params), getSynthetic(params), getPauses(params), getUnlocks(params)
// Dashboard
getDashboard()
// Operator summary
getOperatorSummary(agentId)
```

- [ ] Implement and commit:

```bash
git add src/lib/api/call-center.ts src/hooks/use-call-center.ts
git commit -m "feat: Call Center API service + hook"
```

---

### Task 20: Call Center modules — Projects, Pauses, Agents

**Key behaviors:**
- Pauses: `name === 'LOGIN'` → all fields `disabled`, delete button `disabled`
- Agents: 4 form sections (basic, auth, schedule, contact). `agent_login` uses CPF mask. `extension` readOnly on update. `shift` select with INTEGRAL/MANHA/TARDE.
- Projects: multi-select of pauses via `listPausesFlat()`

**Files:**
- `src/modules/call-center/projects/` (full pattern)
- `src/modules/call-center/pauses/` (full pattern + LOGIN special logic)
- `src/modules/call-center/agents/` (full pattern + 4 sections + CPF mask)
- `src/views/CallCenterProjetos.tsx`, `CallCenterPausas.tsx`, `CallCenterOperadores.tsx`
- `src/app/(protected)/call-center/projetos/page.tsx`
- `src/app/(protected)/call-center/pausas/page.tsx`
- `src/app/(protected)/call-center/operadores/page.tsx`

- [ ] Implement all, commit:

```bash
git add src/modules/call-center/ src/views/CallCenter*.tsx src/app/\(protected\)/call-center/
git commit -m "feat: Call Center modules — projects, pauses (LOGIN lock), agents (4-section form)"
```

---

### Task 21: Call Center Reports + Dashboard

Same pattern as PABX reports but with 4 report types: analítico, sintético, pausas, desbloqueios. The desbloqueios report has a ViewModal with cards showing unlock details.

- [ ] Implement and commit:

```bash
git add src/modules/call-center/reports/ src/modules/call-center/dashboard/ src/views/CallCenterRelatorio*.tsx src/views/CallCenter.tsx
git commit -m "feat: Call Center reports (4 types) + dashboard"
```

---

### Task 22: Call Records module

**Files:**
- `src/lib/api/call-records.ts`
- `src/lib/api/files.ts`
- `src/hooks/use-call-records.ts`
- `src/modules/call-records/call-record-table.tsx`
- `src/modules/call-records/audio-player.tsx` — custom draggable player
- `src/modules/call-records/audio-play-button.tsx`
- `src/modules/call-records/audio-download-button.tsx`
- `src/views/CallRecordsIncoming.tsx`, `CallRecordsOutgoing.tsx`, `CallRecordsInternal.tsx`, `CallRecords.tsx`
- Routes under `src/app/(protected)/call-records/`

**`src/lib/api/files.ts`:**
```typescript
class FilesApiService extends ApiService {
  async loadRecord(fileId: string) {
    return this.get<{ url: string }>(`/files/load-record/${fileId}`);
  }
  getRecordUrl(fileId: string): string {
    return `${BASE_URL}/files/load-record/${fileId}`;
  }
  getDownloadUrl(fileId: string): string {
    return `${BASE_URL}/files/download-record/${fileId}`;
  }
}
export const filesApi = new FilesApiService();
```

**`audio-player.tsx`** — uses `react-draggable`, renders a floating bar:
```typescript
import Draggable from "react-draggable";
// States: isPlaying, currentTime, duration, volume (0.75), muted, playbackRate (1 | 1.5 | 2)
// Audio loaded via: new Audio(filesApi.getRecordUrl(fileId))
// Controls: play/pause, progress bar (seek), time display, volume slider, mute, playback rate, close
```

- [ ] Implement all, commit:

```bash
git add src/modules/call-records/ src/lib/api/call-records.ts src/lib/api/files.ts src/hooks/use-call-records.ts src/views/CallRecords*.tsx
git commit -m "feat: Call Records module + draggable audio player"
```

---

### Task 23: Queues module

**Files:**
- `src/lib/api/queues.ts`
- `src/hooks/use-queues.ts`
- `src/modules/queues/queue-table.tsx`
- `src/modules/queues/queue-members-dialog.tsx`
- `src/modules/queues/sla/sla-table.tsx` — 18 columns, 2-level header
- `src/modules/queues/sla/sla-filters.tsx` — DatesBetween + multi-select queues (max 5)
- `src/views/Queues.tsx`, `QueuesFilas.tsx`, `QueuesSla.tsx`
- Routes under `src/app/(protected)/queues/`

**SLA table:** Has 2-level header using `colSpan`. Verify `DataTable.HeaderCell` in base supports `colSpan` prop; if not, implement with a custom thead using standard HTML.

**QueuesFilter — max 5 selections:**
```typescript
// When 5 queues already selected, disable unchecked options
const isDisabled = (queueId: string) =>
  selected.length >= 5 && !selected.includes(queueId);
```

- [ ] Implement all, commit:

```bash
git add src/modules/queues/ src/lib/api/queues.ts src/hooks/use-queues.ts src/views/Queues*.tsx
git commit -m "feat: Queues module — management, SLA (18-col 2-level header), QueuesFilter max-5"
```

---

### Task 24: Monitoring module (WebSocket)

**Files:**
- `src/lib/api/monitoring.ts`
- `src/hooks/use-monitoring.ts`
- `src/modules/monitoring/constants.ts` — `AGENT_STATUS_CONFIG`
- `src/modules/monitoring/agents/agents-panel.tsx`
- `src/modules/monitoring/agents/agent-row.tsx`
- `src/modules/monitoring/agents/supervisor-actions.tsx`
- `src/modules/monitoring/agents/unlock-modal.tsx`
- `src/modules/monitoring/queues/queues-panel.tsx`
- `src/modules/monitoring/extensions/extensions-panel.tsx`
- `src/modules/monitoring/dashboard/monitoring-dashboard.tsx`
- `src/views/Monitoring*.tsx` (5 views)
- Routes under `src/app/(protected)/monitoring/`

**`use-monitoring.ts`** — key pattern:

```typescript
export function useMonitoring(channel: "monitoring-panel" | "monitoring-dashboard" | "queues") {
  const [state, setState] = useState<MonitoringState>(initialState);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const ws = new WebSocket(`${WS_SERVER_URL}/${channel}`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const { subject, content } = JSON.parse(event.data) as MonitoringWsMessage;
      handleWsMessage(subject, content, setState);
    };

    ws.onopen = () => setConnectionStatus("connected");
    ws.onclose = () => setConnectionStatus("disconnected");

    return () => ws.close();
  }, [channel]);

  return { ...state, connectionStatus };
}
```

**Supervisor actions:**
```typescript
// src/lib/api/monitoring.ts
unpause(data: { agent_id: string }): POST /monitoring/unpause/
logout(data: { agent_id: string }): POST /monitoring/logout/
hangup(data: { channel: string }): POST /monitoring/hangup/
unlock(data: { agent_id: string; reason: string }): POST /monitoring/unlock/
```

**Unlock modal:** Has `TextArea` with `minLength: 20` (Zod: `z.string().min(20, "Motivo deve ter ao menos 20 caracteres")`).

**Fullscreen:**
```typescript
const toggleFullscreen = () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen();
  } else {
    document.exitFullscreen();
  }
};
```

- [ ] Implement all, commit:

```bash
git add src/modules/monitoring/ src/lib/api/monitoring.ts src/hooks/use-monitoring.ts src/views/Monitoring*.tsx
git commit -m "feat: Monitoring module — WebSocket state, agents panel, queues, extensions, supervisor actions"
```

---

### Task 25: Agent Panel (Operator)

**Files:**
- `src/lib/api/operator.ts`
- `src/hooks/use-operator.ts`
- `src/modules/operator/operator-dashboard.tsx`
- `src/modules/operator/pause-selector.tsx`
- `src/modules/operator/page-lock-modal.tsx`
- `src/modules/operator/event-lock-modal.tsx`
- `src/modules/operator/last-calls.tsx`
- `src/modules/operator/last-events.tsx`
- `src/modules/operator/schedule-display.tsx`
- `src/modules/operator/work-journey-chart.tsx`
- `src/modules/operator/phone-list-dialog.tsx`
- `src/views/AgentLogin.tsx`
- `src/views/OperatorDashboard.tsx`
- `src/app/(auth)/operador/login/page.tsx`
- `src/app/(agent)/operador/dashboard/page.tsx`

**`page-lock-modal.tsx`** — overlays entire screen when `isLogin && status === 'LOCKED'`:
```typescript
// z-index: 9999, covers full screen
// Fields: CPF (MaskedInput), senha
// Action: POST /painel-agentes/unlock/
// Cannot be dismissed — must provide credentials
```

**`event-lock-modal.tsx`** — 2 tabs when `!isLogin && status === 'LOCKED'`:
- Tab "Agente": button to request unlock → POST `/painel-agentes/unlock-request/`
- Tab "Coordenador": credential fields + `TextArea reason` (min 20 chars) → POST `/painel-agentes/unlock/`

**`pause-selector.tsx`** — rendered in AgentLayout header:
```typescript
// Shows current pause or "Disponível"
// Click → dropdown of available pauses
// Select pause → POST /painel-agentes/pause/ { pause_id }
// Current pause shown with timer
```

**`work-journey-chart.tsx`** — custom heatmap using recharts or CSS grid (not native recharts heatmap — build as CSS grid of colored cells representing 30-min slots × 6 status colors).

- [ ] Implement all, commit:

```bash
git add src/modules/operator/ src/lib/api/operator.ts src/hooks/use-operator.ts src/views/Agent*.tsx src/views/Operator*.tsx src/app/\(auth\)/operador/ src/app/\(agent\)/
git commit -m "feat: Agent Panel — operator dashboard, pause selector, page/event lock modals"
```

---

### Task 26: Users and Phone List modules

Simple CRUD modules following the same pattern.

**Files:**
- `src/lib/api/users.ts`, `src/lib/api/phone-list.ts`
- `src/hooks/use-users.ts`, `src/hooks/use-phone-list.ts`
- `src/modules/users/` (full pattern)
- `src/modules/phone-list/` (full pattern)
- `src/views/Users.tsx`, `src/views/PhoneList.tsx`
- `src/app/(protected)/users/page.tsx`
- `src/app/(protected)/phone-list/page.tsx`

**Users endpoints:**
```
GET    /users/?{params}
GET    /users/{id}
POST   /users/
PUT    /users/{id}
DELETE /users/{id}
POST   /auth/reset-password/ { user_id }
```

**PhoneList endpoints:**
```
GET    /phone-list/?{params}
GET    /phone-list/{id}
POST   /phone-list/
PUT    /phone-list/{id}
DELETE /phone-list/{id}
```

- [ ] Implement all, commit:

```bash
git add src/modules/users/ src/modules/phone-list/ src/lib/api/users.ts src/lib/api/phone-list.ts src/hooks/use-users.ts src/hooks/use-phone-list.ts src/views/Users.tsx src/views/PhoneList.tsx src/app/\(protected\)/users/ src/app/\(protected\)/phone-list/
git commit -m "feat: Users + PhoneList modules — CRUD"
```

---

### Task 27: Home Dashboard + System API

**Files:**
- `src/lib/api/system.ts`
- `src/views/Dashboard.tsx` (replace placeholder)
- `src/app/(protected)/page.tsx` (already exists from Task 9)

**`system.ts`:**
```typescript
class SystemApiService extends ApiService {
  async reloadCore() {
    return this.get<void>("/system/reload-core");
  }
}
export const systemApi = new SystemApiService();
```

**Home dashboard:** Cards linking to each module (PABX, Call Center, Filas, Registros, Monitoramento) shown only for modules the user has access to. Admin sees a "Reload Core" button.

- [ ] Implement and commit:

```bash
git add src/lib/api/system.ts src/views/Dashboard.tsx
git commit -m "feat: home dashboard with module cards + system reload"
```

---

## Phase 6 — Finalization

### Task 28: Update AGENTS.md

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Append EzCall addendum to existing AGENTS.md**

```markdown
---

## EzCall — Addendum

### Authentication
- Auth via **cookie** (NOT localStorage). ApiService uses `credentials: 'include'`.
- Two auth systems: AdminAuth (`/auth/`) and AgentAuth (`/painel-agentes/`).
- Never use `Authorization: Bearer` header.

### Special behaviors
- **Audio player:** `src/modules/call-records/audio-player.tsx` — draggable, uses react-draggable
- **WebSocket monitoring:** `src/hooks/use-monitoring.ts`
- **Page Lock / Event Lock:** `src/modules/operator/page-lock-modal.tsx` and `event-lock-modal.tsx`
- **Pause selector:** `src/modules/operator/pause-selector.tsx`

### Extensions as IDs (Ramais)
- Ramal resource uses `extension` string as ID, not UUID
- All CRUD URLs: `/pbx/extensions/{extension}` (string)
- Hook: `useExtension(ext: string | null)`

### LOGIN Pause
- Pause with `name === 'LOGIN'` is system-managed: all fields `disabled`, delete button `disabled`

### Charts
- Use **recharts** (already in deps). Never use ApexCharts.

### Formatters (`src/lib/formatters.ts`)
- `sec2time(seconds)` → "MM:SS" or "HH:MM:SS"
- `callType(type)` → pt-BR label for INCOMING/OUTGOING
- `disposition(value)` → pt-BR label for ANSWERED/NO ANSWER/etc
- `camelSentence(str)` → capitalize each word

### Delete with Checkbox (compliance)
- All entity deletes require a compliance checkbox in the confirmation dialog
- Use `AlertDialog` with `Checkbox` + disabled confirm button until checked
```

- [ ] **Step 2: Commit**

```bash
git add AGENTS.md
git commit -m "docs: AGENTS.md — EzCall addendum (auth, special behaviors, conventions)"
```

---

### Task 29: TypeScript validation

- [ ] **Step 1: Run full type check**

```bash
npx tsc --noEmit 2>&1 | tee /tmp/ts-errors.txt
wc -l /tmp/ts-errors.txt
```

- [ ] **Step 2: Fix all errors**

Fix each TypeScript error reported. Do not suppress with `any` unless the type is genuinely unknown (e.g., WebSocket message content). Common fixes:
- Missing imports
- Wrong property names (check against type definitions in `src/types/`)
- Component prop type mismatches

- [ ] **Step 3: Run build**

```bash
npm run build 2>&1 | tail -20
# Expected: "Build complete" with no errors
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "fix: resolve all TypeScript errors"
```

---

### Task 30: Remove base-specific code that doesn't apply to EzCall

- [ ] **Step 1: Find and remove base-specific items**

```bash
# Find references to base-specific features
grep -r "super-admin\|switch-organization\|impersonat\|must_change_password\|organizat" src/ --include="*.tsx" --include="*.ts" -l
```

- [ ] **Step 2: Remove or stub out found references**

For each file found:
- If it's a page/route that doesn't exist in EzCall, replace with a redirect to `/`
- If it's a component used by EzCall pages, remove the base-specific logic
- Do not delete entire files that have valid EzCall usage — only remove the non-applicable sections

- [ ] **Step 3: Final build verification**

```bash
npm run build
# Expected: successful build, no errors
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove base-specific code (super-admin, organization switching, impersonation)"
```

---

## Self-Review

**Spec coverage check:**

| Spec requirement | Task that covers it |
|---|---|
| Auth: cookie credentials, no Bearer | Task 2, 3 |
| Auth: two profiles (Admin + Agent) | Task 4–8 |
| Route groups: (auth), (protected), (agent) | Task 8 |
| Sidebar: filtered by user.modules | Task 12 |
| SubNav: per-module tabs | Task 12 |
| PABX: Departments CRUD | Task 14–15 |
| PABX: Extensions CRUD, extension-as-ID | Task 16 |
| PABX: Reports + audio player | Task 17 |
| PABX: Dashboard recharts | Task 18 |
| Call Center: Projects, Pauses (LOGIN lock), Agents (4-section) | Task 19–20 |
| Call Center: Reports (4 types) + dashboard | Task 21 |
| Call Records: incoming/outgoing/internal + audio player draggable | Task 22 |
| Queues: management + SLA (18 cols, 2-level header) + QueuesFilter max-5 | Task 23 |
| Monitoring: WebSocket + supervisor actions + fullscreen | Task 24 |
| Agent Panel: operator dashboard, pause selector, page/event lock | Task 25 |
| Users + PhoneList | Task 26 |
| Home dashboard + system reload | Task 27 |
| Formatters: sec2time, callType, disposition, camelSentence | Task 10 |
| All TypeScript types | Task 11 |
| Delete with compliance checkbox | Task 15 (pattern used in all modules) |
| AGENTS.md addendum | Task 28 |
| FilterDrawer for all filters | Tasks 14, 16, 17, 20, 22, 23, 24 |
| recharts instead of ApexCharts | Tasks 18, 21, 22, 25 |
| react-draggable for audio player | Task 22 |
| @maskito/react for CPF/phone masks | Task 20 |
