/**
 * Factory — admin sintético do modo apresentação (build estático).
 *
 * Devolve um AdminUser ADMIN com TODOS os módulos e permissões, para que a
 * navegação inteira apareça e os gates (<Can>/hasPermission) liberem tudo.
 *
 * @module lib/presentation/factories/auth
 */
import type { AdminUser } from "@/types/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { CANONICAL_DEPARTMENTS, CANONICAL_PROJECTS } from "./_canonical";

export const DEMO_ADMIN_TOKEN = "demo-admin-token";

export function buildDemoAdminUser(): AdminUser {
  return {
    id: "demo-admin",
    name: "Apresentação",
    email: "demo@ezcall.com.br",
    username: "demo",
    role: "ADMIN",
    // Módulos do tenant que o sidebar gateia (lowercase, espelham getModules()).
    modules: ["pbx", "callcenter", "queues", "dialer"],
    // Todas as 12 chaves do catálogo → libera <Can>/hasPermission.
    permissions: Object.values(PERMISSIONS),
    active: true,
    departments: CANONICAL_DEPARTMENTS.map((d) => ({ id: d.id, name: d.name })),
    projects: CANONICAL_PROJECTS.map((p) => ({ id: p.id, name: p.name })),
  };
}
