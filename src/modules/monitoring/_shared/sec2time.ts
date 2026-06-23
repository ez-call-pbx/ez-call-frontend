/**
 * sec2time
 *
 * Formata segundos em "HH:MM:SS". Espelha o helper de mesmo nome do
 * ez-call-front (`src/utils.js`).
 *
 * @module modules/monitoring/_shared/sec2time
 */

export function sec2time(seconds: number | null | undefined): string {
  const s = typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? Math.floor(seconds)
    : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(ss)}`;
}
