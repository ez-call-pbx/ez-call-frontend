/**
 * Toast Utility
 *
 * Sistema de notificações toast customizado, renderizado pelo Sonner (<Toaster />)
 * no root layout. Persiste entre navegações de página.
 * Design segue o padrão visual do sistema (ícone + título bold + mensagem).
 *
 * @module lib/toast
 */

import { toast as sonnerToast } from "sonner";
import React from "react";

export type ToastType = "success" | "error" | "warning" | "info";

/* ── Mapeamento visual por tipo ────────────────────────────── */

const TOAST_CONFIG: Record<
  ToastType,
  { bg: string; title: string; icon: string }
> = {
  success: {
    bg: "bg-emerald-600",
    title: "Sucesso!",
    icon: "CheckCircle2",
  },
  error: {
    bg: "bg-red-600",
    title: "Erro",
    icon: "XCircle",
  },
  warning: {
    bg: "bg-amber-500",
    title: "Atenção",
    icon: "AlertTriangle",
  },
  info: {
    bg: "bg-blue-600",
    title: "Atenção",
    icon: "Info",
  },
};

/* ── SVG inline dos ícones (evita import do lucide no bundle do lib) ── */

const ICONS: Record<string, string> = {
  CheckCircle2: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
  XCircle: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>`,
  AlertTriangle: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
  Info: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
  PhoneIncoming: `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 2 16 8 22 8"/><line x1="22" x2="16" y1="2" y2="8"/><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  Bell: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
};

/**
 * Exibe um toast de notificação com design customizado
 *
 * @param message - Mensagem a ser exibida no toast
 * @param type - Tipo do toast (success, error, warning, info)
 *
 * @example
 * ```tsx
 * import { toast } from '@/lib/toast';
 *
 * toast('Operação realizada com sucesso!', 'success');
 * toast('Erro ao processar requisição', 'error');
 * toast('Atenção: Sua licença expira em 3 dias', 'warning');
 * toast('Nova atualização disponível', 'info');
 * ```
 */
export const toast = (message: string, type: ToastType = "success"): void => {
  const config = TOAST_CONFIG[type] ?? TOAST_CONFIG.success;

  sonnerToast.custom(
    () =>
      React.createElement(
        "div",
        {
          className: `flex items-center p-5 rounded-xl shadow-2xl min-w-[360px] animate-fadeIn transform transition-all hover:scale-105 ${config.bg} text-white border-none`,
        },
        React.createElement("div", {
          className: "mr-4 flex-shrink-0 text-white",
          dangerouslySetInnerHTML: { __html: ICONS[config.icon] },
        }),
        React.createElement(
          "div",
          { className: "flex-1" },
          React.createElement(
            "p",
            { className: "text-base font-bold text-white" },
            config.title,
          ),
          React.createElement(
            "p",
            {
              className:
                "text-sm text-white/90 mt-0.5 font-medium leading-snug",
            },
            message,
          ),
        ),
      ),
    { duration: 4000 },
  );
};

/**
 * Dispensa (fecha) um toast persistente pelo id que foi retornado em
 * `toastCallNotification`. Usado para fechar o popup de chamada quando
 * o estado do device sair de RINGING (atendido ou desligado).
 */
export const dismissToast = (id: string | number): void => {
  sonnerToast.dismiss(id);
};

/**
 * Helpers para cada tipo de toast
 */
export const toastSuccess = (message: string): void =>
  toast(message, "success");
export const toastError = (message: string): void => toast(message, "error");
export const toastWarning = (message: string): void =>
  toast(message, "warning");
export const toastInfo = (message: string): void => toast(message, "info");

/**
 * Toast dedicado de **chamada recebida** — usado no painel do operador
 * quando o WS emite `notification-call`. Diferenças vs `toast()` genérico:
 * - Persiste até ser fechado manualmente (`duration: Infinity`)
 * - Visual de "telefone tocando" (ícone laranja em círculo)
 * - id deterministic (`call-{phoneNumber}`) — duplicatas se sobrescrevem
 * - `body` pode conter HTML (decodificado upstream pelo hook)
 *
 * Espelha o legado `Toast.callNotification` (`ez-call-front/src/lib/Toast.js`).
 */
/**
 * Toast de **aviso de jornada** — usado pelo `useBreakReminders` quando o
 * relógio bate num horário programado (entrada/café/almoço/saída).
 * Persistente, com id estável (`break-notification`) para que um aviso
 * sobrescreva o anterior — operador nunca verá 2 acumulados.
 *
 * Espelha o legado `Toast.breakNotification` (`ez-call-front/src/lib/Toast.js:263`).
 */
export const toastBreakNotification = (title: string, time: string): void => {
  sonnerToast.custom(
    (id) =>
      React.createElement(
        "div",
        {
          className:
            "flex items-stretch gap-3 p-4 rounded-xl shadow-2xl min-w-[380px] max-w-lg bg-blue-600 text-white border border-blue-700 animate-fadeIn",
        },
        React.createElement(
          "div",
          {
            className:
              "flex-shrink-0 w-10 h-10 rounded-full bg-white/20 flex items-center justify-center",
          },
          React.createElement("div", {
            className: "text-white",
            dangerouslySetInnerHTML: { __html: ICONS.Bell },
          }),
        ),
        React.createElement(
          "div",
          { className: "flex-1 min-w-0" },
          React.createElement(
            "p",
            { className: "text-base font-bold text-white" },
            title,
          ),
          React.createElement(
            "p",
            { className: "text-sm text-white/85 mt-0.5 font-mono" },
            time,
          ),
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => sonnerToast.dismiss(id),
            className:
              "flex-shrink-0 px-3 self-stretch border-l border-white/20 text-sm font-medium text-white/90 hover:text-white hover:bg-white/10 rounded-r-lg transition-colors",
          },
          "Fechar",
        ),
      ),
    {
      duration: Infinity,
      id: "break-notification",
      position: "top-right",
    },
  );
};

export const toastCallNotification = (
  phoneNumber: string,
  body: string,
): string | number => {
  return sonnerToast.custom(
    (id) =>
      React.createElement(
        "div",
        {
          className:
            "flex items-stretch gap-3 p-4 rounded-xl shadow-2xl min-w-[420px] max-w-xl bg-[#1f1f1f]/95 backdrop-blur-md border border-white/10 text-white animate-fadeIn",
        },
        // Ícone de telefone em círculo laranja
        React.createElement(
          "div",
          {
            className:
              "flex-shrink-0 w-12 h-12 rounded-full bg-orange-500 flex items-center justify-center shadow-lg",
          },
          React.createElement("div", {
            className: "text-white",
            dangerouslySetInnerHTML: { __html: ICONS.PhoneIncoming },
          }),
        ),
        // Corpo: phoneNumber em destaque + body em HTML
        React.createElement(
          "div",
          { className: "flex-1 min-w-0" },
          React.createElement(
            "p",
            { className: "text-lg font-bold text-white truncate" },
            phoneNumber || "Chamada recebida",
          ),
          React.createElement("div", {
            className: "text-sm text-white/80 mt-0.5 leading-snug",
            dangerouslySetInnerHTML: { __html: body },
          }),
        ),
        // Botão Fechar
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => sonnerToast.dismiss(id),
            className:
              "flex-shrink-0 px-3 self-stretch border-l border-white/10 text-sm font-medium text-white/80 hover:text-white hover:bg-white/5 rounded-r-lg transition-colors",
          },
          "Fechar",
        ),
      ),
    {
      duration: Infinity,
      id: `call-${phoneNumber}`,
      position: "top-right",
    },
  );
};
