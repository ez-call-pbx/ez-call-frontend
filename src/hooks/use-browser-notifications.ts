/**
 * useBrowserNotifications
 *
 * Wrapper sobre a Notification API nativa do browser. Expõe:
 *  - `permission` — estado atual (`default | granted | denied | unsupported`).
 *  - `requestPermission()` — solicita permissão (deve ser chamado em response
 *    a clique do user; navegadores ignoram chamadas sem gesto).
 *  - `notify(title, body, opts?)` — dispara notificação SE:
 *      a) permission === "granted"
 *      b) aba do app não está visível (`document.visibilityState === "hidden"`)
 *    Permite passar `force: true` para sempre notificar (ignora visibility).
 *  - `isSupported` — boolean, indica se o browser tem `Notification`.
 *
 * Click na notificação → traz a aba do app para o foco.
 *
 * Use em conjunto com `toast()` (Sonner) — toast cobre quando o user está
 * olhando, a notificação nativa cobre quando ele saiu do app.
 *
 * @module hooks/use-browser-notifications
 */

"use client";

import { useCallback, useEffect, useState } from "react";

export type NotificationPermissionState =
  | "default"
  | "granted"
  | "denied"
  | "unsupported";

export interface NotifyOptions {
  /**
   * Tag para deduplica (notificação com mesma tag substitui a anterior).
   *
   * ⚠️ Pegadinha Chrome+macOS: quando uma notif com a mesma tag já está no
   * Notification Center (não foi clicada/fechada), a nova é substituída
   * SILENCIOSAMENTE — sem banner nem som. Só atualiza o item dormente.
   *
   * Use tag APENAS quando dedup é o comportamento desejado (ex.: chamada
   * recebida — a 2ª chamada substitui a 1ª). Para eventos que precisam
   * banner toda vez (pausa removida, supervisor desbloqueou), NÃO passe tag.
   */
  tag?: string;
  /** Quando true, dispara mesmo se a aba estiver visível. */
  force?: boolean;
  /** URL do ícone (PNG, 192x192 recomendado). Default: favicon do app. */
  icon?: string;
  /** Callback quando a notificação é clicada. Default: foca a aba. */
  onClick?: (e: Event) => void;
  /** Auto-fechar após N ms (Notification API não fecha sozinha em alguns browsers). */
  autoCloseMs?: number;
}

// Ícone pequeno exibido junto da notificação (192x192 PNG é o tamanho
// recomendado pela spec). No macOS, o Chrome ignora esse ícone e sempre
// mostra o logo do próprio Chrome — limitação do SO/browser, sem solução
// via JS (só PWA instalada resolveria). Em Windows/Linux funciona normal.
// Asset em public/icons → sob /ezcall em prod; Notification não recebe o
// basePath do Next, então prefixa manualmente (NEXT_PUBLIC_BASE_PATH).
const DEFAULT_ICON =
  (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/icons/android-icon-192x192.png";

function readPermission(): NotificationPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission as NotificationPermissionState;
}

export function useBrowserNotifications() {
  const [permission, setPermission] = useState<NotificationPermissionState>(
    () => readPermission(),
  );

  // Reagir a mudanças de permission (ex.: user mudou nas settings do browser).
  // `permissions.query` é a forma canônica, mas nem todos os browsers expõem
  // listener confiável. Polling 5s cobre os casos sem evento.
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    let active = true;
    const tick = () => {
      if (!active) return;
      const next = readPermission();
      setPermission((prev) => (prev === next ? prev : next));
    };
    const id = window.setInterval(tick, 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const isSupported = permission !== "unsupported";

  const requestPermission = useCallback(async () => {
    if (!isSupported) return permission;
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result as NotificationPermissionState);
      return result as NotificationPermissionState;
    } catch {
      return permission;
    }
  }, [isSupported, permission]);

  const notify = useCallback(
    (title: string, body: string, opts: NotifyOptions = {}) => {
      if (!isSupported || permission !== "granted") return null;

      // Por default, só notificamos quando o user NÃO está olhando para a
      // aba. Dois sinais combinados:
      //   - `visibilityState === "hidden"` cobre "outra aba ativa" / aba
      //     minimizada / janela minimizada.
      //   - `!document.hasFocus()` cobre "user está em outro app" (janela
      //     do Chrome visível ao fundo mas sem foco do SO).
      // Sem o `hasFocus`, alt-tab para outro app não dispara notificação.
      const tabHidden = document.visibilityState === "hidden";
      const windowUnfocused = !document.hasFocus();
      if (!opts.force && !tabHidden && !windowUnfocused) return null;

      try {
        const n = new window.Notification(title, {
          body,
          tag: opts.tag,
          icon: opts.icon ?? DEFAULT_ICON,
        });

        n.onclick = (e) => {
          // Default: traz a aba pra frente e fecha a notificação.
          try {
            window.focus();
          } catch {
            /* alguns browsers bloqueiam focus de noti */
          }
          n.close();
          opts.onClick?.(e);
        };

        if (opts.autoCloseMs && opts.autoCloseMs > 0) {
          window.setTimeout(() => {
            try {
              n.close();
            } catch {
              /* idem */
            }
          }, opts.autoCloseMs);
        }

        return n;
      } catch {
        return null;
      }
    },
    [isSupported, permission],
  );

  return {
    permission,
    isSupported,
    requestPermission,
    notify,
  };
}
