/**
 * EzCallLogo
 *
 * Logo oficial do EzCall em SVG (retangular horizontal, proporção ~4.83:1).
 * Cores parametrizadas por CSS variables (`--logo-purple`, `--logo-blue`,
 * `--logo-cyan`) — definidas em `app/globals.css` para light/dark. O texto
 * usa `currentColor`, então a cor é controlada pelo wrapper.
 *
 * Exporta também `EzCallLogoMark` (named) — apenas a parte gráfica do
 * headset, usada no Sidebar colapsado.
 *
 * @module components/EzCallLogo
 */

import type { CSSProperties } from "react";

interface EzCallLogoProps {
  className?: string;
  title?: string;
  style?: CSSProperties;
}

/**
 * Apenas o "mark" do logo (barras + arco + 3 círculos), sem o texto "ez.Call".
 * ViewBox cropado para a região do ícone — proporção ~1.6:1.
 */
export function EzCallLogoMark({
  className,
  title = "EzCall",
  style,
}: EzCallLogoProps) {
  return (
    <svg
      viewBox="0 22 174 106"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      role="img"
      aria-label={title}
      preserveAspectRatio="xMidYMid meet"
    >
      <title>{title}</title>

      {/* Barras laterais */}
      <path fill="var(--logo-cyan)" d="M173.72,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z" />
      <path fill="var(--logo-cyan)" d="M29.39,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z" />

      {/* Arco */}
      <path fill="var(--logo-blue)" d="M164.42,79.22c-3.92-11.52-10.46-22.08-19.32-30.94-15.22-15.23-35.47-23.61-57-23.61s-41.37,8.4-56.37,23.67c-8.61,8.76-15.13,19.31-19.24,30.88h11.21c1.01,0,2,.11,2.95.33,10.61-24.66,34.17-41.63,61.45-41.63s52.06,17.18,62.21,41.54c.83-.16,1.69-.24,2.57-.24h11.54Z" />

      {/* 3 círculos */}
      <path fill="var(--logo-purple)" fillRule="evenodd" d="M64.93,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z" />
      <path fill="var(--logo-purple)" fillRule="evenodd" d="M97.94,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z" />
      <path fill="var(--logo-purple)" fillRule="evenodd" d="M130.96,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z" />
    </svg>
  );
}

export default function EzCallLogo({
  className,
  title = "EzCall",
  style,
}: EzCallLogoProps) {
  return (
    <svg
      viewBox="0 0 617.79 127.91"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      role="img"
      aria-label={title}
      preserveAspectRatio="xMidYMid meet"
    >
      <title>{title}</title>

      {/* Texto "ez.Call" — currentColor segue o tema */}
      <g className="ezlogo-textgroup">
        <path className="ezlogo-text" fill="currentColor" d="M418.07,111.74c5.75,0,10.88-1.49,15.4-4.47,4.52-2.98,7.75-7.19,9.7-12.63l10.78,2.93c-2.26,7.5-6.72,13.55-13.4,18.17-6.57,4.62-14.07,6.93-22.48,6.93-10.99,0-20.33-3.7-28.03-11.09s-11.55-16.99-11.55-28.8,3.85-21.25,11.55-28.64c7.7-7.49,17.04-11.24,28.03-11.24,8.42,0,15.91,2.31,22.48,6.93,6.57,4.52,11.09,10.63,13.55,18.33l-11.24,3.39c-1.85-5.75-5.03-10.16-9.55-13.24-4.42-3.08-9.5-4.62-15.25-4.62-7.9,0-14.58,2.72-20.02,8.16-5.44,5.44-8.16,12.42-8.16,20.94s2.67,15.6,8.01,20.94c5.44,5.34,12.17,8.01,20.17,8.01Z" />
        <path className="ezlogo-text" fill="currentColor" d="M495.11,42.9c9.65,0,17.3,2.52,22.95,7.55,5.65,4.93,8.47,11.91,8.47,20.94v49.28h-11.4v-11.55c-6.78,9.04-16.27,13.55-28.49,13.55-8.32,0-14.99-2.16-20.02-6.47-5.03-4.31-7.55-9.91-7.55-16.79s2.67-12.78,8.01-17.09c5.34-4.42,12.83-6.62,22.48-6.62h25.56v-3.54c0-5.85-1.74-10.47-5.24-13.86-3.49-3.39-8.21-5.08-14.17-5.08s-10.52,1.39-14.32,4.16c-3.8,2.67-6.11,6.36-6.93,11.09l-11.24-2.46c1.23-6.88,4.77-12.42,10.63-16.63,5.85-4.31,12.94-6.47,21.25-6.47ZM488.33,112.97c7.49,0,13.81-2.31,18.94-6.93,5.24-4.62,7.85-10.32,7.85-17.09v-4h-25.72c-6.06,0-10.78,1.33-14.17,4-3.28,2.57-4.93,6.01-4.93,10.32,0,4,1.64,7.29,4.93,9.86,3.29,2.57,7.65,3.85,13.09,3.85Z" />
        <path className="ezlogo-text" fill="currentColor" d="M552.38,2.09v99.18c0,3.08.98,5.54,2.93,7.39,1.95,1.85,4.57,2.77,7.85,2.77,2.98,0,6.01-.82,9.09-2.46l2.46,9.86c-4.41,2.57-8.88,3.85-13.4,3.85-6.26,0-11.29-1.9-15.09-5.7-3.7-3.8-5.54-8.83-5.54-15.09V2.09h11.7Z" />
        <path className="ezlogo-text" fill="currentColor" d="M592.66,2.09v99.18c0,3.08.97,5.54,2.93,7.39,1.95,1.85,4.57,2.77,7.85,2.77,2.98,0,6.01-.82,9.09-2.46l2.46,9.86c-4.41,2.57-8.88,3.85-13.4,3.85-6.26,0-11.29-1.9-15.09-5.7-3.7-3.8-5.54-8.83-5.54-15.09V2.09h11.7Z" />
        <path className="ezlogo-text" fill="currentColor" d="M272.13,81.15l-49.13,11.84c4.45,10.1,13.49,14.75,22.43,12.59,4.78-1.15,10.47-3.07,14.03-9.64,1.49-2.75,4.33-4.49,7.45-4.58,6.85-.19,11.28,7.22,7.82,13.13-5.28,9.05-14.15,14.96-25.31,17.65-20.68,4.98-41.32-6.64-46.87-29.67-5.55-23.02,7.5-42.92,28.47-47.98,19.5-4.7,40.01,6.34,46.11,28.45.88,3.65-1.36,7.31-5.01,8.19M220.3,79.21l35.34-8.52c-4.76-8.78-12.78-11.19-20.56-9.32-7.33,1.77-14.63,8.18-14.79,17.84" />
        <path className="ezlogo-text" fill="currentColor" d="M335.58,121.02h-58.68v-6.19c0-4.37,1.59-8.59,4.48-11.87l35.95-40.91h-31.22c-4.5,0-8.15-3.65-8.15-8.14s3.65-8.15,8.15-8.15h55.81v7.74c0,3.57-1.3,7.01-3.67,9.68l-36.76,41.56h34.09c4.5,0,8.14,3.65,8.14,8.15s-3.65,8.15-8.14,8.15" />
      </g>

      {/* Dot do "." */}
      <path className="ezlogo-dot ezlogo-period" fill="var(--logo-purple)" d="M366.06,112.82c0,4.55-3.68,8.23-8.23,8.23s-8.23-3.68-8.23-8.23,3.68-8.23,8.23-8.23,8.23,3.69,8.23,8.23Z" />

      {/* Barras laterais */}
      <path className="ezlogo-bar ezlogo-bar--r" fill="var(--logo-cyan)" d="M173.72,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z" />
      <path className="ezlogo-bar ezlogo-bar--l" fill="var(--logo-cyan)" d="M29.39,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z" />

      {/* Arco */}
      <path className="ezlogo-arc" fill="var(--logo-blue)" d="M164.42,79.22c-3.92-11.52-10.46-22.08-19.32-30.94-15.22-15.23-35.47-23.61-57-23.61s-41.37,8.4-56.37,23.67c-8.61,8.76-15.13,19.31-19.24,30.88h11.21c1.01,0,2,.11,2.95.33,10.61-24.66,34.17-41.63,61.45-41.63s52.06,17.18,62.21,41.54c.83-.16,1.69-.24,2.57-.24h11.54Z" />

      {/* 3 círculos */}
      <path className="ezlogo-dot ezlogo-dot--1" fill="var(--logo-purple)" fillRule="evenodd" d="M64.93,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z" />
      <path className="ezlogo-dot ezlogo-dot--2" fill="var(--logo-purple)" fillRule="evenodd" d="M97.94,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z" />
      <path className="ezlogo-dot ezlogo-dot--3" fill="var(--logo-purple)" fillRule="evenodd" d="M130.96,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z" />
    </svg>
  );
}
