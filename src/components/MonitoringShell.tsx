/**
 * MonitoringShell
 *
 * Shell de layout para as rotas /monitoring/*. Top-bar sticky full-width
 * com 3 zonas (grid 1fr/auto/1fr). A barra é UNIFICADA: os painéis
 * projetam (via portal) status/título/última-atualização no slot esquerdo
 * e os controles (KPI toggle, fullscreen, opções) no slot direito — ver
 * modules/monitoring/_shared/monitoring-header-slot e panel-header.
 *
 * Respeita o banner do Modo Apresentação (mounted em app/layout.tsx) via
 * o padding-top que o próprio banner aplica em document.body.
 *
 * @module components/MonitoringShell
 */

"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronDown, Sun, Moon, LogOut, User } from "lucide-react";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { useTheme } from "@/providers/ThemeProvider";
import { useDarkAurora } from "@/providers/DarkAuroraProvider";
import { Avatar } from "@/components/Avatar";
import EzCallLogo from "@/components/EzCallLogo";
import { PresentationToggle } from "@/components/PresentationToggle";
import { ProfileDialog } from "@/modules/profile";
import { LiveTickProvider } from "@/modules/monitoring/_shared/live-timer-context";
import {
  MonitoringHeaderSlotsProvider,
  useMonitoringHeaderSlots,
} from "@/modules/monitoring/_shared/monitoring-header-slot";

type MenuItem =
  | {
      kind: "link";
      title: string;
      href: string;
      activeMatch: string;
      adminOnly?: boolean;
    }
  | { kind: "separator" };

const MENU: MenuItem[] = [
  {
    kind: "link",
    title: "Dashboard",
    href: "/monitoring",
    activeMatch: "/monitoring",
  },
  { kind: "separator" },
  {
    kind: "link",
    title: "Agentes",
    href: "/monitoring/agents",
    activeMatch: "/monitoring/agents",
  },
  {
    kind: "link",
    title: "Filas",
    href: "/monitoring/queues",
    activeMatch: "/monitoring/queues",
  },
  {
    kind: "link",
    title: "Ramais",
    href: "/monitoring/extensions",
    activeMatch: "/monitoring/extensions",
  },
];

export function MonitoringShell({ children }: { children: React.ReactNode }) {
  return (
    <MonitoringHeaderSlotsProvider>
      <MonitoringShellChrome>{children}</MonitoringShellChrome>
    </MonitoringHeaderSlotsProvider>
  );
}

function MonitoringShellChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { user, logout } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();
  // Skin Dark Aurora força o tema escuro → esconde o toggle de tema.
  const { enabled: darkAuroraEnabled } = useDarkAurora();
  const { registerLeft, registerRight } = useMonitoringHeaderSlots();

  const isAdmin = user?.role === "ADMIN";
  const items = useMemo(
    () => MENU.filter((m) => m.kind !== "link" || !m.adminOnly || isAdmin),
    [isAdmin],
  );

  const activeItem = useMemo(() => {
    const links = items.filter(
      (m): m is Extract<MenuItem, { kind: "link" }> => m.kind === "link",
    );
    let best: (typeof links)[number] | undefined;
    for (const item of links) {
      if (
        pathname === item.activeMatch ||
        pathname.startsWith(item.activeMatch + "/")
      ) {
        if (!best || item.activeMatch.length > best.activeMatch.length) {
          best = item;
        }
      }
    }
    return best ?? links[0];
  }, [items, pathname]);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setUserOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card">
        <div className="h-14 px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Esquerda: voltar + logo + slot do painel */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition"
              aria-label="Voltar ao painel admin"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              aria-label="EzCall — voltar"
              className="flex items-center gap-1 flex-shrink-0"
            >
              <EzCallLogo className="w-24 h-auto" />
            </Link>
            <div ref={registerLeft} className="flex items-center min-w-0" />
          </div>

          {/* Centro: dropdown trocador de painel */}
          <div ref={dropdownRef} className="relative flex justify-center">
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/70 text-sm font-medium text-foreground transition"
              aria-haspopup="menu"
              aria-expanded={dropdownOpen}
            >
              {activeItem?.title ?? "Monitoramento"}
              <ChevronDown className="w-4 h-4" />
            </button>
            {dropdownOpen && (
              <div
                role="menu"
                className="absolute top-full mt-2 w-56 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
              >
                {items.map((item, idx) =>
                  item.kind === "separator" ? (
                    <div key={`sep-${idx}`} className="h-px bg-border my-1" />
                  ) : (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDropdownOpen(false)}
                      className={`block px-3 py-2 text-sm transition ${
                        pathname === item.activeMatch
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      {item.title}
                    </Link>
                  ),
                )}
              </div>
            )}
          </div>

          {/* Direita: slot do painel + user */}
          <div className="flex items-center justify-end gap-2 min-w-0">
            <div ref={registerRight} className="flex items-center gap-2" />

            <div ref={userRef} className="relative flex-shrink-0">
              <button
                type="button"
                onClick={() => setUserOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted transition"
                aria-haspopup="menu"
                aria-expanded={userOpen}
              >
                <Avatar size="sm" alt={user?.name ?? "?"} />
                <span className="text-sm font-medium text-foreground hidden md:inline">
                  {user?.name ?? "Usuário"}
                </span>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
              {userOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setUserOpen(false);
                      setProfileOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition"
                  >
                    <User className="w-4 h-4" />
                    Minha conta
                  </button>

                  {!darkAuroraEnabled && (
                    <button
                      type="button"
                      onClick={() => toggleTheme()}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition"
                    >
                      {theme === "dark" ? (
                        <Sun className="w-4 h-4" />
                      ) : (
                        <Moon className="w-4 h-4" />
                      )}
                      Alterar tema
                    </button>
                  )}

                  <div className="h-px bg-border" />

                  <PresentationToggle
                    onAfterToggle={() => setUserOpen(false)}
                  />

                  <div className="h-px bg-border" />

                  <button
                    type="button"
                    onClick={() => {
                      setUserOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-muted transition"
                  >
                    <LogOut className="w-4 h-4" />
                    Sair
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <LiveTickProvider>
        <main className="flex-1 w-full bg-[hsl(var(--main-bg))]">{children}</main>
      </LiveTickProvider>

      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </div>
  );
}
