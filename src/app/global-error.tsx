/**
 * Global Error (falha catastrófica do root layout)
 *
 * Renderizado pelo Next quando o próprio root layout/providers falham.
 * Por isso é AUTOSSUFICIENTE: renderiza <html>/<body> próprios, estilos inline
 * e SVG do headset inline com cores fixas — NÃO depende de Tailwind, do barrel
 * `@/components`, do tema (CSS vars) nem de context.
 */

"use client";

import React, { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "20px",
          padding: "24px",
          background:
            "linear-gradient(135deg, #f4f5fb 0%, #ffffff 50%, #f4f5fb 100%)",
          color: "#293056",
          fontFamily:
            "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          textAlign: "center",
        }}
      >
        {/* Headset mark inline — cores fixas da marca (light) */}
        <svg
          viewBox="0 22 174 106"
          width="120"
          height="74"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="EzCall"
        >
          <path
            fill="#16efff"
            d="M173.72,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z"
          />
          <path
            fill="#16efff"
            d="M29.39,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z"
          />
          <path
            fill="#2921c1"
            d="M164.42,79.22c-3.92-11.52-10.46-22.08-19.32-30.94-15.22-15.23-35.47-23.61-57-23.61s-41.37,8.4-56.37,23.67c-8.61,8.76-15.13,19.31-19.24,30.88h11.21c1.01,0,2,.11,2.95.33,10.61-24.66,34.17-41.63,61.45-41.63s52.06,17.18,62.21,41.54c.83-.16,1.69-.24,2.57-.24h11.54Z"
          />
          <path
            fill="#5738f9"
            fillRule="evenodd"
            d="M64.93,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z"
          />
          <path
            fill="#5738f9"
            fillRule="evenodd"
            d="M97.94,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z"
          />
          <path
            fill="#5738f9"
            fillRule="evenodd"
            d="M130.96,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z"
          />
        </svg>

        <h1 style={{ fontSize: "22px", fontWeight: 600, margin: 0 }}>
          Erro inesperado
        </h1>
        <p
          style={{
            margin: 0,
            maxWidth: "420px",
            lineHeight: 1.6,
            color: "#5b6178",
          }}
        >
          Encontramos um problema ao carregar a aplicação. Tente recarregar.
        </p>

        <button
          type="button"
          onClick={() => reset()}
          style={{
            cursor: "pointer",
            border: "none",
            borderRadius: "10px",
            padding: "12px 24px",
            fontSize: "14px",
            fontWeight: 700,
            color: "#ffffff",
            background: "#5738f9",
            boxShadow: "0 2px 8px rgba(87,56,249,0.25)",
          }}
        >
          Recarregar
        </button>
      </body>
    </html>
  );
}
