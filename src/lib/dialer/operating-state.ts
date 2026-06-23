/**
 * Situação operacional da campanha do discador (derivada, read-only).
 *
 * Espelha o gate temporal do dialer (`ez-call-dialer/src/services/scheduleWindow.js`):
 * VIGÊNCIA (`starts_at`/`ends_at`, dia-calendário inclusivo) × HORÁRIO (`settings.schedule`:
 * dias-da-semana + janela mesmo-dia). Só faz sentido quando `status === "ACTIVE"` — para os
 * demais status o badge de status já cobre.
 *
 * ⚠️ Calcula SEMPRE no fuso da operação (America/Sao_Paulo) via `Intl`, NUNCA no fuso do
 * browser — para casar exatamente com a decisão do dialer (que usa `moment().tz(TIMEZONE)`).
 * Um admin em outro fuso vê a situação real da OPERAÇÃO, não a do relógio dele.
 *
 * @module lib/dialer/operating-state
 */
import { formatDateOnlyPtBR } from "@/lib/formatters";
import type { Campaign } from "@/types/dialer";

export const OPERATION_TZ = "America/Sao_Paulo";

export type OperatingState =
  | "OPERATING" // vigência OK + horário OK → discando
  | "WAITING_SCHEDULE" // vigência OK, fora da janela de horário
  | "WAITING_START" // antes de starts_at
  | "EXPIRED"; // depois de ends_at

export type OperatingTone = "success" | "warning" | "info" | "neutral";

export interface OperatingStateResult {
  state: OperatingState;
  label: string;
  tone: OperatingTone;
  /** Microcopy "próxima janela" (ex.: "Volta seg 08:00"). null quando não se aplica. */
  hint: string | null;
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const DAY_PT: Record<string, string> = {
  Sunday: "Dom",
  Monday: "Seg",
  Tuesday: "Ter",
  Wednesday: "Qua",
  Thursday: "Qui",
  Friday: "Sex",
  Saturday: "Sáb",
};

/**
 * Componentes wall-clock de `now` no fuso da operação (sem dep externa, via Intl):
 * data "YYYY-MM-DD", nome do dia em inglês (casa com `schedule.days`) e "HH:mm" 24h.
 */
function nowInOperationTz(now: Date): {
  date: string;
  weekday: string;
  hhmm: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: OPERATION_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  let hh = get("hour");
  if (hh === "24") hh = "00"; // Intl pode devolver "24" à meia-noite
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: get("weekday"),
    hhmm: `${hh}:${get("minute")}`,
  };
}

/** "YYYY-MM-DD HH:MM:SS" → "YYYY-MM-DD" (wall-clock literal, sem conversão — igual ao dialer). */
function dateStr(v: string | null | undefined): string | null {
  return v ? v.slice(0, 10) : null;
}

/** Próxima ocorrência da janela de horário (a partir de agora), para a microcopy. */
function nextScheduleHint(
  days: string[],
  start: string,
  weekday: string,
  hhmm: string,
): string {
  const todayIdx = DAY_NAMES.indexOf(weekday);
  const has = (i: number) => days.includes(DAY_NAMES[i]);
  if (todayIdx >= 0 && has(todayIdx) && hhmm < start)
    return `Volta hoje às ${start}`;
  for (let n = 1; n <= 7; n++) {
    const i = (todayIdx + n) % 7;
    if (has(i)) return `Volta ${DAY_PT[DAY_NAMES[i]]} às ${start}`;
  }
  return `Volta às ${start}`;
}

/**
 * Situação operacional derivada da campanha ACTIVE. Chame só quando `status === "ACTIVE"`.
 * `now` injetável para testes/reatividade (default = agora).
 */
export function campaignOperatingState(
  campaign: Campaign,
  now: Date = new Date(),
): OperatingStateResult {
  const { date: today, weekday, hhmm } = nowInOperationTz(now);
  const s = dateStr(campaign.starts_at);
  const e = dateStr(campaign.ends_at);

  // 1) Vigência (dia-calendário inclusivo).
  if (s && today < s) {
    return {
      state: "WAITING_START",
      label: "Aguardando início",
      tone: "info",
      hint: campaign.starts_at
        ? `Começa em ${formatDateOnlyPtBR(s)}`
        : null,
    };
  }
  if (e && today > e) {
    return {
      state: "EXPIRED",
      label: "Vigência encerrada",
      tone: "neutral",
      hint: campaign.ends_at
        ? `Encerrou em ${formatDateOnlyPtBR(e)} — estenda ou arquive`
        : null,
    };
  }

  // 2) Horário (dayparting). schedule null/disabled → sem restrição.
  const sch = campaign.settings?.schedule;
  if (sch && sch.enabled) {
    const days = Array.isArray(sch.days) ? sch.days : [];
    const inWindow =
      typeof sch.start === "string" &&
      typeof sch.end === "string" &&
      hhmm >= sch.start &&
      hhmm < sch.end;
    const inDay = days.includes(weekday);
    if (!(days.length && inDay && inWindow)) {
      return {
        state: "WAITING_SCHEDULE",
        label: "Aguardando horário",
        tone: "warning",
        hint: days.length
          ? nextScheduleHint(days, sch.start, weekday, hhmm)
          : null,
      };
    }
  }

  // 3) Dentro de tudo → operando.
  return {
    state: "OPERATING",
    label: "Em operação",
    tone: "success",
    hint: "Discando",
  };
}

/** Ordem de exibição Seg→Dom (segunda primeiro, padrão BR). */
const WEEK_ORDER = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** Humaniza a lista de dias colapsando sequências contíguas: ["Mon".."Fri"] → "Seg–Sex". */
export function humanizeDays(days: string[]): string {
  const set = new Set(days);
  const idxs = WEEK_ORDER.map((d, i) => (set.has(d) ? i : -1)).filter(
    (i) => i >= 0,
  );
  if (!idxs.length) return "—";
  if (idxs.length === 7) return "Todos os dias";
  const runs: Array<[number, number]> = [];
  let start = idxs[0];
  let prev = idxs[0];
  for (let k = 1; k < idxs.length; k++) {
    const i = idxs[k];
    if (i === prev + 1) {
      prev = i;
    } else {
      runs.push([start, prev]);
      start = i;
      prev = i;
    }
  }
  runs.push([start, prev]);
  return runs
    .map(([a, b]) =>
      a === b
        ? DAY_PT[WEEK_ORDER[a]]
        : `${DAY_PT[WEEK_ORDER[a]]}–${DAY_PT[WEEK_ORDER[b]]}`,
    )
    .join(", ");
}
