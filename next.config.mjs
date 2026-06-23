import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Base path da app: vazio em DEV (front na raiz, `localhost:88/...`), "/ezcall" em
// PROD (a app não roda na raiz). Definido por env no build/boot — o Next prepende esse
// prefixo AUTOMATICAMENTE em <Link>, router.push, redirect, assets (`/_next`) e nos
// source/destination dos redirects. O código segue escrevendo paths root-relative
// (`/operator/login`); o Next adiciona o `/ezcall` só quando a env existe.
// NÃO afeta `fetch` cru nem API/WS — essas já carregam o /ezcall via NEXT_PUBLIC_*_URL.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

// Flag de build: quando 1, seleciona output:"export" (sem server em runtime) e
// omite redirects/rewrites (incompatíveis com export). Flag OFF → comportamento
// byte-idêntico ao atual (standalone + redirects + rewrites).
const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath,
  reactStrictMode: false, // Disabled for drag-and-drop stability in some libs
  images: isDemo
    ? { unoptimized: true }
    : {
        remotePatterns: [
          {
            protocol: "https",
            hostname: "**",
          },
        ],
      },
  // Demo: export estático sem server. Normal: standalone com Node em runtime.
  output: isDemo ? "export" : "standalone",
  // trailingSlash é necessário no export para que deep-links funcionem corretamente.
  ...(isDemo ? { trailingSlash: true } : {}),
  // distDir isolado do `.next` do dev server (que pode rodar em paralelo).
  // A demo única é a de `/ezcall/demo` (basePath assado no build:demo).
  ...(isDemo ? { distDir: ".next-demo" } : {}),
  // Fixa a raiz do Turbopack neste diretório — sem isso, Next 15 sobe na árvore
  // procurando lockfiles e seleciona /Users/<user>/package-lock.json como root.
  turbopack: {
    root: __dirname,
  },
  // Turbopack (dev) acumula cache em memória ao longo da sessão e estoura o heap
  // do V8 (OOM dentro do next-swc nativo — ver scripts/dev-guard.sh). 'full' reclama
  // o cache em memória após cada snapshot, reduzindo o crescimento. Chave suportada
  // no Next 16.2.7. Mitiga (não elimina 100%) o leak; o dev-guard cobre o resto.
  experimental: {
    turbopackMemoryEviction: "full",
  },
  // redirects/rewrites NÃO são suportados em output:"export" → omitidos no build demo.
  // Com a flag OFF, o comportamento é byte-idêntico ao config anterior.
  ...(isDemo
    ? {}
    : {
        // Único redirect mantido: o painel do operador. As rotas admin são navegadas
        // pelo sidebar (ninguém digita/favorita) e a app não foi a produção — não há URLs
        // PT "no mundo" a preservar. Já o link do operador é enviado DIRETO ao operador
        // (acesso/onboarding), então mantemos o 308 PT→EN por semântica/segurança.
        // OBS: NÃO cobre `/ezcall/operador/*` do ez-call-agent-ws (prefixo /ezcall difere).
        // Requer restart do dev server / rebuild p/ ativar.
        async redirects() {
          return [
            { source: "/operador", destination: "/operator", permanent: true },
            { source: "/operador/:path*", destination: "/operator/:path*", permanent: true },
          ];
        },
        async rewrites() {
          // Proxy /ezcall/api/* → backend server-side to avoid CORS in dev.
          // O backend Slim aceita trailing slash; usamos a captura :path* simples
          // e deixamos o Next decidir trailing slash via comportamento padrão.
          const backendOrigin =
            process.env.NEXT_PUBLIC_BACKEND_ORIGIN || "http://localhost:88";
          return [
            {
              // A API é SEMPRE /ezcall/api, independente do basePath do front. `basePath: false`
              // impede o Next de prefixar de novo (senão em prod viraria /ezcall/ezcall/api).
              source: "/ezcall/api/:path*",
              destination: `${backendOrigin}/ezcall/api/:path*`,
              basePath: false,
            },
          ];
        },
      }),
};

export default nextConfig;
