/**
 * BASE_URL — Endpoint base do backend EzCall.
 *
 * O backend manda os headers CORS corretos (`Access-Control-Allow-Origin`,
 * `Allow-Credentials`, etc.) tanto no preflight OPTIONS quanto nas respostas
 * reais, então o browser pode chamar cross-origin direto sem precisar de
 * proxy. Em dev, NEXT_PUBLIC_BACKEND_URL deve apontar para o host:porta do
 * backend (ex.: `http://localhost:88/ezcall/api`).
 *
 * Em produção, configure o reverse proxy para servir frontend + backend
 * sob o mesmo origin para simplicidade (e setar NEXT_PUBLIC_BACKEND_URL
 * para o path relativo `/ezcall/api`).
 */
export const BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:88/ezcall/api";

export const WS_SERVER_URL =
  process.env.NEXT_PUBLIC_SERVER_WS_URL ||
  "ws://localhost:88/ezcall/ws/ez-call-server-ws";

export const WS_AGENT_URL =
  process.env.NEXT_PUBLIC_AGENT_WS_URL ||
  "ws://localhost:88/ezcall/ws/ez-call-agent-ws";

// Legacy alias kept for api/config.ts compatibility
export const CLIENT_API_BASE = BASE_URL;

export const IS_DEV = process.env.NODE_ENV === "development";

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "EzCall";

export const APP_TITLE = `${APP_NAME} | Plataforma de Atendimento`;

export const APP_DESCRIPTION =
  process.env.NEXT_PUBLIC_APP_DESCRIPTION ??
  "EzCall é uma plataforma de atendimento e comunicação.";

export const EMAIL_SUPPORT =
  process.env.NEXT_PUBLIC_EMAIL_SUPPORT ?? "support@ezsoft.com.br";
