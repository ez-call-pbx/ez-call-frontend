/**
 * Presentation Mode — Factory do Painel do Operador
 *
 * Operador demo + dados sintéticos coerentes de todas as seções do
 * `/operator/dashboard`. Determinístico: `BASE_NOW` capturado no import +
 * PRNG seedado por seção (contagens não tremem entre polls SWR de 20-30s).
 * Reusa as fixtures canônicas (`_canonical.ts`) e as campanhas que o
 * `handlers/dialer.ts` inventa, para o operador "fechar" com o admin.
 *
 * @module lib/presentation/factories/operator
 */

import type { AgentUser } from "@/types/auth";
import type { OperatorLastCallsRaw, OperatorLastEvent } from "@/types/operator";
import type {
  OperatorTodayCall,
  DialerAgentCall,
  DialerAgentScheduledCall,
  PendingTabulation,
  TabulationField,
  TabulationDisposition,
  TabulationFormResponse,
  CallbackTabulationFormResponse,
  TabulationHistoryResponse,
} from "@/types/dialer";
import { CANONICAL_PEOPLE, CANONICAL_PROJECTS } from "./_canonical";
import { makeRng, makePhoneBR, makeName, pick, intBetween } from "./common";
import { formatProtocol } from "@/lib/formatters";

const BASE_NOW = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;

/** Início do dia de hoje (00:00 local) em ms — base para os buckets horários. */
function startOfTodayMs(): number {
  const d = new Date(BASE_NOW);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Formata um instante (ms) como `YYYY-MM-DD HH:mm:ss` em HORA LOCAL — o formato
 * que o backend devolve e que os componentes split-based (`last-events` via
 * `formatDateTimePtBR`, `tabulation-history` via `formatWhen`) esperam. NÃO usar
 * `toISOString()` aqui: ele converte para UTC + sufixo `T…Z`, que esses
 * formatadores (sem `new Date`) exibiriam deslocado/quebrado.
 */
function localDateTime(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// ── Operador demo ─────────────────────────────────────────────────────────────
export const DEMO_OPERATOR_EXTENSION = CANONICAL_PEOPLE[0].extension; // "1001"

export function buildDemoAgentUser(): AgentUser {
  const person = CANONICAL_PEOPLE[0];
  const project = CANONICAL_PROJECTS[0];
  return {
    id: "demo-agent",
    name: person.name,
    extension: person.extension,
    project: { id: project.id, name: project.name },
    project_id: project.id,
    shift: "INTEGRAL",
    logintime: 3 * 60 * 60,
    device_state: "NOT_INUSE",
    breaks: {
      entry_time: "08:00:00",
      break1_time: "10:00:00",
      lunch_time: "12:00:00",
      break2_time: "15:00:00",
      exit_time: "18:00:00",
    },
  };
}

// ── Campanhas (espelham handlers/dialer.ts; subset visto pelo operador) ─────────
export const OP_CAMPAIGNS: ReadonlyArray<{ id: number; name: string }> = [
  { id: 1, name: "Cobrança — Cartão de Crédito" },
  { id: 2, name: "Pesquisa de Satisfação (URA)" },
  { id: 3, name: "Renovação — Seguro Auto" },
];

// ── Resumo do dia (last-calls) ──────────────────────────────────────────────
export function buildLastCallsRaw(): OperatorLastCallsRaw {
  const rng = makeRng(1001);
  const start = startOfTodayMs();
  const raw: OperatorLastCallsRaw = {};
  for (let h = 8; h <= 17; h++) {
    const ts = String(Math.floor((start + h * HOUR) / 1000));
    const inTotal = intBetween(rng, 2, 9);
    const inAns = intBetween(rng, 1, inTotal);
    const outTotal = intBetween(rng, 1, 6);
    const outAns = intBetween(rng, 0, outTotal);
    const qTotal = intBetween(rng, 0, 4);
    const qAns = intBetween(rng, 0, qTotal);
    raw[ts] = {
      INCOMING: {
        total_calls: inTotal,
        total_answered_calls: inAns,
        total_no_answered_calls: inTotal - inAns,
        sum_billsec: inAns * intBetween(rng, 40, 180),
        sum_duration: inTotal * intBetween(rng, 50, 200),
      },
      OUTGOING: {
        total_calls: outTotal,
        total_answered_calls: outAns,
        total_no_answered_calls: outTotal - outAns,
        sum_billsec: outAns * intBetween(rng, 30, 150),
        sum_duration: outTotal * intBetween(rng, 40, 170),
      },
      ANSWEREDINQUEUE: {
        total_calls: qTotal,
        total_answered_calls: qAns,
        total_no_answered_calls: qTotal - qAns,
        sum_billsec: qAns * intBetween(rng, 60, 240),
        sum_duration: qTotal * intBetween(rng, 70, 260),
      },
    };
  }
  return raw;
}

// ── Últimos eventos (login + pausas) ────────────────────────────────────────
export function buildLastEvents(): OperatorLastEvent[] {
  const start = startOfTodayMs();
  const iso = (ms: number) => localDateTime(ms);
  const ext = DEMO_OPERATOR_EXTENSION;
  return [
    {
      id: 1, extension: ext, agent_id: "demo-agent", alias: "LOGIN", type: "PRODUTIVO",
      pause_id: 0, start: iso(start + 8 * HOUR), end: null, duration: null,
      status: "ABERTO", validated: 1, parent_id: null, project_id: 1,
    },
    {
      id: 2, extension: ext, agent_id: "demo-agent", alias: "PAUSA", type: "IMPRODUTIVO",
      pause_id: 2, start: iso(start + 10 * HOUR), end: iso(start + 10 * HOUR + 12 * MIN),
      duration: 12 * 60, status: "FECHADO", validated: 1, parent_id: 1, project_id: 1,
    },
    {
      id: 3, extension: ext, agent_id: "demo-agent", alias: "PAUSA", type: "PRODUTIVO",
      pause_id: 1, start: iso(start + 12 * HOUR), end: iso(start + 13 * HOUR),
      duration: 60 * 60, status: "FECHADO", validated: 1, parent_id: 1, project_id: 1,
    },
  ];
}

// ── Lista de pausas disponíveis ─────────────────────────────────────────────
export interface DemoPauseOption {
  id: number;
  name: string;
  description?: string;
  isProductive?: boolean;
}

export function buildPauseList(): DemoPauseOption[] {
  return [
    { id: 1, name: "Almoço", description: "Intervalo de refeição", isProductive: false },
    { id: 2, name: "Banheiro", description: "Pausa rápida", isProductive: false },
    { id: 3, name: "Reunião", description: "Reunião de equipe", isProductive: true },
    { id: 4, name: "Treinamento", description: "Capacitação", isProductive: true },
    { id: 5, name: "Feedback", description: "Feedback com supervisor", isProductive: true },
  ];
}

// ── Lista telefônica ────────────────────────────────────────────────────────
export interface DemoPhoneContact {
  name: string;
  extension: string;
  phone: string;
}

export function buildPhoneContacts(): DemoPhoneContact[] {
  const rng = makeRng(2002);
  return CANONICAL_PEOPLE.slice(0, 14).map((p) => ({
    name: p.name,
    extension: p.extension,
    phone: makePhoneBR(rng),
  }));
}

// ── Desfechos (dispositions) — espelham handlers/dialer.ts ──────────────────
const DISPOSITION_DEFS: ReadonlyArray<{
  name: string; is_success: boolean; is_final: boolean;
  requires_callback: boolean; blocks_lead: boolean; blocks_phone: boolean;
}> = [
  { name: "Contato realizado com sucesso", is_success: true, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: false },
  { name: "Agendar retorno", is_success: false, is_final: false, requires_callback: true, blocks_lead: false, blocks_phone: false },
  { name: "Não atende", is_success: false, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: false },
  { name: "Caixa postal", is_success: false, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: false },
  { name: "Sem interesse", is_success: false, is_final: true, requires_callback: false, blocks_lead: false, blocks_phone: false },
];

function dispositionsFor(campaignId: number): TabulationDisposition[] {
  return DISPOSITION_DEFS.map((d, i) => ({
    id: campaignId * 100 + i + 1,
    name: d.name,
    is_success: d.is_success,
    is_final: d.is_final,
    requires_callback: d.requires_callback,
    blocks_lead: d.blocks_lead,
    blocks_phone: d.blocks_phone,
  }));
}

// ── Tentativas do dia (fonte única p/ today/my-calls/pending/forms/history) ──
interface DemoAttempt {
  attempt_id: number; campaign_id: number; campaign_name: string;
  lead_id: number; lead_name: string; phone: string; document: string; email: string;
  answered_at: string; talk_seconds: number; needs_tabulation: boolean;
  disposition_id: number | null; disposition_name: string | null; minutes_ago: number;
}

let _attempts: DemoAttempt[] | null = null;

function demoAttempts(): DemoAttempt[] {
  if (_attempts) return _attempts;
  const rng = makeRng(3003);
  const list: DemoAttempt[] = [];
  for (let i = 0; i < 12; i++) {
    const campaign = OP_CAMPAIGNS[i % OP_CAMPAIGNS.length];
    const name = makeName(rng);
    const minutesAgo = (i + 1) * 17;
    // Modo apresentação inicia o operador DESTRAVADO: zero tabulações pendentes
    // (pendência trava o agente em "só pode tabular" → desabilita pausa/logout).
    // Todos os attempts ficam tabulados (com desfecho) → histórico rico, sem lock.
    const pending = false;
    const disp = pending ? null : DISPOSITION_DEFS[i % DISPOSITION_DEFS.length];
    list.push({
      attempt_id: 5000 + i,
      campaign_id: campaign.id,
      campaign_name: campaign.name,
      lead_id: 9000 + i,
      lead_name: name,
      phone: makePhoneBR(rng),
      document: `${intBetween(rng, 100, 999)}.${intBetween(rng, 100, 999)}.${intBetween(rng, 100, 999)}-${intBetween(rng, 10, 99)}`,
      email: `${name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, ".")}@cliente.com.br`,
      answered_at: new Date(BASE_NOW - minutesAgo * MIN).toISOString(),
      talk_seconds: intBetween(rng, 25, 240),
      needs_tabulation: pending,
      disposition_id: disp ? campaign.id * 100 + (i % DISPOSITION_DEFS.length) + 1 : null,
      disposition_name: disp ? disp.name : null,
      minutes_ago: minutesAgo,
    });
  }
  _attempts = list;
  return list;
}

const attemptById = (id: number) => demoAttempts().find((a) => a.attempt_id === id) ?? null;

// ── calls/today (chamadas do dia: discador + manuais) ───────────────────────
export function buildTodayCalls(): OperatorTodayCall[] {
  const rng = makeRng(4004);
  const dialerCalls: OperatorTodayCall[] = demoAttempts().map((a) => ({
    id: `demo-${a.attempt_id}`,
    type: "OUTGOING",
    direction: "out",
    calldate: a.answered_at,
    peer_number: a.phone,
    duration: a.talk_seconds + intBetween(rng, 5, 20),
    billsec: a.talk_seconds,
    disposition: a.talk_seconds > 0 ? "ANSWERED" : "NO ANSWER",
    from_dialer: true,
    campaign_name: a.campaign_name,
    lead_name: a.lead_name,
    attempt_id: a.attempt_id,
    needs_tabulation: a.needs_tabulation,
    recording_file_id: `demo-rec-${a.attempt_id}`,
  }));
  const manual: OperatorTodayCall[] = Array.from({ length: 6 }, (_, i) => {
    const inbound = i % 2 === 0;
    const billsec = intBetween(rng, 0, 180);
    return {
      id: `demo-m-${i}`,
      type: inbound ? "INCOMING" : "OUTGOING",
      direction: inbound ? "in" : "out",
      calldate: new Date(BASE_NOW - (i + 1) * 23 * MIN).toISOString(),
      peer_number: makePhoneBR(rng),
      duration: billsec + intBetween(rng, 3, 15),
      billsec,
      disposition: billsec > 0 ? "ANSWERED" : "NO ANSWER",
      from_dialer: false,
      campaign_name: null,
      lead_name: null,
      attempt_id: null,
      needs_tabulation: false,
      recording_file_id: billsec > 0 ? `demo-rec-m-${i}` : null,
    };
  });
  return [...dialerCalls, ...manual].sort((a, b) => b.calldate.localeCompare(a.calldate));
}

// ── dialer/my-calls ─────────────────────────────────────────────────────────
export function buildDialerMyCalls(): DialerAgentCall[] {
  return demoAttempts().map((a) => ({
    attempt_id: a.attempt_id,
    campaign_id: a.campaign_id,
    campaign_name: a.campaign_name,
    lead_id: a.lead_id,
    lead_name: a.lead_name,
    external_reference: null,
    phone: a.phone,
    status: a.needs_tabulation ? "ANSWERED" : "FINISHED",
    answered_at: a.answered_at,
    talk_seconds: a.talk_seconds,
    needs_tabulation: a.needs_tabulation,
    disposition_name: a.disposition_name,
  }));
}

export function pendingCount(): number {
  return demoAttempts().filter((a) => a.needs_tabulation).length;
}

// ── dialer/pending-tabulations ──────────────────────────────────────────────
export function buildPendingTabulations(): PendingTabulation[] {
  return demoAttempts()
    .filter((a) => a.needs_tabulation)
    .map((a) => ({
      attempt_id: a.attempt_id,
      lead_id: a.lead_id,
      campaign_id: a.campaign_id,
      campaign_name: a.campaign_name,
      phone: a.phone,
      status: "ANSWERED",
      answered_at: a.answered_at,
    }));
}

// ── dialer/my-scheduled (callbacks) ─────────────────────────────────────────
export function buildScheduled(): DialerAgentScheduledCall[] {
  const rng = makeRng(5005);
  return Array.from({ length: 5 }, (_, i) => {
    const campaign = OP_CAMPAIGNS[i % OP_CAMPAIGNS.length];
    const overdue = i < 2;
    const offset = overdue ? -(i + 1) * 40 * MIN : (i + 1) * 50 * MIN;
    const name = makeName(rng);
    return {
      callback_id: 7000 + i,
      campaign_id: campaign.id,
      campaign_name: campaign.name,
      lead_id: 9500 + i,
      lead_name: name,
      external_reference: null,
      phone_id: 8000 + i,
      phone: makePhoneBR(rng),
      scheduled_at: new Date(BASE_NOW + offset).toISOString(),
      status: "PENDING",
      disposition_id: campaign.id * 100 + 2,
      disposition_name: "Agendar retorno",
      overdue,
    };
  });
}

const scheduledById = (id: number) => buildScheduled().find((c) => c.callback_id === id) ?? null;

// ── Campos dinâmicos do form de tabulação ───────────────────────────────────
function tabulationFields(lead: { name: string; document: string; email: string }): TabulationField[] {
  return [
    { id: 1, label: "Nome", type: "TEXT", source: "IMPORTED", visible: true, editable: false, required: false, options: null, value: lead.name },
    { id: 2, label: "CPF", type: "DOCUMENT", source: "IMPORTED", visible: true, editable: false, required: false, options: null, value: lead.document },
    { id: 3, label: "E-mail", type: "EMAIL", source: "IMPORTED", visible: true, editable: true, required: false, options: null, value: lead.email },
    { id: 4, label: "Interesse", type: "SELECT", source: "CUSTOM", visible: true, editable: true, required: true, options: ["Alto", "Médio", "Baixo"], value: null },
    { id: 5, label: "Observação do cliente", type: "TEXTAREA", source: "CUSTOM", visible: true, editable: true, required: false, options: null, value: null },
  ];
}

// ── attempts/{id}/tabulation ────────────────────────────────────────────────
export function buildTabulationForm(attemptId: number): TabulationFormResponse | null {
  const a = attemptById(attemptId);
  if (!a) return null;
  return {
    success: true,
    attempt: { id: a.attempt_id, phone: a.phone, status: "ANSWERED", answered_at: a.answered_at, protocol: formatProtocol(`demo.${a.attempt_id}`, a.answered_at), tabulated: false },
    campaign: { id: a.campaign_id, name: a.campaign_name },
    lead: { id: a.lead_id, name: a.lead_name, document: a.document, email: a.email, external_reference: null },
    fields: tabulationFields({ name: a.lead_name, document: a.document, email: a.email }),
    dispositions: dispositionsFor(a.campaign_id),
  };
}

// ── callbacks/{id}/tabulation ───────────────────────────────────────────────
export function buildCallbackTabulationForm(callbackId: number): CallbackTabulationFormResponse | null {
  const c = scheduledById(callbackId);
  if (!c) return null;
  const lead = { name: c.lead_name ?? "Cliente", document: "000.000.000-00", email: "cliente@cliente.com.br" };
  return {
    success: true,
    callback: { id: c.callback_id, lead_id: c.lead_id, campaign_id: c.campaign_id, phone_id: c.phone_id, phone: c.phone, status: "PENDING", scheduled_at: c.scheduled_at, tabulated: false },
    campaign: { id: c.campaign_id, name: c.campaign_name ?? "Campanha" },
    lead: { id: c.lead_id, name: c.lead_name, document: lead.document, email: lead.email, external_reference: null },
    fields: tabulationFields(lead),
    dispositions: dispositionsFor(c.campaign_id),
  };
}

// ── {attempts|callbacks}/{id}/history ───────────────────────────────────────
export function buildHistory(kind: "attempt" | "callback", id: number): TabulationHistoryResponse {
  const rng = makeRng(6006 + id);
  const leadId = kind === "attempt" ? (attemptById(id)?.lead_id ?? id) : (scheduledById(id)?.lead_id ?? id);
  const count = intBetween(rng, 1, 3);
  const items = Array.from({ length: count }, (_, i) => {
    const def = DISPOSITION_DEFS[(i + 1) % DISPOSITION_DEFS.length];
    return {
      id: 1000 + i,
      disposition: {
        id: 100 + i,
        name: def.name,
        is_success: def.is_success,
        is_final: def.is_final,
        requires_callback: def.requires_callback,
        blocks_lead: def.blocks_lead,
        blocks_phone: def.blocks_phone,
      },
      agent: { name: pick(rng, CANONICAL_PEOPLE.slice(0, 10)).name },
      notes: i === 0 ? "Cliente pediu retorno à tarde." : null,
      source: (i % 2 === 0 ? "attempt" : "callback") as "attempt" | "callback",
      created_at: localDateTime(BASE_NOW - (i + 1) * 26 * HOUR),
    };
  });
  return { success: true, lead_id: leadId, total: items.length, items };
}
