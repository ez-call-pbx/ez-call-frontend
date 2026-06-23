"use client";

import React, { useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  User,
  Users,
  Moon,
  Sun,
  Settings as SettingsIcon,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useEnabledModules } from "@/hooks/use-modules";
import { PERMISSIONS } from "@/lib/permissions";
import { useTheme } from "@/providers/ThemeProvider";
import { useDarkAurora } from "@/providers/DarkAuroraProvider";
import { getVisibleNavGroups, type NavItem } from "@/config/nav";
import { usePreference } from "@/lib/preferences";
import { Button } from "./Button";
import { Confirm } from "./Dialog";
import { ProfileDialog } from "@/modules/profile";
import { PresentationToggle } from "@/components/PresentationToggle";
import { APP_NAME } from "@/environments";
import { Avatar } from "@/components/Avatar";
import EzCallLogo, { EzCallLogoMark } from "./EzCallLogo";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isCollapsed: boolean;
  toggleCollapse: () => void;
}

interface LeafNavItemProps {
  item: NavItem;
  depth: 0 | 1;
  isCollapsed: boolean;
  active: boolean;
  onNavigate: (href: string) => void;
}

const LeafNavItem: React.FC<LeafNavItemProps> = ({
  item,
  depth,
  isCollapsed,
  active,
  onNavigate,
}) => {
  const sizeClasses =
    depth === 1
      ? "!justify-start px-3 py-1.5 text-sm"
      : isCollapsed
        ? "justify-center p-3"
        : "!justify-start px-3 py-2.5";

  return (
    <div className="relative group">
      <Button
        onClick={() => onNavigate(item.href)}
        variant="ghost"
        className={`w-full rounded-lg transition-all duration-200 relative ${sizeClasses} hover:bg-foreground/5`}
        style={{
          backgroundColor: active ? "hsl(var(--primary) / 0.10)" : "transparent",
          color: active
            ? "hsl(var(--sidebar-text))"
            : "hsl(var(--sidebar-text-muted))",
        }}
      >
        {!isCollapsed && (
          <>
            {depth === 0 && item.icon && (
              <item.icon
                size={18}
                strokeWidth={1.75}
                className="shrink-0"
                style={{
                  color: active
                    ? "hsl(var(--sidebar-text))"
                    : "hsl(var(--sidebar-text-muted))",
                }}
              />
            )}
            <span
              className="text-sm font-medium leading-tight text-left flex-1 min-w-0 truncate"
              style={{
                color: active
                  ? "hsl(var(--sidebar-text))"
                  : "hsl(var(--sidebar-text-muted))",
              }}
            >
              {item.label}
            </span>
          </>
        )}

        {isCollapsed && depth === 0 &&
          (item.icon ? (
            <item.icon
              size={20}
              strokeWidth={1.75}
              style={{
                color: active
                  ? "hsl(var(--sidebar-text))"
                  : "hsl(var(--sidebar-text-muted))",
              }}
            />
          ) : (
            <span
              className="text-xs font-bold"
              style={{
                color: active
                  ? "hsl(var(--sidebar-text))"
                  : "hsl(var(--sidebar-text-muted))",
              }}
            >
              {item.label.slice(0, 2)}
            </span>
          ))}
      </Button>

      {isCollapsed && depth === 0 && (
        <div
          className="absolute left-full top-1.5 ml-2 px-2 py-1 text-xs rounded font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-[110] pointer-events-none border shadow-xl"
          style={{
            backgroundColor: "hsl(var(--sidebar-bg))",
            color: "hsl(var(--sidebar-text))",
            borderColor: "rgba(255, 255, 255, 0.2)",
          }}
        >
          {item.label}
        </div>
      )}
    </div>
  );
};

interface ParentNavItemProps {
  item: NavItem;
  isCollapsed: boolean;
  toggleCollapse: () => void;
  isItemActive: (href: string, hasChildren?: boolean) => boolean;
  onNavigate: (href: string) => void;
}

const ParentNavItem: React.FC<ParentNavItemProps> = ({
  item,
  isCollapsed,
  toggleCollapse,
  isItemActive,
  onNavigate,
}) => {
  const [expanded, setExpanded] = usePreference<boolean>(
    `ui.sidebar.expanded.${item.href}`,
    false,
  );
  const children = item.children ?? [];
  const hasActiveChild = children.some((c) => isItemActive(c.href));
  const isOpen = expanded || hasActiveChild;
  const parentActive = isItemActive(item.href, true);

  return (
    <div className="relative group">
      <Button
        onClick={() => {
          if (isCollapsed) {
            // No colapsado: expande o sidebar inteiro E abre o acordeon.
            toggleCollapse();
            setExpanded(true);
            return;
          }
          setExpanded(!expanded);
        }}
        variant="ghost"
        aria-expanded={isOpen}
        aria-controls={`submenu-${item.href}`}
        title={
          hasActiveChild
            ? "Submenu fixo enquanto você está em uma sub-rota"
            : undefined
        }
        className={`w-full rounded-lg transition-all duration-200 relative ${
          isCollapsed ? "justify-center p-3" : "!justify-start px-3 py-2.5"
        } hover:bg-foreground/5`}
        style={{
          backgroundColor: "transparent",
          color: parentActive
            ? "hsl(var(--sidebar-text))"
            : "hsl(var(--sidebar-text-muted))",
        }}
      >
        {!isCollapsed && (
          <>
            {item.icon && (
              <item.icon
                size={18}
                strokeWidth={1.75}
                className="shrink-0"
                style={{
                  color: parentActive
                    ? "hsl(var(--sidebar-text))"
                    : "hsl(var(--sidebar-text-muted))",
                }}
              />
            )}
            <span
              className="text-sm font-medium leading-tight text-left flex-1 min-w-0 truncate"
              style={{
                color: parentActive
                  ? "hsl(var(--sidebar-text))"
                  : "hsl(var(--sidebar-text-muted))",
              }}
            >
              {item.label}
            </span>
            <ChevronRight
              size={14}
              strokeWidth={1.75}
              className={`shrink-0 transition-transform duration-200 ${
                isOpen ? "rotate-90" : ""
              }`}
              style={{
                color: "hsl(var(--sidebar-text-muted))",
                opacity: hasActiveChild ? 0.4 : 1,
              }}
            />
          </>
        )}
        {isCollapsed && item.icon && (
          <item.icon
            size={20}
            strokeWidth={1.75}
            style={{
              color: parentActive
                ? "hsl(var(--sidebar-text))"
                : "hsl(var(--sidebar-text-muted))",
            }}
          />
        )}
      </Button>

      {isCollapsed && (
        <div
          className="absolute left-full top-1.5 ml-2 px-2 py-1 text-xs rounded font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-[110] pointer-events-none border shadow-xl"
          style={{
            backgroundColor: "hsl(var(--sidebar-bg))",
            color: "hsl(var(--sidebar-text))",
            borderColor: "rgba(255, 255, 255, 0.2)",
          }}
        >
          {item.label}
        </div>
      )}

      {!isCollapsed && isOpen && (
        <div
          id={`submenu-${item.href}`}
          role="group"
          className="ml-7 mt-0.5 space-y-0.5"
        >
          {children.map((child) => (
            <LeafNavItem
              key={child.href}
              item={child}
              depth={1}
              isCollapsed={isCollapsed}
              active={isItemActive(child.href)}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  isCollapsed,
  toggleCollapse,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user: adminUser, logout: adminLogout, hasPermission } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();
  // Com a skin Dark Aurora ligada o tema é forçado escuro → o toggle não tem
  // efeito visível, então some com ele.
  const { enabled: darkAuroraEnabled } = useDarkAurora();
  // Módulos VIVOS (poll + on-focus). Fallback ao snapshot do login enquanto não
  // resolve, evitando "piscar" os grupos no mount. Um toggle de módulo em
  // Configurações some/aparece o grupo correspondente sem precisar relogar.
  const { modules: liveModules } = useEnabledModules();

  const navGroups = adminUser
    ? getVisibleNavGroups({
        ...adminUser,
        modules: liveModules ?? adminUser.modules,
      })
    : [];

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /**
   * Item está ativo se:
   * - `/` (Home) → pathname exato.
   * - Pai com `children` (ex.: `/pbx/reports`) → pathname começa com `href + "/"`
   *   (a própria rota `/pbx/reports` não tem página).
   * - Dashboard de módulo (ex.: `/pbx`) → pathname exato.
   * - Demais → pathname exato OU pathname começa com `href + "/"`.
   */
  const isItemActive = (href: string, hasChildren = false) => {
    if (!pathname) return false;
    if (href === "/") return pathname === "/";
    if (hasChildren) return pathname.startsWith(href + "/");
    const isModuleDashboard = href.split("/").length === 2;
    if (isModuleDashboard) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  };

  const handleLogout = async () => {
    await adminLogout();
  };

  const handleNavigation = (path: string) => {
    router.push(path);
    if (window.innerWidth < 768) {
      onClose();
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[90] md:hidden backdrop-blur-sm"
          onClick={onClose}
        ></div>
      )}

      {/* Sidebar Container
            Z-Index Logic:
            - Mobile: z-[100] to sit on top of everything (backdrop is z-90).
            - Desktop: z-40 to sit above content (z-0) and header (z-30), but BELOW SlideOver (z-50) and Modal (z-60).
        */}
      <aside
        className={`
                h-screen fixed left-0 top-0 flex flex-col border-r border-border pointer-events-auto transition-all duration-300 ease-in-out sidebar-refined
                ${
                  isOpen ? "translate-x-0 z-[100]" : "-translate-x-full z-[100]"
                }
                md:translate-x-0 md:z-40
                ${isCollapsed ? "w-[80px]" : "w-[280px]"}
            `}
        style={{
          backgroundColor: "hsl(var(--sidebar-bg))",
          color: "hsl(var(--sidebar-text-muted))",
        }}
      >
        {/* Header */}
        <div
          className={`h-20 flex items-center border-b border-border transition-all duration-300 flex-shrink-0 relative ${
            isCollapsed ? "justify-center px-2" : "px-6 justify-between"
          }`}
        >
          <div
            className={`flex items-center overflow-hidden ${
              isCollapsed ? "justify-center px-2" : "flex-1 min-w-0 justify-center"
            }`}
            aria-label={APP_NAME}
          >
            {isCollapsed ? (
              <EzCallLogoMark
                title={APP_NAME}
                className="h-6 w-auto flex-shrink-0"
              />
            ) : (
              <EzCallLogo
                title={APP_NAME}
                className="h-7 w-auto animate-fadeIn"
                style={{ color: "hsl(var(--sidebar-text))" }}
              />
            )}
          </div>
          <Button
            onClick={onClose}
            variant="ghost"
            size="icon"
            className="md:hidden"
            style={{ color: "hsl(var(--sidebar-text-muted))" }}
          >
            <X size={20} />
          </Button>
        </div>

        {/* Navigation */}
        <nav
          className={`flex-1 py-6 space-y-4 overflow-y-auto overflow-x-hidden ${
            isCollapsed ? "px-2" : "px-4"
          }`}
        >
          {navGroups.map((group, groupIdx) => (
            <div key={`${group.title ?? "untitled"}-${groupIdx}`}>
              {/* Header do grupo (expandido) ou divisor (colapsado) */}
              {group.title &&
                (!isCollapsed ? (
                  <div className="px-3 mb-2">
                    <p
                      className="text-[10px] font-bold uppercase tracking-wider opacity-60"
                      style={{ color: "hsl(var(--sidebar-text-muted))" }}
                    >
                      {group.title}
                    </p>
                  </div>
                ) : (
                  <div
                    className="my-2 border-t mx-2"
                    style={{ borderColor: "rgba(255, 255, 255, 0.1)" }}
                  />
                ))}

              <div className="space-y-0.5">
                {group.items.map((item) =>
                  item.children && item.children.length > 0 ? (
                    <ParentNavItem
                      key={item.href}
                      item={item}
                      isCollapsed={isCollapsed}
                      toggleCollapse={toggleCollapse}
                      isItemActive={isItemActive}
                      onNavigate={handleNavigation}
                    />
                  ) : (
                    <LeafNavItem
                      key={item.href}
                      item={item}
                      depth={0}
                      isCollapsed={isCollapsed}
                      active={isItemActive(item.href)}
                      onNavigate={handleNavigation}
                    />
                  ),
                )}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div
          className="border-t border-border bg-muted/30"
        >
          {/* Collapse Toggle */}
          <div
            className={`hidden md:flex p-2 ${
              isCollapsed ? "justify-center" : "justify-end"
            }`}
          >
            <Button
              onClick={toggleCollapse}
              variant="ghost"
              size="icon-sm"
              style={{
                color: "hsl(var(--sidebar-text-muted))",
              }}
              className="hover:opacity-80"
            >
              {isCollapsed ? (
                <ChevronRight size={14} />
              ) : (
                <ChevronLeft size={14} />
              )}
            </Button>
          </div>

          {/* User Menu */}
          <div className="relative" ref={userMenuRef}>
            <div
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              className={`flex items-center transition-all duration-200 cursor-pointer hover:opacity-80 ${
                isCollapsed
                  ? "justify-center p-4 pb-6"
                  : "justify-between p-4 pb-6 mx-2 rounded-xl mb-2"
              }`}
              style={{ backgroundColor: "hsl(var(--muted) / 0.4)" }}
            >
              <div className="flex items-center space-x-3">
                <Avatar
                  src={undefined}
                  alt={adminUser?.name ?? "Usuário"}
                  size="sm"
                  className="w-8 h-8 ring-2 ring-border flex-shrink-0"
                />
                {!isCollapsed && (
                  <div className="flex flex-col animate-fadeIn min-w-0">
                    <span
                      className="text-sm font-semibold truncate"
                      style={{ color: "hsl(var(--sidebar-text))" }}
                    >
                      {(adminUser?.name ?? "Usuário").split(" ")[0] ||
                        "Usuário"}
                    </span>
                    <span
                      className="text-[10px] truncate font-medium"
                      style={{ color: "hsl(var(--sidebar-text-muted))" }}
                    >
                      {adminUser?.email || ""}
                    </span>
                  </div>
                )}
              </div>
              {!isCollapsed && (
                <ChevronUp
                  size={14}
                  style={{ color: "hsl(var(--sidebar-text-muted))" }}
                />
              )}
            </div>

            {/* Popover Menu */}
            {isUserMenuOpen && (
              <div
                className="absolute bottom-full left-4 right-4 mb-2 border rounded-xl shadow-2xl z-[110] overflow-hidden animate-fadeIn min-w-[260px]"
                style={{
                  backgroundColor: "hsl(var(--card))",
                  borderColor: "hsl(var(--border))",
                }}
              >
                {/* Header: avatar + nome + email */}
                <div
                  className="flex items-center gap-3 px-4 py-3 border-b"
                  style={{ borderColor: "hsl(var(--border))" }}
                >
                  <Avatar
                    src={undefined}
                    alt={adminUser?.name ?? "Usuário"}
                    size="sm"
                    className="w-9 h-9 ring-2 ring-border flex-shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold truncate text-foreground">
                      {adminUser?.name ?? "Usuário"}
                    </span>
                    <span className="text-xs text-muted-foreground truncate">
                      {adminUser?.email ?? ""}
                    </span>
                  </div>
                </div>

                <div className="p-1 space-y-0.5">
                  <Button
                    onClick={() => {
                      setIsProfileModalOpen(true);
                      setIsUserMenuOpen(false);
                    }}
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                  >
                    <User size={16} /> Minha conta
                  </Button>

                  {hasPermission(PERMISSIONS.ADMIN) && (
                    <Button
                      onClick={() => {
                        router.push("/users");
                        setIsUserMenuOpen(false);
                      }}
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                    >
                      <Users size={16} /> Usuários
                    </Button>
                  )}

                  {hasPermission(PERMISSIONS.ADMIN) && (
                    <Button
                      onClick={() => {
                        router.push("/settings");
                        setIsUserMenuOpen(false);
                      }}
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                    >
                      <SettingsIcon size={16} /> Configurações
                    </Button>
                  )}

                  {!darkAuroraEnabled && (
                    <Button
                      onClick={() => toggleTheme()}
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start text-primary"
                    >
                      {theme === "dark" ? (
                        <Sun size={16} />
                      ) : (
                        <Moon size={16} />
                      )}{" "}
                      Alterar tema
                    </Button>
                  )}

                  <div
                    className="h-px my-1"
                    style={{ backgroundColor: "hsl(var(--border))" }}
                  ></div>

                  <PresentationToggle onAfterToggle={() => setIsUserMenuOpen(false)} />

                  <div
                    className="h-px my-1"
                    style={{ backgroundColor: "hsl(var(--border))" }}
                  ></div>

                  <Button
                    onClick={() => {
                      setIsLogoutConfirmOpen(true);
                      setIsUserMenuOpen(false);
                    }}
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-destructive"
                  >
                    <LogOut size={16} /> Sair
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Profile Modal */}
      <ProfileDialog
        open={isProfileModalOpen}
        onOpenChange={setIsProfileModalOpen}
      />

      {/* Logout Confirmation Modal */}
      <Confirm
        open={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirm={handleLogout}
        title="Confirmar Saída"
        message="Tem certeza que deseja sair do sistema? Você precisará fazer login novamente para acessar."
        confirmText="Sair"
        cancelText="Cancelar"
        variant="danger"
      />
    </>
  );
};

export default Sidebar;
