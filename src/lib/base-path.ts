/**
 * basePath da app (Next): vazio em DEV (front na raiz), "/ezcall" em PROD
 * (`NEXT_PUBLIC_BASE_PATH`, assado no build).
 *
 * O Next prefixa o basePath AUTOMATICAMENTE em `<Link>`, `router.*`, `redirect()`
 * e assets de `/_next/*`. Mas NÃO prefixa: `fetch` cru, `window.location.href`,
 * URLs de `metadata.icons`/`manifest`, nem ícones de Notification. Use este
 * helper nesses casos para o path resolver sob `/ezcall` em produção.
 *
 * @module lib/base-path
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function withBasePath(path: string): string {
  return `${BASE_PATH}${path}`;
}
