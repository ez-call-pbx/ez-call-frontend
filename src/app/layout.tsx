import React from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "../styles/theme-dark-aurora.css";
import { SWRProvider } from "@/components/SWRProvider";
import { HelpProvider } from "@/help/help-provider";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { DarkAuroraProvider } from "@/providers/DarkAuroraProvider";
import { Toaster } from "sonner";
import { PresentationBanner } from "@/components/PresentationBanner";
import BootSplash from "@/components/BootSplash";
import { APP_TITLE, APP_DESCRIPTION } from "@/environments";
import { withBasePath } from "@/lib/base-path";
import { DemoBoot } from "@/components/DemoBoot";
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-inter",
});

// Ícones/manifest ficam em `public/icons/*` → servidos sob `/ezcall` em prod.
// metadata.icons/manifest NÃO recebem o basePath do Next automaticamente → 404.
const ICONS = withBasePath("/icons");

export const metadata: Metadata = {
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  icons: {
    icon: [
      { url: `${ICONS}/favicon.ico`, sizes: "any" },
      { url: `${ICONS}/favicon-16x16.png`, sizes: "16x16", type: "image/png" },
      { url: `${ICONS}/favicon-32x32.png`, sizes: "32x32", type: "image/png" },
      { url: `${ICONS}/favicon-96x96.png`, sizes: "96x96", type: "image/png" },
      { url: `${ICONS}/android-icon-192x192.png`, sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: `${ICONS}/apple-icon-57x57.png`, sizes: "57x57" },
      { url: `${ICONS}/apple-icon-60x60.png`, sizes: "60x60" },
      { url: `${ICONS}/apple-icon-72x72.png`, sizes: "72x72" },
      { url: `${ICONS}/apple-icon-76x76.png`, sizes: "76x76" },
      { url: `${ICONS}/apple-icon-114x114.png`, sizes: "114x114" },
      { url: `${ICONS}/apple-icon-120x120.png`, sizes: "120x120" },
      { url: `${ICONS}/apple-icon-144x144.png`, sizes: "144x144" },
      { url: `${ICONS}/apple-icon-152x152.png`, sizes: "152x152" },
      { url: `${ICONS}/apple-icon-180x180.png`, sizes: "180x180" },
    ],
    other: [
      { rel: "apple-touch-icon-precomposed", url: `${ICONS}/apple-icon-precomposed.png` },
    ],
  },
  manifest: `${ICONS}/manifest.json`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={inter.variable}>
      <body className={inter.className} suppressHydrationWarning>
        <DemoBoot />
        <BootSplash />
        <PresentationBanner />
        <DarkAuroraProvider>
          <ThemeProvider>
            <SWRProvider>
              <HelpProvider>{children}</HelpProvider>
            </SWRProvider>
          </ThemeProvider>
        </DarkAuroraProvider>
        <Toaster position="top-right" richColors closeButton />
        {/* Aplica tema antes do React montar para evitar flash (FOUC). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (typeof window === 'undefined') return;
                try {
                  var theme = localStorage.getItem('ezcall_theme');
                  if (!theme) {
                    // Migra chave antiga (app_user.theme) — uma vez por navegador.
                    var legacy = localStorage.getItem('app_user');
                    if (legacy) {
                      try {
                        var parsed = JSON.parse(legacy);
                        if (parsed && parsed.theme) {
                          theme = parsed.theme;
                          localStorage.setItem('ezcall_theme', theme);
                        }
                      } catch (e) {}
                    }
                  }
                  if (!theme) {
                    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
                      ? 'dark'
                      : 'light';
                  }
                  if (theme === 'dark') {
                    document.documentElement.classList.add('dark');
                  }
                  // Dark Aurora skin (independente do tema): força data-skin + .dark.
                  if (localStorage.getItem('ezcall_skin') === 'dark-aurora') {
                    document.documentElement.setAttribute('data-skin', 'dark-aurora');
                    document.documentElement.classList.add('dark');
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </body>
    </html>
  );
}
