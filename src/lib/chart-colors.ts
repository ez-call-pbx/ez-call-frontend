/**
 * Paleta de cores para gráficos e elementos de dashboard.
 *
 * Padrão "cold-steel pastel" — dessaturada, fria, profissional. Baseada no
 * design do `ez-call-bi`. As cores funcionam bem em tema claro E escuro
 * sem precisar trocar (saturação baixa neutraliza o contraste de fundo).
 *
 * **Documentação canônica:** [`docs/CHART_COLORS.md`](../../docs/CHART_COLORS.md).
 * Leia antes de criar/alterar charts — tabela conceito → token + regras
 * para novos charts.
 *
 * @module lib/chart-colors
 */

export const CHART_COLORS = {
  // ─── Direção de chamadas ──────────────────────────────────────────────────
  /** Recebidas / Inbound. Também usado para SLA e métricas % positivas. */
  inbound: "#93c5fd", // steel blue pastel
  /**
   * Originadas / Outbound. Teal escurecido.
   *
   * Histórico:
   *  - até 2026-05-26: `#fde68a` (gold pastel) — invisível no tema light.
   *  - 2026-05-26 (manhã): `#eab308` (amarelo saturado) — legível mas
   *    visualmente duro/mostarda, destoava do tom cold-steel da paleta.
   *  - 2026-05-26 (atual): `#0d9488` — convenção clássica de call-center
   *    (inbound azul ↔ outbound teal). Família fria, distinta do `inbound`
   *    (#93c5fd, azul claro) e do `answered` (#6ee7b7, sage). Contraste
   *    ótimo em ambos os temas (~4:1 no light, ~6:1 no dark).
   */
  outbound: "#0d9488",
  /** Volume total agregado. Lavender. */
  total: "#c4b5fd", // lavender

  // ─── Status binário ───────────────────────────────────────────────────────
  /** Atendidas / Sucesso em linhas temporais (sage pastel). */
  answered: "#6ee7b7", // sage teal
  /**
   * @deprecated Substituído por `attention` (laranja pastel) em todos os
   * charts a partir de 2026-05-26. Vide `docs/CHART_COLORS.md`. Mantido
   * por compatibilidade.
   */
  lost: "#fca5a5", // dusty rose
  busy: "#fde68a",
  /** @deprecated Sem uso em chart algum. Mantido por compatibilidade. */
  failed: "#94a3b8",

  // ─── Infra (deprecados — sem uso em chart) ────────────────────────────────
  /** @deprecated Sem uso em chart. */
  queue: "#67e8f9", // slate cyan
  /** @deprecated Sem uso em chart. */
  ivr: "#c4b5fd",
  /** @deprecated Sem uso em chart. */
  transfer: "#f0abfc",

  // ─── Genéricos ────────────────────────────────────────────────────────────
  /** @deprecated Genérico demais — use `inbound` ou outro semântico. */
  primary: "#93c5fd",
  /** Métrica positiva (não-chart). Em chart, use `answered`. */
  success: "#6ee7b7",
  /** Atenção/alerta amarelo (StatusList). Em chart use `attention`. */
  warning: "#fde68a",
  /** Negativa (não-chart, ex.: delta KpiCard). Em chart use `attention`. */
  danger: "#fca5a5",
  /** Status "em pausa" (StatusList). Não usar em chart. */
  info: "#67e8f9",
  /** @deprecated Alias literal de `total`. Use `total`. */
  purple: "#c4b5fd",
  /** Tempo livre / Neutro em charts de jornada. */
  muted: "#94a3b8",
  /** @deprecated Sem uso em chart algum. */
  teal: "#5eead4",
  /** @deprecated Alias literal de `answered`/`success`. Use um deles. */
  emerald: "#6ee7b7",
  /** @deprecated Alias literal de `inbound`. Use `inbound`. */
  sky: "#93c5fd",

  // ─── Tokens semânticos do dashboard de qualidade ──────────────────────────
  /**
   * Métricas que pedem atenção (% Abandono, Pausa Improdutiva, Abandonadas).
   * Substitui `lost` (rosa) em todos os charts. Laranja pastel dessaturado.
   */
  attention: "#fdba74",
  /**
   * Atendidas/Sucesso em barras de volume (versão saturada). Pareada com
   * `attention` para contraste forte em charts de status binário.
   */
  answered_strong: "#43b085",
} as const;

/** 10 tons frios progressivos para pílulas, pie/donut, etc. */
export const PIE_COLORS = [
  "#93c5fd", // steel blue
  "#67e8f9", // slate cyan
  "#6ee7b7", // sage teal
  "#86efac", // mint green
  "#c4b5fd", // lavender
  "#fca5a5", // dusty rose
  "#fde68a", // pale gold
  "#f0abfc", // blush purple
  "#a5f3fc", // ice blue
  "#94a3b8", // blue-grey
] as const;
