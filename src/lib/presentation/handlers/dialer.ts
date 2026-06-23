/**
 * Special handler — Discador (modo apresentação)
 *
 * O dialer é um módulo INTERRELACIONADO (campanha → leads → agentes → tabulações
 * → desfechos), então um handler dedicado com um SEED coerente mantém todas as
 * telas conversando (o dashboard mostra uma campanha que existe na listagem, cujo
 * detalhe/charts/agentes/leads batem). Cobre os GETs de navegação do módulo.
 *
 * Determinismo: contagens são geradas por um PRNG seedado por id (estável entre os
 * polls de 5s do dashboard/overview — não tremem). Timestamps são relativos a um
 * `BASE_NOW` capturado no import (estável na sessão).
 *
 * @module lib/presentation/handlers/dialer
 */

import type { ApiResponse } from "@/lib/api/base";

const BASE_NOW = Date.now();
const ok = <T>(data: T): ApiResponse<T> => ({ data, status: 200 });

// ── PRNG determinístico (mulberry32) ────────────────────────────────────────
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(r: () => number, arr: T[]): T => arr[Math.floor(r() * arr.length)];
const between = (r: () => number, a: number, b: number) =>
  a + Math.floor(r() * (b - a + 1));

function iso(msAgo: number): string {
  return new Date(BASE_NOW - msAgo).toISOString();
}
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// ── Pools ───────────────────────────────────────────────────────────────────
const FIRST = ["Ana", "Bruno", "Carla", "Diego", "Eduarda", "Felipe", "Gabriela", "Henrique", "Isabela", "João", "Larissa", "Marcos", "Natália", "Otávio", "Patrícia", "Rafael", "Sofia", "Thiago", "Vanessa", "William"];
const LAST = ["Souza", "Lima", "Oliveira", "Santos", "Pereira", "Costa", "Almeida", "Ferreira", "Rodrigues", "Gomes", "Martins", "Araújo", "Ribeiro", "Carvalho", "Barbosa"];

function fakeName(r: () => number): string {
  return `${pick(r, FIRST)} ${pick(r, LAST)}`;
}
function fakeDoc(r: () => number): string {
  const n = () => between(r, 100, 999);
  return `${n()}.${n()}.${n()}-${between(r, 10, 99)}`;
}
function fakePhone(r: () => number): string {
  return `${between(r, 11, 89)}9${between(r, 1000, 9999)}${between(r, 1000, 9999)}`;
}

// ── Dispositions (desfechos padrão, com flags) ───────────────────────────────
// nome → flags. is_recyclable nos não-contato. Mesma régua dos 6 desfechos.
const DISPOSITION_DEFS = [
  { name: "Contato realizado com sucesso", is_success: true, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: false, is_recyclable: false },
  { name: "Agendar retorno", is_success: false, is_final: false, requires_callback: true, blocks_lead: false, blocks_phone: false, is_recyclable: false },
  { name: "Não atende", is_success: false, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: false, is_recyclable: true },
  { name: "Caixa postal", is_success: false, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: false, is_recyclable: true },
  { name: "Sem interesse", is_success: false, is_final: true, requires_callback: false, blocks_lead: false, blocks_phone: false, is_recyclable: false },
  { name: "Número inválido", is_success: false, is_final: false, requires_callback: false, blocks_lead: false, blocks_phone: true, is_recyclable: false },
  { name: "Não perturbe (bloquear)", is_success: false, is_final: true, requires_callback: false, blocks_lead: true, blocks_phone: false, is_recyclable: false },
];

function dispositionsFor(campaignId: number) {
  return DISPOSITION_DEFS.map((d, i) => ({
    id: campaignId * 100 + i + 1,
    campaign_id: campaignId,
    name: d.name,
    slug: d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
    description: null as string | null,
    is_success: d.is_success,
    is_final: d.is_final,
    requires_callback: d.requires_callback,
    blocks_lead: d.blocks_lead,
    blocks_phone: d.blocks_phone,
    is_recyclable: d.is_recyclable,
    display_order: i + 1,
    status: "ACTIVE" as const,
    created_at: iso(30 * DAY),
    updated_at: iso(5 * DAY),
  }));
}

function outcomeOf(d: { is_success: boolean; blocks_lead: boolean; requires_callback: boolean; blocks_phone: boolean; is_final: boolean }): string {
  if (d.is_success) return "SUCCESS";
  if (d.blocks_lead) return "BLOCKED_LEAD";
  if (d.requires_callback) return "CALLBACK";
  if (d.blocks_phone) return "BLOCKED_PHONE";
  if (d.is_final) return "FINAL";
  return "RETRY";
}

// ── Seed de campanhas ────────────────────────────────────────────────────────
interface CampaignSeed {
  id: number;
  name: string;
  status: "ACTIVE" | "PAUSED" | "DRAFT";
  dialer_type: "PREDICTIVE" | "AUTOMATIC" | "URA";
  queue_name: string | null;
  ivr_id: number | null;
  total_leads: number;
  agents: number;
  contact_rate: number; // 0..1
}

const CAMPAIGNS: CampaignSeed[] = [
  { id: 1, name: "Cobrança — Cartão de Crédito", status: "ACTIVE", dialer_type: "PREDICTIVE", queue_name: "Cobrança", ivr_id: null, total_leads: 1840, agents: 6, contact_rate: 0.47 },
  { id: 2, name: "Pesquisa de Satisfação (URA)", status: "ACTIVE", dialer_type: "URA", queue_name: null, ivr_id: 3, total_leads: 920, agents: 0, contact_rate: 0.62 },
  { id: 3, name: "Renovação — Seguro Auto", status: "PAUSED", dialer_type: "AUTOMATIC", queue_name: null, ivr_id: null, total_leads: 540, agents: 3, contact_rate: 0.38 },
  { id: 4, name: "Black Friday — Ofertas", status: "DRAFT", dialer_type: "PREDICTIVE", queue_name: "Vendas", ivr_id: null, total_leads: 0, agents: 0, contact_rate: 0 },
];
const seedById = (id: number) => CAMPAIGNS.find((c) => c.id === id) ?? null;

// ── Settings ──────────────────────────────────────────────────────────────────
function settingsFor(c: CampaignSeed) {
  return {
    id: c.id,
    campaign_id: c.id,
    dialer_type: c.dialer_type,
    aggressiveness_level: c.dialer_type === "PREDICTIVE" ? 1.8 : 1.0,
    max_attempts_per_phone: 3,
    retry_interval_minutes: 60,
    call_timeout_seconds: 30,
    wrapup_time_seconds: 5,
    max_parallel_calls: c.dialer_type === "URA" ? 30 : 8,
    min_available_agents: 1,
    pause_all_queues: true,
    callbacks_priority: 1000,
    regular_priority: 100,
    type_config: c.dialer_type === "URA" ? { ivr_id: c.ivr_id, trunk_prefix: "55340120", did: "3432187000", require_agents: false } : null,
    schedule: { enabled: true, days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], start: "09:00", end: "18:00" },
  };
}

function campaignObj(c: CampaignSeed) {
  return {
    id: c.id,
    project_id: 1,
    name: c.name,
    description: `Campanha de demonstração — ${c.name}.`,
    queue_name: c.queue_name,
    integration_url: null,
    integration_enabled: false,
    status: c.status,
    starts_at: c.status === "DRAFT" ? null : iso(20 * DAY),
    ends_at: null,
    created_at: iso(25 * DAY),
    updated_at: iso(2 * HOUR),
    project_name: "Operação Demonstração",
    settings: settingsFor(c),
    can_delete: c.total_leads === 0,
  };
}

// ── Agentes + métricas ─────────────────────────────────────────────────────────
function agentsFor(c: CampaignSeed) {
  const r = rng(c.id * 7 + 1);
  return Array.from({ length: c.agents }, (_, i) => {
    const agentId = c.id * 100 + i + 1;
    return {
      id: agentId,
      campaign_id: c.id,
      agent_id: agentId,
      extension: String(6000 + c.id * 10 + i),
      status: (i === c.agents - 1 && c.agents > 2 ? "PAUSED" : "ACTIVE") as "ACTIVE" | "PAUSED",
      agent_name: fakeName(rng(agentId)),
    };
  });
}

function agentStatsFor(c: CampaignSeed): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  agentsFor(c).forEach((a) => {
    const r = rng(a.agent_id * 13 + 3);
    const answered = between(r, 40, 220);
    const talkAvg = between(r, 95, 280);
    const success = Math.round(answered * (0.35 + r() * 0.4));
    map[String(a.agent_id)] = {
      answered,
      talk_avg_seconds: talkAvg,
      talk_total_seconds: answered * talkAvg,
      success,
      success_rate: answered > 0 ? Math.round((success / answered) * 10000) / 10000 : 0,
      last_call_at: iso(between(r, 2, 90) * MIN),
    };
  });
  return map;
}

// ── Hourly (perfil de horário, 9–20h mais quente) ────────────────────────────
function hourlyFor(c: CampaignSeed) {
  if (c.total_leads === 0) return [];
  const r = rng(c.id * 31 + 5);
  const out: { hour: number; dialed: number; answered: number }[] = [];
  for (let h = 8; h <= 20; h++) {
    const peak = 1 - Math.abs(h - 14) / 9; // pico ~14h
    const dialed = Math.max(0, Math.round((c.total_leads / 30) * peak * (0.6 + r() * 0.8)));
    if (dialed === 0) continue;
    out.push({ hour: h, dialed, answered: Math.round(dialed * c.contact_rate * (0.85 + r() * 0.3)) });
  }
  return out;
}

// ── Outcomes (6 fixos) ─────────────────────────────────────────────────────────
function outcomesFor(c: CampaignSeed) {
  const labels: Record<string, string> = {
    SUCCESS: "Sucesso", CALLBACK: "Agendar retorno", RETRY: "Tentar novamente",
    FINAL: "Sem interesse", BLOCKED_PHONE: "Bloquear telefone", BLOCKED_LEAD: "Bloquear lead",
  };
  const order = ["SUCCESS", "CALLBACK", "RETRY", "FINAL", "BLOCKED_PHONE", "BLOCKED_LEAD"];
  if (c.total_leads === 0) {
    return order.map((k) => ({ key: k, label: labels[k], count: 0 }));
  }
  const r = rng(c.id * 17 + 9);
  const tabulated = Math.round(c.total_leads * (0.55 + r() * 0.25));
  const weights: Record<string, number> = {
    SUCCESS: c.contact_rate * 0.55, CALLBACK: 0.12, RETRY: 0.34, FINAL: 0.14, BLOCKED_PHONE: 0.06, BLOCKED_LEAD: 0.03,
  };
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  const counts = order.map((k) => ({ key: k, label: labels[k], count: Math.round((weights[k] / sum) * tabulated) }));
  counts.sort((a, b) => b.count - a.count || order.indexOf(a.key) - order.indexOf(b.key));
  return counts;
}

// ── Leads por status (distribuição coerente) ─────────────────────────────────
function leadsByStatus(c: CampaignSeed): Record<string, number> {
  const t = c.total_leads;
  if (t === 0) {
    return { IMPORTED: 0, READY: 0, DIALING: 0, IN_ATTENDANCE: 0, SCHEDULED: 0, COMPLETED: 0, BLOCKED: 0, INVALID: 0 };
  }
  const completed = Math.round(t * 0.32);
  const invalid = Math.round(t * 0.18);
  const scheduled = Math.round(t * 0.08);
  const blocked = Math.round(t * 0.04);
  const inAtt = c.status === "ACTIVE" ? 2 : 0;
  const dialing = c.status === "ACTIVE" ? 3 : 0;
  const ready = Math.max(0, t - completed - invalid - scheduled - blocked - inAtt - dialing);
  return { IMPORTED: 0, READY: ready, DIALING: dialing, IN_ATTENDANCE: inAtt, SCHEDULED: scheduled, COMPLETED: completed, BLOCKED: blocked, INVALID: invalid };
}

// ── Builders de endpoint ─────────────────────────────────────────────────────
function buildDashboard() {
  const active = CAMPAIGNS.filter((c) => c.status === "ACTIVE");
  const paused = CAMPAIGNS.filter((c) => c.status === "PAUSED");
  let agentsTotal = 0;
  let callsTotal = 0;
  let tabTotal = 0;
  let tabSucc = 0;
  const campaigns = active.map((c) => {
    const r = rng(c.id * 23 + 11);
    const agentsAvail = c.agents > 0 ? between(r, 1, c.agents) : 0;
    const calls = between(r, 1, 6);
    const tabulated = between(r, 30, 120);
    const succ = Math.round(tabulated * (0.3 + r() * 0.3));
    agentsTotal += agentsAvail;
    callsTotal += calls;
    tabTotal += tabulated;
    tabSucc += succ;
    return {
      id: c.id, name: c.name, status: c.status, dialer_type: c.dialer_type, queue_name: c.queue_name,
      live: { snapshotAvailable: true, agentsAvailable: agentsAvail, queueWaiting: between(r, 0, 4), callsInProgress: calls },
      pending_in_queue: between(r, 20, 200),
      attempts_in_progress: calls,
      today: { tabulated, successful: succ, success_rate: tabulated > 0 ? Math.round((succ / tabulated) * 1000) / 1000 : null },
      ivr_id: c.ivr_id,
      hourly: hourlyFor(c),
    };
  });
  return {
    global: {
      snapshotAvailable: true, lastTickAt: iso(3000),
      campaignsActive: active.length, campaignsPaused: paused.length,
      agentsAvailableTotal: agentsTotal, callsInProgressTotal: callsTotal,
      todayTabulationsTotal: tabTotal, todayTabulationsSuccess: tabSucc,
      todaySuccessRate: tabTotal > 0 ? Math.round((tabSucc / tabTotal) * 1000) / 1000 : null,
    },
    campaigns,
  };
}

function buildCampaignList(params: URLSearchParams) {
  const page = Number(params.get("page") ?? 1);
  const limit = Number(params.get("limit") ?? 10);
  const all = CAMPAIGNS.map(campaignObj);
  const total = all.length;
  return {
    data: all.slice((page - 1) * limit, page * limit),
    pagination: paginationBlock(page, limit, total),
  };
}

function paginationBlock(page: number, limit: number, total: number) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
}

function buildOverview(c: CampaignSeed) {
  const r = rng(c.id * 41 + 13);
  const by = leadsByStatus(c);
  const total = c.total_leads;
  const tabToday = c.status === "ACTIVE" ? between(r, 30, 120) : 0;
  const tabSucc = Math.round(tabToday * (0.3 + r() * 0.3));
  const agentsAvail = c.agents > 0 ? between(r, 1, c.agents) : 0;
  return {
    campaign_id: c.id,
    live: {
      snapshotAvailable: c.status === "ACTIVE",
      lastTickAt: c.status === "ACTIVE" ? iso(3000) : null,
      queueWaiting: between(r, 0, 4),
      agentsAvailable: agentsAvail,
      pendingDials: between(r, 0, 5),
      toDial: c.status === "ACTIVE" ? between(r, 1, 8) : 0,
      dialed: between(r, 1, 6),
      callsInProgress: c.status === "ACTIVE" ? between(r, 0, 5) : 0,
      queueName: c.queue_name,
    },
    leads: {
      total,
      by_status: by,
      pending_in_queue: by.READY,
      invalid_rate: total > 0 ? Math.round((by.INVALID / total) * 1000) / 10 : 0,
    },
    attempts_in_progress: c.status === "ACTIVE" ? between(r, 0, 5) : 0,
    tabulations_today: { total: tabToday, successful: tabSucc, success_rate: tabToday > 0 ? Math.round((tabSucc / tabToday) * 1000) / 10 : null },
    hourly: hourlyFor(c),
    outcomes: outcomesFor(c),
  };
}

function buildMailings(c: CampaignSeed) {
  if (c.total_leads === 0) return { data: [], count: 0 };
  const names = ["Base Importada — Jan/2026", "Reativação Inadimplentes", "Lote Avulso"];
  const r = rng(c.id * 53 + 7);
  const n = c.id === 1 ? 3 : 2;
  const data = Array.from({ length: n }, (_, i) => {
    const listId = c.id * 100 + i + 1;
    const total = Math.round(c.total_leads / n);
    const dialed = Math.round(total * (0.6 + r() * 0.35));
    const contacted = Math.round(dialed * c.contact_rate);
    const completed = Math.round(total * 0.32);
    const exhausted = Math.round(total * 0.18);
    const worked = completed + exhausted;
    const attempts = Math.round(dialed * (1.4 + r() * 0.8));
    const archived = i === n - 1 && c.id === 1;
    return {
      id: listId, campaign_id: c.id, name: names[i] ?? `Mailing ${i + 1}`, status: "READY" as const,
      archived_at: archived ? iso(3 * DAY) : null,
      created_at: iso((20 - i * 3) * DAY), updated_at: iso(1 * DAY),
      import: {
        id: listId, campaign_id: c.id, list_id: listId, filename: `base_${i + 1}.csv`, file_reference: null,
        status: "COMPLETED" as const, total_rows: total, processed_rows: total, valid_rows: total - between(r, 0, 12), invalid_rows: between(r, 0, 12),
        started_at: iso((20 - i * 3) * DAY), finished_at: iso((20 - i * 3) * DAY - HOUR),
        activated_at: iso((19 - i * 3) * DAY), activated_by: 1, can_activate: false,
        created_at: iso((20 - i * 3) * DAY), updated_at: iso((19 - i * 3) * DAY),
      },
      can_delete: false,
      lead_count: total,
      metrics: {
        total, dialed, pending: Math.max(0, total - worked), worked, completed, exhausted, contacted, attempts,
        contact_rate: dialed > 0 ? Math.round((contacted / dialed) * 10000) / 10000 : 0,
        progress_rate: total > 0 ? Math.round((worked / total) * 10000) / 10000 : 0,
        attempts_per_lead: dialed > 0 ? Math.round((attempts / dialed) * 100) / 100 : 0,
        talk_avg_seconds: between(r, 90, 240),
      },
    };
  });
  return { data, count: data.length };
}

function buildLeads(c: CampaignSeed, params: URLSearchParams) {
  const page = Number(params.get("page") ?? 1);
  const limit = Number(params.get("limit") ?? 20);
  const total = Math.min(c.total_leads, 137); // demo: limita o universo navegável
  const statuses: string[] = ["READY", "COMPLETED", "INVALID", "SCHEDULED", "COMPLETED", "READY", "BLOCKED"];
  const start = (page - 1) * limit;
  const data = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => {
    const idx = start + i;
    const r = rng(c.id * 1000 + idx + 1);
    const leadId = c.id * 100000 + idx + 1;
    const status = pick(r, statuses);
    return {
      id: leadId, campaign_id: c.id, list_id: c.id * 100 + 1, import_id: c.id * 100 + 1,
      list: { id: c.id * 100 + 1, name: "Base Importada — Jan/2026", archived_at: null },
      external_reference: `REF-${10000 + idx}`, name: fakeName(r), document: fakeDoc(r), document_normalized: null,
      email: null, status: status as never, priority: 0, queued_at: null,
      current_disposition_id: status === "COMPLETED" ? c.id * 100 + 1 : null,
      successful_phone_id: null, successful_attempt_id: null,
      successful_at: status === "COMPLETED" ? iso(between(r, 1, 10) * DAY) : null,
      completed_at: status === "COMPLETED" || status === "INVALID" ? iso(between(r, 1, 10) * DAY) : null,
      attempts_count: between(r, 0, 4), last_attempt_at: iso(between(r, 1, 72) * HOUR), next_attempt_at: null,
      created_at: iso(20 * DAY), updated_at: iso(1 * DAY),
      phones: [
        { id: leadId * 10 + 1, lead_id: leadId, phone: fakePhone(r), phone_normalized: "", phone_type: "MOBILE", priority_order: 1, status: "AVAILABLE" as never, is_valid: true, is_blocked: false, attempts_count: between(r, 0, 3), last_attempt_at: null, next_attempt_at: null, successful_at: null, created_at: iso(20 * DAY), updated_at: iso(1 * DAY) },
      ],
    };
  });
  return { data, pagination: paginationBlock(page, limit, total) };
}

function buildAgentCalls(c: CampaignSeed, agentId: number, params: URLSearchParams) {
  const page = Number(params.get("page") ?? 1);
  const limit = Number(params.get("limit") ?? 15);
  const stats = agentStatsFor(c) as Record<string, { answered: number }>;
  const total = stats[String(agentId)]?.answered ?? 0;
  const disp = dispositionsFor(c.id);
  const start = (page - 1) * limit;
  const data = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => {
    const idx = start + i;
    const r = rng(agentId * 9973 + idx + 1);
    const d = pick(r, disp);
    const talk = between(r, 25, 320);
    const startedAgo = (idx + 1) * 40 * MIN + between(r, 0, 30) * MIN;
    return {
      id: agentId * 100000 + idx + 1, lead_id: c.id * 100000 + idx + 1,
      lead_name: fakeName(r), lead_document: fakeDoc(r), phone: fakePhone(r),
      extension: String(6000 + c.id * 10),
      started_at: iso(startedAgo), answered_at: iso(startedAgo - 8000), ended_at: iso(startedAgo - 8000 - talk * 1000),
      talk_seconds: talk, status: "FINISHED",
      disposition_name: d.name, disposition_success: d.is_success ? 1 : 0,
    };
  });
  return { data, pagination: paginationBlock(page, limit, total) };
}

function buildFields(c: CampaignSeed) {
  const defs = [
    { label: "Cidade", type: "TEXT", source: "IMPORTED" },
    { label: "Valor em aberto", type: "NUMBER", source: "IMPORTED" },
    { label: "Melhor horário", type: "SELECT", source: "CUSTOM", options: ["Manhã", "Tarde", "Noite"] },
    { label: "Observação do agente", type: "TEXTAREA", source: "CUSTOM" },
  ];
  const data = defs.map((d, i) => ({
    id: c.id * 200 + i + 1, campaign_id: c.id, field_label: d.label, field_type: d.type as never,
    source: d.source as never, options: (d.options ?? null) as string[] | null,
    is_visible_to_agent: true, is_editable_by_agent: d.source === "CUSTOM", is_required_on_tabulation: false,
    field_order: i + 1, status: "ACTIVE" as const, created_at: iso(25 * DAY), updated_at: iso(5 * DAY),
  }));
  return { data, count: data.length };
}

function buildRecycles(c: CampaignSeed) {
  if (c.id !== 1) return [];
  return [0, 1].map((i) => {
    const r = rng(c.id * 61 + i + 1);
    const leads = between(r, 40, 180);
    const attempts = Math.round(leads * (1.3 + r() * 0.6));
    const answered = Math.round(leads * (0.2 + r() * 0.25));
    return {
      id: c.id * 10 + i + 1, criteria: ["NO_ANSWER", "BUSY"], leads, created_at: iso((10 - i * 5) * DAY),
      phones: Math.round(leads * 1.4), attempts,
      by_status: { answered, no_answer: Math.round(attempts * 0.5), busy: Math.round(attempts * 0.2), failed: Math.round(attempts * 0.1) },
      contacted: answered, contact_rate: leads > 0 ? Math.round((answered / leads) * 10000) / 10000 : 0,
    };
  });
}

function buildRecyclePreview(c: CampaignSeed) {
  if (c.total_leads === 0) return { buckets: [], total_eligible: 0 };
  const r = rng(c.id * 71 + 3);
  const buckets = [
    { outcome: "NO_ANSWER", label: "Não atende", leads: between(r, 20, 90) },
    { outcome: "BUSY", label: "Ocupado", leads: between(r, 5, 40) },
    { outcome: `disp:${c.id * 100 + 4}`, label: "Caixa postal", leads: between(r, 5, 30) },
  ];
  return { buckets, total_eligible: buckets.reduce((a, b) => a + b.leads, 0) };
}

function buildLeadData(c: CampaignSeed, leadId: number) {
  const r = rng(leadId + 7);
  const disp = dispositionsFor(c.id);
  return {
    lead: { id: leadId, name: fakeName(r), document: fakeDoc(r), email: null, external_reference: `REF-${leadId}`, status: "COMPLETED", attempts_count: between(r, 1, 4), created_at: iso(18 * DAY) },
    phones: [
      { id: leadId * 10 + 1, phone: fakePhone(r), phone_normalized: "", status: "ANSWERED", priority_order: 1 },
      { id: leadId * 10 + 2, phone: fakePhone(r), phone_normalized: "", status: "NO_ANSWER", priority_order: 2 },
    ],
    fields: [
      { field_id: c.id * 200 + 1, label: "Cidade", type: "TEXT", value: pick(r, ["Uberlândia", "São Paulo", "Belo Horizonte", "Goiânia"]), source: "IMPORT" as const, is_visible_to_agent: true, order: 1 },
      { field_id: c.id * 200 + 2, label: "Valor em aberto", type: "NUMBER", value: `R$ ${between(r, 200, 4000)},00`, source: "IMPORT" as const, is_visible_to_agent: true, order: 2 },
      { field_id: c.id * 200 + 4, label: "Observação do agente", type: "TEXTAREA", value: "Cliente pediu retorno após as 18h.", source: "MANUAL" as const, is_visible_to_agent: true, order: 4 },
    ],
    disposition: disp[0],
    last_tabulation: { agent_name: fakeName(rng(leadId + 99)), at: iso(2 * DAY) },
  };
}

function buildLeadAttempts(c: CampaignSeed, leadId: number) {
  const r = rng(leadId + 17);
  const disp = dispositionsFor(c.id);
  const n = between(r, 2, 4);
  return Array.from({ length: n }, (_, i) => {
    const rr = rng(leadId * 31 + i + 1);
    const d = i === 0 ? disp[0] : pick(rr, disp);
    const answered = i === 0;
    const startedAgo = (i + 1) * 2 * DAY;
    const talk = answered ? between(rr, 30, 240) : 0;
    return {
      id: leadId * 100 + i + 1, campaign_id: c.id, lead_id: leadId, phone_id: leadId * 10 + 1,
      agent_id: answered ? c.id * 100 + 1 : null, extension: answered ? String(6000 + c.id * 10) : null,
      phone: fakePhone(rr), phone_normalized: "", status: answered ? "FINISHED" : "NO_ANSWER",
      failure_reason: answered ? null : "NO_ANSWER", disposition_id: d.id, recycle_id: null,
      started_at: iso(startedAgo), answered_at: answered ? iso(startedAgo - 8000) : null,
      ended_at: iso(startedAgo - 8000 - talk * 1000), talk_seconds: talk, total_seconds: talk + 8,
      hangup_cause: null,
      agent: answered ? { id: c.id * 100 + 1, name: fakeName(rng(c.id * 100 + 1)), extension: String(6000 + c.id * 10) } : null,
      disposition: d,
    };
  });
}

// ── Router ────────────────────────────────────────────────────────────────────
export async function handleDialerGet<T>(path: string): Promise<ApiResponse<T> | null> {
  const qIdx = path.indexOf("?");
  const params = new URLSearchParams(qIdx >= 0 ? path.slice(qIdx + 1) : "");
  const base = (qIdx >= 0 ? path.slice(0, qIdx) : path).replace(/\/$/, "");

  if (!base.startsWith("/dialer")) return null;

  if (base === "/dialer/overview") return ok(buildDashboard()) as ApiResponse<T>;
  if (base === "/dialer/ivrs/list") {
    return ok([{ value: "3", label: "Pesquisa Satisfação (ivr-3)" }, { value: "1", label: "Menu Principal (ivr-1)" }]) as ApiResponse<T>;
  }
  if (base === "/dialer/campaigns/list") {
    return ok(CAMPAIGNS.map((c) => ({ value: String(c.id), label: c.name }))) as ApiResponse<T>;
  }
  if (base === "/dialer/campaigns") return ok(buildCampaignList(params)) as ApiResponse<T>;

  const m = base.match(/^\/dialer\/campaigns\/(\d+)(\/.*)?$/);
  if (!m) return null;
  const c = seedById(Number(m[1]));
  if (!c) return null;
  const sub = m[2] ?? "";

  if (sub === "" ) return ok(campaignObj(c)) as ApiResponse<T>;
  if (sub === "/overview") return ok(buildOverview(c)) as ApiResponse<T>;
  if (sub === "/agents") return ok({ data: agentsFor(c), count: agentsFor(c).length }) as ApiResponse<T>;
  if (sub === "/calls/agent-stats") return ok({ data: agentStatsFor(c) }) as ApiResponse<T>;
  const callsM = sub.match(/^\/calls\/agent\/(\d+)$/);
  if (callsM) return ok(buildAgentCalls(c, Number(callsM[1]), params)) as ApiResponse<T>;
  if (sub === "/dispositions") {
    const d = dispositionsFor(c.id);
    return ok({ data: d, count: d.length }) as ApiResponse<T>;
  }
  if (sub === "/fields") return ok(buildFields(c)) as ApiResponse<T>;
  if (sub === "/lists") return ok(buildMailings(c)) as ApiResponse<T>;
  if (sub === "/leads") return ok(buildLeads(c, params)) as ApiResponse<T>;
  const leadAtt = sub.match(/^\/leads\/(\d+)\/attempts$/);
  if (leadAtt) return ok(buildLeadAttempts(c, Number(leadAtt[1]))) as ApiResponse<T>;
  const leadData = sub.match(/^\/leads\/(\d+)$/);
  if (leadData) return ok(buildLeadData(c, Number(leadData[1]))) as ApiResponse<T>;
  if (sub === "/recycle/preview") return ok(buildRecyclePreview(c)) as ApiResponse<T>;
  if (sub === "/recycles") return ok(buildRecycles(c)) as ApiResponse<T>;

  return null;
}
