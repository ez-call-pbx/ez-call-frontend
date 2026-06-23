import { BASE_URL } from "@/environments";
import {
  getEzcallToken,
  getEzcallAgentToken,
  clearEzcallToken,
  clearEzcallAgentToken,
} from "@/lib/api/base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { presentationClient } from "@/lib/presentation/client";
import { withBasePath } from "@/lib/base-path";

export const swrFetcher = async (url: string) => {
  // Em modo apresentação, intercepta TODAS as requisições do SWR e roteia
  // pelo presentationClient — inclui caminhos que não passam por *Api.ts
  // (ex.: useSWR("/callcenter/projects/list") em useProjectOptions).
  if (isPresentationActive()) {
    const res = await presentationClient.get<unknown>(url);
    if (res.error) {
      // Trata como "not found" silencioso: muitas views consomem listas
      // via swrFetcher e mostram empty-state quando data é undefined.
      console.debug(`[demo] swrFetcher fallback: ${url} → ${res.error}`);
      return undefined;
    }
    return res.data;
  }

  const fullUrl = url.startsWith("http") ? url : `${BASE_URL}${url}`;

  // Mesma regra do ApiService.request: `/painel-agentes/*` precisa do agent
  // token (middleware AGENT no backend). Demais rotas preferem admin.
  const isAgentRoute = url.startsWith("/painel-agentes/");
  const token = isAgentRoute
    ? getEzcallAgentToken()
    : getEzcallToken() ?? getEzcallAgentToken();

  const res = await fetch(fullUrl, {
    credentials: "include",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      const path = window.location.pathname;
      const isAgentRoute = path.startsWith(withBasePath("/operator"));
      // Limpa o token sempre; só redireciona se estamos em página interna.
      // Why: token stale numa rota pública (`/login`, `/setup`,
      // `/operator/login`) gera loop de reload se redirecionarmos para a
      // própria página. Rota EN (migração 2026-06-03) + legado + basePath.
      const isPublicRoute =
        /(?:^|\/)(login|setup|operator\/login|operador\/login)\/?$/.test(path);
      if (isAgentRoute) {
        clearEzcallAgentToken();
        if (!isPublicRoute) window.location.href = withBasePath("/operator/login");
      } else {
        clearEzcallToken();
        if (!isPublicRoute) window.location.href = withBasePath("/login");
      }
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
