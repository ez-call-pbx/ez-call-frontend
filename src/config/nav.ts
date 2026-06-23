/**
 * Configuração da navegação principal do EzCall.
 *
 * O sidebar é organizado em **grupos** (um por módulo). Cada grupo pode ter
 * um `title` (cabeçalho em caixa-alta, padrão de referência do design system) ou
 * nenhum (`title: null`) — neste caso os itens ficam soltos no topo, sem
 * header.
 *
 * Itens com `children` viram **acordeon inline** no Sidebar: clicar no pai
 * alterna expand/collapse (sem navegar); o estado é persistido por usuário
 * via `usePreference` com chave `ui.sidebar.expanded.<href>`. Filtros de
 * permissão (`requires`) são aplicados recursivamente — um pai sem filhos
 * visíveis desaparece.
 *
 * @module config/nav
 */

import type { AdminUser } from "@/types/auth";
import {
  Home,
  LayoutDashboard,
  Building2,
  PhoneCall,
  Headphones,
  Briefcase,
  FileBarChart,
  Pause,
  UserCog,
  List,
  Activity,
  Megaphone,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  /** Ícone exibido ao lado do label no Sidebar. */
  icon?: LucideIcon;
  /**
   * Submenu inline (acordeon) exibido sob o item-pai no Sidebar.
   * Quando presente, clicar no pai apenas alterna expand/collapse — não navega.
   * A rota `href` do pai é usada como chave de preferência (`ui.sidebar.expanded.<href>`)
   * e para a regra de "ativo" via `startsWith`.
   */
  children?: NavItem[];
  /** Módulo no backend (filtro por feature flag do tenant, ver `Setting::getModules`). */
  module?: string;
  /** Permissão necessária para ver o item (PBAC). String única ou array OR. */
  requires?: string | string[];
  /** Visível para todos os roles autenticados. */
  always?: boolean;
  /** Apenas ADMIN (legado — preferir `requires`). */
  adminOnly?: boolean;
}

export interface NavGroup {
  /** Título exibido em caixa-alta no topo do grupo. `null` = sem cabeçalho. */
  title: string | null;
  /** Módulo no backend (filtro por feature flag do tenant, ver `Setting::getModules`). */
  module?: string;
  /** Permissão necessária para ver o grupo inteiro. Pode coexistir com `requires` nos itens. */
  requires?: string | string[];
  /** Apenas ADMIN (legado — preferir `requires`). */
  adminOnly?: boolean;
  /** Sempre visível, mesmo sem `module`. */
  always?: boolean;
  items: NavItem[];
}

/**
 * Estrutura agrupada do menu — cada módulo é um grupo com `title` próprio.
 * Itens soltos no topo ficam em um grupo `title: null`.
 */
export const adminNavGroups: NavGroup[] = [
  {
    title: null,
    items: [{ label: "Home", href: "/", icon: Home, always: true }],
  },
  {
    title: "PABX",
    module: "pbx",
    requires: "pbx",
    items: [
      { label: "Departamentos", href: "/pbx/departments", icon: Building2 },
      { label: "Ramais", href: "/pbx/extensions", icon: PhoneCall },
      {
        // Pai-acordeon SEM `requires`: assim a "Visão Geral" (sem permissão)
        // aparece para quem só tem o módulo; os relatórios reais ficam gated
        // por `reports` em cada filho.
        label: "Relatórios",
        href: "/pbx/reports",
        icon: FileBarChart,
        children: [
          { label: "Visão Geral", href: "/pbx" },
          {
            label: "Sintético",
            href: "/pbx/reports/synthetic",
            requires: "reports",
          },
          {
            label: "Analítico",
            href: "/pbx/reports/analytic",
            requires: "reports",
          },
        ],
      },
    ],
  },
  {
    title: "Call Center",
    module: "callcenter",
    requires: "callcenter",
    items: [
      { label: "Projetos", href: "/call-center/projects", icon: Briefcase },
      { label: "Pausas", href: "/call-center/pauses", icon: Pause },
      { label: "Operadores", href: "/call-center/agents", icon: UserCog },
      {
        label: "Relatórios",
        href: "/call-center/reports",
        icon: FileBarChart,
        children: [
          { label: "Visão Geral", href: "/call-center" },
          {
            label: "Sintético",
            href: "/call-center/reports/synthetic",
            requires: "reports",
          },
          {
            label: "Analítico",
            href: "/call-center/reports/analytic",
            requires: "reports",
          },
          {
            label: "Operacional",
            href: "/call-center/reports/operational",
            requires: "reports",
          },
          {
            label: "Pausas",
            href: "/call-center/reports/pauses",
            requires: "reports",
          },
          {
            label: "Desbloqueios",
            href: "/call-center/reports/unlocks",
            requires: "reports",
          },
        ],
      },
    ],
  },
  {
    title: "Filas",
    requires: "queues",
    items: [
      { label: "Filas", href: "/queues/manage", icon: List },
      {
        // `/queues/reports` não tem página — é só chave de expand/active do
        // acordeon (o pai não navega). SEM `requires` (ver PABX).
        label: "Relatórios",
        href: "/queues/reports",
        icon: FileBarChart,
        children: [
          { label: "Visão Geral", href: "/queues" },
          { label: "SLA", href: "/queues/sla", requires: "reports" },
        ],
      },
    ],
  },
  {
    title: "Discador",
    module: "dialer",
    requires: "dialer",
    items: [
      { label: "Visão Geral", href: "/dialer", icon: LayoutDashboard },
      { label: "Campanhas", href: "/dialer/campaigns", icon: Megaphone },
    ],
  },
  {
    title: "Registros",
    requires: "reports",
    items: [
      { label: "Visão Geral", href: "/call-records", icon: LayoutDashboard },
      { label: "Chamadas", href: "/call-records/incoming", icon: PhoneCall },
    ],
  },
  {
    title: "Monitoramento",
    requires: "monitor",
    items: [
      { label: "Visão Geral", href: "/monitoring", icon: Activity },
      { label: "Agentes", href: "/monitoring/agents", icon: Headphones },
      { label: "Filas", href: "/monitoring/queues", icon: List },
      { label: "Ramais", href: "/monitoring/extensions", icon: PhoneCall },
    ],
  },
];

/** Verifica se o usuário possui ao menos uma das permissões exigidas. */
function userHasAny(user: AdminUser, required: string | string[]): boolean {
  const perms = user.permissions ?? [];
  const list = Array.isArray(required) ? required : [required];
  return list.some((p) => perms.includes(p));
}

function isItemVisible(item: NavItem, user: AdminUser): boolean {
  if (item.adminOnly && user.role !== "ADMIN") return false;
  if (item.requires && !userHasAny(user, item.requires)) return false;
  return true;
}

function isGroupVisible(group: NavGroup, user: AdminUser): boolean {
  if (group.adminOnly && user.role !== "ADMIN") return false;
  if (group.requires && !userHasAny(user, group.requires)) return false;
  // `module` (feature flag do tenant) e `always` continuam valendo — combinam com permissão.
  if (group.always) return true;
  if (group.module) return user.modules.includes(group.module);
  return true;
}

/**
 * Resolve grupos visíveis para o usuário corrente, já com itens filtrados
 * por `adminOnly`, `requires` (permissão) e `module` (feature flag).
 *
 * Para itens com `children`, filhos também passam por `isItemVisible`. Se um
 * item-pai termina sem filhos visíveis após o filtro, ele é removido (não
 * faz sentido mostrar um pai vazio que não navega).
 *
 * Grupos sem itens visíveis são removidos.
 */
export function getVisibleNavGroups(user: AdminUser): NavGroup[] {
  return adminNavGroups
    .filter((group) => isGroupVisible(group, user))
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => isItemVisible(item, user))
        .map((item) => {
          if (!item.children) return item;
          const visibleChildren = item.children.filter((c) =>
            isItemVisible(c, user),
          );
          return { ...item, children: visibleChildren };
        })
        .filter((item) => !item.children || item.children.length > 0),
    }))
    .filter((group) => group.items.length > 0);
}
