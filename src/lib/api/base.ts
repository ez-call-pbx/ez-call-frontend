import { API_CONFIG } from "./config";
import { isPresentationActive, isDemoBuild } from "@/lib/presentation/gate";
import { presentationClient } from "@/lib/presentation/client";
import { withBasePath } from "@/lib/base-path";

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

      // Escolha de token por rota: `/painel-agentes/*` é exclusivo do
      // operador (middleware AGENT no backend). Usar o admin token aí causa
      // 401 silencioso. Demais rotas preferem admin → agent como fallback.
      const isAgentRoute = finalEndpoint.startsWith("/painel-agentes/");
      const token = isAgentRoute
        ? getEzcallAgentToken()
        : getEzcallToken() ?? getEzcallAgentToken();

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
        return {};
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
            const path = window.location.pathname;
            const isAgentRoute = path.startsWith(withBasePath("/operator"));
            // Só redireciona quando o 401 vem de uma página interna/protegida.
            // Em páginas públicas (login/setup/operator-login) o token pode ser
            // stale — forçar redirect para a própria página cria reload em loop.
            // Rota EN `/operator/login` (migração 2026-06-03) + legado `/operador`
            // + basePath `/ezcall/...` (prod) cobertos pela âncora `(?:^|\/)…$`.
            const isPublicRoute =
              /(?:^|\/)(login|setup|operator\/login|operador\/login)\/?$/.test(path);
            if (!isPublicRoute) {
              window.location.href = isAgentRoute
                ? withBasePath("/operator/login")
                : withBasePath("/login");
            }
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

  /**
   * Upload multipart (FormData) — usado em endpoints que recebem arquivos
   * (ex.: importação de mailing do Discador). Diferenças vs `post`:
   *
   *   - NÃO seta `Content-Type` — o browser gera com boundary correto.
   *   - Body é `FormData` nativo (não JSON.stringify).
   *
   * Token e redirect 401 seguem a MESMA regra do `request()` — daí o duplo
   * código de error handling. Refatorar para um `requestRaw` interno se
   * outros casos surgirem.
   */
  protected async uploadFormData<T>(
    endpoint: string,
    formData: FormData,
  ): Promise<ApiResponse<T>> {
    try {
      const finalEndpoint = endpoint.startsWith("/")
        ? endpoint
        : `/${endpoint}`;
      const url = `${this.baseUrl}${finalEndpoint}`;

      const isAgentRoute = finalEndpoint.startsWith("/painel-agentes/");
      const token = isAgentRoute
        ? getEzcallAgentToken()
        : getEzcallToken() ?? getEzcallAgentToken();

      // SEM Content-Type — fetch + FormData definem com boundary automático
      const headers: Record<string, string> = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: formData,
        credentials: "include",
      });

      if (response.status === 204) return {};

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

        if (response.status === 401 && typeof window !== "undefined") {
          const path = window.location.pathname;
          const isOnAgent = path.startsWith(withBasePath("/operator"));
          // Vide nota em request(): cobre a rota EN `/operator/login` + legado
          // + basePath, evitando loop de reload na própria tela pública.
          const isPublicRoute =
            /(?:^|\/)(login|setup|operator\/login|operador\/login)\/?$/.test(path);
          if (!isPublicRoute) {
            window.location.href = isOnAgent
              ? withBasePath("/operator/login")
              : withBasePath("/login");
          }
          return { error: errorMessage, status: 401 };
        }

        return { error: errorMessage, status: response.status };
      }

      return { data: data as T };
    } catch (error) {
      console.error("API Upload Error:", error);
      return { error: "Erro de conexão com o servidor" };
    }
  }
}

// ─── Presentation Mode integration ──────────────────────────────────────────
//
// Helper para envolver chamadas reais com fallback para o presentationClient
// quando o modo apresentação está ativo. Usado em todos os *Api.ts.
//
// Uso:
//   async list(params: MyListParams) {
//     return withPresentation(
//       () => this.get<MyPage>("/my-entity", params),
//       "/my-entity",
//       "get",
//       params,
//     );
//   }

// Variante BUILD-ONLY do withPresentation: só intercepta no build estático
// (isDemoBuild()), nunca no toggle runtime. Usada no seam de auth admin para
// não alterar o Cenário 1 (admin logado mantém identidade real).
export async function withDemoBuild<T>(
  realCall: () => Promise<ApiResponse<T>>,
  mockPath: string,
  mockMethod: "get" | "post" | "put" | "delete" = "get",
  mockBodyOrParams?: unknown,
): Promise<ApiResponse<T>> {
  if (!isDemoBuild()) return realCall();
  switch (mockMethod) {
    case "get":
      return presentationClient.get<T>(
        mockPath,
        mockBodyOrParams as Record<string, unknown> | undefined,
      );
    case "post":
      return presentationClient.post<T>(mockPath, mockBodyOrParams);
    case "put":
      return presentationClient.put<T>(mockPath, mockBodyOrParams);
    case "delete":
      return presentationClient.delete<T>(mockPath);
  }
}

export async function withPresentation<T>(
  realCall: () => Promise<ApiResponse<T>>,
  mockPath: string,
  mockMethod: "get" | "post" | "put" | "delete" = "get",
  mockBodyOrParams?: unknown,
): Promise<ApiResponse<T>> {
  if (!isPresentationActive()) {
    return realCall();
  }

  switch (mockMethod) {
    case "get":
      return presentationClient.get<T>(
        mockPath,
        mockBodyOrParams as Record<string, unknown> | undefined,
      );
    case "post":
      return presentationClient.post<T>(mockPath, mockBodyOrParams);
    case "put":
      return presentationClient.put<T>(mockPath, mockBodyOrParams);
    case "delete":
      return presentationClient.delete<T>(mockPath);
  }
}
