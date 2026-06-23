# JWT Bearer Auth Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar a autenticação HTTP do EzCall frontend de cookie/sessão PHP para JWT Bearer token armazenado em `localStorage`, mantendo o cookie EZCALL para os WebSocket servers que já funcionam.

**Architecture:** O backend já suporta Bearer token — o `BearerAuthMiddleware` está registrado e ativo, e o login já retorna o `token` JWT no JSON. A estratégia é: guardar o `token` retornado pelo login em `localStorage` com a chave `ezcall_token`, injetar `Authorization: Bearer {token}` em toda requisição HTTP via `ApiService.base.ts` e `swrFetcher`, e limpar o token no logout. Os WebSocket servers Node.js continuam usando o cookie `EZCALL` que o backend ainda grava (sem mudança nos WS servers).

**Tech Stack:** Next.js 14, TypeScript, SWR, Fetch API nativa, PHP Slim (backend — sem mudanças)

---

## Contexto do Projeto

- **Backend API:** `http://localhost:88/ezcall/api` — PHP Slim
- **Login admin:** `POST /auth/login/` retorna `{ token: "JWT..." }` — o token é a chave Redis `sessions:{token}`
- **Login agente:** `POST /painel-agentes/login/` — verificar se também retorna `token`
- **Bearer auth no backend:** `BearerAuthMiddleware` já intercepta `Authorization: Bearer {token}` e chama `Session::setIdFromRequest(token)` antes do `AuthMiddleware` checar a sessão
- **WebSocket servers:** `ez-call-server-ws` e `ez-call-agent-ws` leem somente o cookie `EZCALL` — **não mudar**
- **Chave localStorage:** usar `ezcall_token` (admin) e `ezcall_agent_token` (agente) para não colidir com `app_token` do sistema base

## Arquivos a Modificar

| Arquivo | Mudança |
|---|---|
| `src/lib/api/base.ts` | Ler `ezcall_token` do localStorage e injetar `Authorization: Bearer` |
| `src/lib/swr.ts` | Idem para o fetcher SWR |
| `src/lib/api/auth.ts` | `AdminAuthApiService.login()` salvar token; `logout()` limpar token |
| `src/lib/api/agent-auth.ts` | `AgentAuthApiService.login()` salvar token; `logout()` limpar token |
| `src/contexts/admin-auth-context.tsx` | Remover `credentials: 'include'` se não precisar (não — vem do `base.ts`) |

**Nota:** `admin-auth-context.tsx` e `agent-auth-context.tsx` não precisam de mudança direta — eles chamam `adminAuthApi.login()` e `agentAuthApi.login()`, que serão atualizados.

---

## Task 1: Verificar retorno do login do agente

Antes de implementar, confirmar que `/painel-agentes/login/` também retorna `token` no JSON.

**Files:**
- Nenhum arquivo modificado — apenas verificação

- [ ] **Step 1: Testar login do agente via curl**

```bash
curl -s -X POST http://localhost:88/ezcall/api/painel-agentes/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"AGENT_USER","password":"AGENT_PASS"}'
```

Expected: JSON com campo `token`. Se não tiver `token`, o Step 2 mostra como tratar.

- [ ] **Step 2: Confirmar o campo retornado**

Se a resposta contiver `"token": "..."`, o plano está correto — usar `ezcall_agent_token`.

Se não contiver `token`, a sessão do agente permanece cookie-only (não mudar o agente neste PR, apenas o admin).

- [ ] **Step 3: Commit de verificação**

```bash
git add .
git commit -m "chore: verificar retorno token no login de agente"
```

(Se não houve mudança de arquivo, pular este commit.)

---

## Task 2: Adicionar helper de token ao `base.ts`

Centralizar leitura/escrita/limpeza do token em `ApiService` para admin e agente.

**Files:**
- Modify: `src/lib/api/base.ts`

- [ ] **Step 1: Abrir `src/lib/api/base.ts` e localizar o método `request()`**

O arquivo atual (linha 27–37) define `headers` com `Content-Type` e `X-Requested-With`, e usa `credentials: "include"`.

- [ ] **Step 2: Adicionar helpers estáticos de token e injetar Bearer no `request()`**

Substituir o conteúdo de `src/lib/api/base.ts` por:

```typescript
import { API_CONFIG } from "./config";

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
  status?: number;
}

const TOKEN_KEY = "ezcall_token";
const AGENT_TOKEN_KEY = "ezcall_agent_token";

export function getEzcallToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setEzcallToken(token: string): void {
  if (typeof window !== "undefined") localStorage.setItem(TOKEN_KEY, token);
}

export function clearEzcallToken(): void {
  if (typeof window !== "undefined") localStorage.removeItem(TOKEN_KEY);
}

export function getEzcallAgentToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AGENT_TOKEN_KEY);
}

export function setEzcallAgentToken(token: string): void {
  if (typeof window !== "undefined") localStorage.setItem(AGENT_TOKEN_KEY, token);
}

export function clearEzcallAgentToken(): void {
  if (typeof window !== "undefined") localStorage.removeItem(AGENT_TOKEN_KEY);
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

      const token = getEzcallToken() ?? getEzcallAgentToken();

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

**Nota sobre `credentials: "include"`:** Mantemos para o cookie EZCALL continuar sendo enviado nas conexões WebSocket (o browser envia cookies automaticamente no upgrade WS quando `credentials: include` está presente). Para requisições HTTP, o Bearer token terá precedência porque o `BearerAuthMiddleware` roda antes do `AuthMiddleware`.

- [ ] **Step 3: Verificar TypeScript**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
npx tsc --noEmit 2>&1 | head -30
```

Expected: zero erros relacionados ao `base.ts`.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/base.ts
git commit -m "feat: add bearer token helpers to ApiService"
```

---

## Task 3: Atualizar o fetcher SWR para enviar Bearer token

O `swrFetcher` em `src/lib/swr.ts` faz requests independentes do `ApiService` e precisa da mesma lógica.

**Files:**
- Modify: `src/lib/swr.ts`

- [ ] **Step 1: Abrir `src/lib/swr.ts`**

O arquivo atual usa `credentials: "include"` e `X-Requested-With` mas não envia Bearer.

- [ ] **Step 2: Atualizar o fetcher**

Substituir o conteúdo de `src/lib/swr.ts` por:

```typescript
import { BASE_URL } from "@/environments";
import { getEzcallToken, getEzcallAgentToken } from "@/lib/api/base";

export const swrFetcher = async (url: string) => {
  const fullUrl = url.startsWith("http") ? url : `${BASE_URL}${url}`;

  const token = getEzcallToken() ?? getEzcallAgentToken();

  const res = await fetch(fullUrl, {
    credentials: "include",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      const isAgentRoute = window.location.pathname.startsWith("/operador");
      window.location.href = isAgentRoute ? "/operador/login" : "/login";
    }
    return;
  }

  if (!res.ok) {
    const error = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(error.message || `HTTP ${res.status}`);
  }

  return res.json();
};

export default swrFetcher;
```

- [ ] **Step 3: Verificar TypeScript**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
npx tsc --noEmit 2>&1 | head -30
```

Expected: zero erros.

- [ ] **Step 4: Commit**

```bash
git add src/lib/swr.ts
git commit -m "feat: inject bearer token into swr fetcher"
```

---

## Task 4: Salvar e limpar token no login/logout admin

`AdminAuthApiService` precisa salvar o token retornado pelo login e limpá-lo no logout.

**Files:**
- Modify: `src/lib/api/auth.ts`

- [ ] **Step 1: Abrir `src/lib/api/auth.ts`**

A classe `AdminAuthApiService` (linha 10–36) tem os métodos `login()` e `logout()` sem lógica de token.

- [ ] **Step 2: Atualizar a classe `AdminAuthApiService`**

Localizar o bloco da classe e substituí-lo por:

```typescript
// ── EzCall admin auth ──────────────────────────────────────────────────────────

class AdminAuthApiService extends ApiService {
  async check() {
    return this.get<AdminUser>("/auth/check/");
  }

  async login(credentials: AdminLoginRequest) {
    const result = await this.post<AdminUser & { token?: string }>(
      "/auth/login/",
      credentials,
    );
    if (result.data?.token) {
      setEzcallToken(result.data.token);
    }
    return result;
  }

  async logout() {
    clearEzcallToken();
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

- [ ] **Step 3: Adicionar import das funções de token**

No topo do arquivo `src/lib/api/auth.ts`, após os imports existentes, adicionar:

```typescript
import { setEzcallToken, clearEzcallToken } from "./base";
```

O topo do arquivo deve ficar:

```typescript
import { ApiService, type ApiResponse } from "./base";
import { setEzcallToken, clearEzcallToken } from "./base";
import type { AdminLoginRequest, AdminUser } from "@/types/auth";
import type {
  LoginResponse,
  AuthProfileResponse,
} from "@/types/auth";
```

- [ ] **Step 4: Verificar TypeScript**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
npx tsc --noEmit 2>&1 | head -30
```

Expected: zero erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/auth.ts
git commit -m "feat: save/clear ezcall token on admin login/logout"
```

---

## Task 5: Salvar e limpar token no login/logout do agente

**Files:**
- Modify: `src/lib/api/agent-auth.ts`

- [ ] **Step 1: Verificar a resposta do login de agente**

Se a Task 1 confirmou que `/painel-agentes/login/` retorna `token`, prosseguir. Caso contrário, pular esta task.

- [ ] **Step 2: Atualizar `AgentAuthApiService`**

Substituir o conteúdo de `src/lib/api/agent-auth.ts` por:

```typescript
import { ApiService } from "./base";
import { setEzcallAgentToken, clearEzcallAgentToken } from "./base";
import type { AgentLoginRequest, AgentUser } from "@/types/auth";

class AgentAuthApiService extends ApiService {
  async check() {
    return this.get<AgentUser>("/painel-agentes/check/");
  }

  async login(credentials: AgentLoginRequest) {
    const result = await this.post<AgentUser & { token?: string }>(
      "/painel-agentes/login/",
      credentials,
    );
    if (result.data?.token) {
      setEzcallAgentToken(result.data.token);
    }
    return result;
  }

  async logout() {
    clearEzcallAgentToken();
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

- [ ] **Step 3: Verificar TypeScript**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
npx tsc --noEmit 2>&1 | head -30
```

Expected: zero erros.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/agent-auth.ts
git commit -m "feat: save/clear ezcall agent token on agent login/logout"
```

---

## Task 6: Testar o fluxo completo no browser

Validar que login, requests autenticadas e logout funcionam end-to-end com Bearer token.

**Files:**
- Nenhum arquivo modificado

- [ ] **Step 1: Build e start do frontend**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
npm run build && npm run start
```

Expected: build sem erros, servidor rodando em `http://localhost:3000`.

- [ ] **Step 2: Abrir o browser e acessar `/login`**

No DevTools → Application → Local Storage, confirmar que `ezcall_token` não existe antes do login.

- [ ] **Step 3: Fazer login com `admin` / `123123`**

Após login:
- DevTools → Local Storage → `ezcall_token` deve conter o JWT
- DevTools → Network → qualquer request para `/ezcall/api/` deve ter o header `Authorization: Bearer {token}`
- A página deve redirecionar para `/` (dashboard)

- [ ] **Step 4: Verificar request de check**

No Network, o SWR polling para `/auth/check/` a cada 60s deve retornar 200 com os dados do usuário (usando Bearer, não cookie).

- [ ] **Step 5: Fazer logout**

Após logout:
- `ezcall_token` deve ter sido removido do Local Storage
- Deve redirecionar para `/login`

- [ ] **Step 6: Verificar que o WebSocket de monitoramento ainda conecta**

Acessar a página de monitoramento. O WebSocket deve conectar (o cookie EZCALL ainda é enviado automaticamente pelo browser via `credentials: include`).

- [ ] **Step 7: Testar login de agente em `/operador/login`**

Se o agente retornar `token`, confirmar que `ezcall_agent_token` aparece no Local Storage após login.

- [ ] **Step 8: Commit final de validação**

```bash
git add .
git commit -m "feat: complete jwt bearer auth migration for ezcall frontend"
```

---

## Notas Importantes

### Por que manter `credentials: "include"`

Os WebSocket servers (`ez-call-server-ws` e `ez-call-agent-ws`) autenticam lendo o cookie `EZCALL` do header HTTP da conexão WS. O browser só envia cookies automáticos no upgrade WebSocket quando `credentials: "include"` está configurado na origem. O backend PHP continua gravando o cookie no login, então a sessão WS funciona independentemente do Bearer token.

### Por que o Bearer tem precedência sobre o cookie no HTTP

O `BearerAuthMiddleware` roda **antes** do `AuthMiddleware` no stack do Slim (registrado mais tarde = roda primeiro). Quando o header `Authorization: Bearer {token}` está presente, ele chama `Session::setIdFromRequest($token)` que define o ID da sessão Redis sem gravar cookie. O `AuthMiddleware` então chama `Session::read('auth')` que lê a sessão correta. O cookie é ignorado para autenticação HTTP quando o Bearer está presente.

### Chaves separadas admin/agente

- `ezcall_token` → admin (`/auth/login/`)
- `ezcall_agent_token` → agente (`/painel-agentes/login/`)

O `ApiService.request()` tenta `ezcall_token` primeiro, depois `ezcall_agent_token`. Isso funciona porque admin e agente nunca estão logados simultaneamente no mesmo browser/aba.
