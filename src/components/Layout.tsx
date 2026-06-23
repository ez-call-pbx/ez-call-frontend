"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import Link from "next/link";
import {
  Menu,
  Maximize2,
  Minimize2,
  ArrowLeft,
  BookOpen,
  Smartphone,
} from "lucide-react";

import { Button } from "./Button";
import { SkeletonBar } from "@/modules/common/skeleton";
import { ReloadCoreIndicator } from "@/modules/common/reload-core-indicator";
import { HelpTrigger } from "@/help/help-trigger";

interface LayoutProps {
  children: React.ReactNode;
  /**
   * Título da página. Quando omitido, o Layout renderiza um `<div>` vazio
   * no slot do título — usado pelo padrão de Portal (ver `PageHeader`).
   * Quando passado, renderiza normalmente.
   */
  title?: string;
  /**
   * Ações no header. Quando omitido, o Layout renderiza um `<div>` vazio
   * no slot das ações (padrão Portal). Quando passado, renderiza normal.
   */
  actions?: React.ReactNode;
  onBack?: () => void;
  full?: boolean; // Remove padding e max-width do container
  stickyFriendly?: boolean; // Remove overflow-hidden do main para position:sticky funcionar
  isLoading?: boolean;
  skeleton?: React.ReactNode;
  /**
   * Refs para os slots do header. Quando passados, o Layout registra os
   * elementos DOM correspondentes para que `PageHeader` (via Portal) possa
   * injetar título/ações. Geralmente vêm do `LayoutSlotsProvider`.
   */
  titleSlotRef?: (el: HTMLDivElement | null) => void;
  actionsSlotRef?: (el: HTMLDivElement | null) => void;
}

const Layout: React.FC<LayoutProps> = ({
  children,
  title,
  actions,
  onBack,
  full = false,
  stickyFriendly = false,
  isLoading = false,
  skeleton,
  titleSlotRef,
  actionsSlotRef,
}) => {
  const router = useRouter();
  const pathname = usePathname();

  const mainContentRef = useRef<HTMLDivElement>(null);

  // Sidebar State
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // Mobile toggle
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("app_sidebar_collapsed") === "true";
  });
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== "undefined" && window.innerWidth >= 768,
  );

  const toggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const newState = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("app_sidebar_collapsed", String(newState));
      }
      return newState;
    });
  }, []);

  // Zen Mode State
  const [isZenMode, setIsZenMode] = useState(false);

  // SCROLL TO TOP ON NAVIGATION
  useEffect(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTop = 0;
    }
  }, [pathname]);

  // Handle window resize for responsive header
  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const handleNavigate = (e: any) => {
      router.push(e.detail);
    };
    window.addEventListener("app-navigate", handleNavigate);
    return () => window.removeEventListener("app-navigate", handleNavigate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // router is stable, no need to include in deps

  // Keyboard Shortcuts (Cmd+K, Esc, Cmd+B)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "b") {
        e.preventDefault();
        toggleSidebarCollapse();
      }
      if (e.key === "Escape") {
        setIsZenMode((prev) => (prev ? false : prev));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebarCollapse]);

  // Normalizar role para comparação

  return (
    <>
      {/* Mensagem para telas pequenas */}
      <div className="sm:hidden min-h-screen bg-secondary dark:bg-background flex flex-col items-center justify-center p-6 text-center">
        <Smartphone size={48} className="mb-4" />
        <p className="text-lg font-semibold text-foreground mb-2">
          Tela muito pequena
        </p>
        <p className="text-muted-foreground max-w-sm border border-border dark:border-border rounded-lg p-4">
          Este sistema deve ser acessado em um dispositivo com tela maior
          (computador ou tablet) para uma melhor experiência.
        </p>
      </div>
      <div
        className={`${
          full ? "h-screen" : "min-h-screen"
        } bg-background dark:bg-background font-sans flex text-base text-foreground relative ${
          stickyFriendly ? "overflow-visible" : "overflow-hidden"
        } max-sm:hidden`}
      >
        {/* Sidebar - Hidden when printing */}
        <div className={`${isZenMode ? "hidden" : "block"} no-print`}>
          <Sidebar
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            isCollapsed={isSidebarCollapsed}
            toggleCollapse={toggleSidebarCollapse}
          />
        </div>

        {/* Main Content */}
        <main
          ref={mainContentRef}
          className={`bg-[hsl(var(--main-bg))] flex-1 flex flex-col min-w-0 ${
            stickyFriendly
              ? "min-h-0 max-h-screen overflow-auto"
              : "overflow-hidden"
          } relative transition-all duration-300 ease-in-out ${
            full ? "h-screen" : ""
          } ${
            isZenMode
              ? "ml-0"
              : isSidebarCollapsed
                ? "md:ml-[80px]"
                : "md:ml-[280px]"
          }`}
        >
          {/* Header - Z-30 to sit under modals but above content - Liquid Glass Effect */}
          {!isZenMode && (
            <header
              className={`h-20 bg-card/40 dark:bg-card/30 backdrop-blur-xl border-b border-border/50 dark:border-border/30 fixed top-0 left-0 right-0 z-30 px-4 md:px-8 flex items-center justify-between transition-all duration-300 ease-in-out no-print shadow-sm`}
              style={{
                marginLeft: isDesktop
                  ? isSidebarCollapsed
                    ? "80px"
                    : "280px"
                  : "0",
              }}
            >
              <div className="flex items-center flex-shrink-0">
                <Button
                  onClick={() => setIsSidebarOpen(true)}
                  variant="ghost"
                  size="icon"
                  className="mr-4 md:hidden"
                >
                  <Menu size={24} />
                </Button>

                {onBack && (
                  <Button
                    onClick={onBack}
                    variant="ghost"
                    size="icon-sm"
                    className="mr-3 -ml-2 rounded-full"
                    title="Voltar"
                  >
                    <ArrowLeft size={20} />
                  </Button>
                )}
                {isLoading ? (
                  <SkeletonBar className="w-40 h-6" />
                ) : title !== undefined ? (
                  <h2 className="text-lg md:text-xl font-semibold text-foreground dark:text-foreground mr-4 md:mr-10 tracking-tight truncate max-w-[200px] md:max-w-xs">
                    {title}
                  </h2>
                ) : (
                  // Slot para Portal: PageHeader injeta o título aqui dentro.
                  // Mantém as mesmas classes do <h2> acima para preservar UI.
                  <div
                    ref={titleSlotRef}
                    className="text-lg md:text-xl font-semibold text-foreground dark:text-foreground mr-4 md:mr-10 tracking-tight truncate max-w-[200px] md:max-w-xs"
                  />
                )}
              </div>

              <div className="flex items-center">
                {isLoading ? (
                  <SkeletonBar className="w-40 h-10 mr-4 md:mr-10" />
                ) : actions !== undefined ? (
                  actions && (
                    <div className="mr-4 md:mr-6 flex items-center">
                      {actions}
                    </div>
                  )
                ) : (
                  // Slot para Portal: PageHeader injeta as actions aqui.
                  // Wrapper sempre presente; vazio quando view não publica actions.
                  <div
                    ref={actionsSlotRef}
                    className="mr-4 md:mr-6 flex items-center empty:hidden"
                  />
                )}

                {/* System Tray */}
                <div className="flex items-center space-x-3 pl-4 md:pl-6 border-l border-border dark:border-border">
                  <ReloadCoreIndicator />
                  {/* LISTA TELEFÔNICA — navegação interna */}
                  <Button asChild variant="ghost" size="icon">
                    <Link href="/phone-list" aria-label="Lista Telefônica">
                      <BookOpen size={18} />
                    </Link>
                  </Button>

                  <Button
                    onClick={() => setIsZenMode(true)}
                    variant="ghost"
                    size="icon"
                    aria-label="Modo Zen"
                  >
                    <Maximize2 size={18} />
                  </Button>

                  {/* HELP BUTTON — abre a Central de Ajuda contextual */}
                  <HelpTrigger className="rounded-full hover:bg-primary/10 dark:hover:bg-accent" />
                </div>
              </div>
            </header>
          )}

          {/* Zen Mode Float */}
          {isZenMode && (
            <div className="fixed top-4 right-4 z-50 flex items-center space-x-2 bg-card dark:bg-card p-2 rounded-lg shadow-popover border border-border dark:border-border animate-fadeIn no-print">
              <span className="text-xs font-bold text-muted-foreground dark:text-muted-foreground px-2">
                Modo Zen
              </span>
              <Button
                onClick={() => setIsZenMode(false)}
                variant="secondary"
                size="icon-sm"
                title="Sair do Modo Zen"
              >
                <Minimize2 size={16} />
              </Button>
            </div>
          )}

          <div
            className={`flex-1 main-content w-full ${
              full
                ? `overflow-hidden ${
                    isZenMode ? "h-screen" : "h-[calc(100vh-80px)] mt-20"
                  }`
                : stickyFriendly
                  ? `overflow-visible max-w-[1920px] mx-auto ${
                      isZenMode
                        ? "p-8 md:p-12 dark:bg-background"
                        : "pt-24 px-4 pb-4 md:px-8 md:pb-8"
                    }`
                  : `overflow-auto max-w-[1920px] mx-auto ${
                      isZenMode
                        ? "p-8 md:p-12 dark:bg-background"
                        : "pt-24 px-4 pb-4 md:px-8 md:pb-8"
                    }`
            }`}
          >
            {isLoading ? skeleton : children}
          </div>
        </main>
      </div>
    </>
  );
};

export default Layout;
