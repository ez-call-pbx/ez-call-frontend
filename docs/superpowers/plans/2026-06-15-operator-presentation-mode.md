# Modo Apresentação no Painel do Operador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Com o modo apresentação ligado, o painel do operador (`/operator/dashboard`) loga com qualquer credencial e exibe todas as seções populadas com dados sintéticos coerentes, sem backend nem WebSocket, com mutações bloqueadas por toast.

**Architecture:** Reusa a infra de apresentação existente (gate `isPresentationActive()`, `swrFetcher`/`withPresentation`, `presentationClient`, banner, IndexedDB). Adiciona: (1) auth mock do agente, (2) um handler `handlers/operator.ts` cobrindo os GETs/POST de `/painel-agentes/*`, (3) early-return estático no `use-agent-socket.ts` (sem conexão WS), (4) guards de mutação. Espelha o padrão de `handlers/dialer.ts`.

**Tech Stack:** Next.js 14 (App Router), TypeScript, SWR. Sem suíte de testes unitários no frontend — **gate por task = `npx tsc --noEmit` limpo**; verificação final via **Playwright em `localhost:88`**. Projeto **não é git** → os passos de "Checkpoint" substituem commits.

---

## Convenções deste plano

- **Working dir:** `/Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend` (todos os comandos `npx tsc --noEmit` rodam aqui).
- **Gate de cada task:** `npx tsc --noEmit` deve sair **sem erros**. Não avance com erro de tipo.
- **Sem git:** onde o skill pediria `git commit`, aqui há um "Checkpoint" (anotar que a task passou no `tsc`). Não rode `git`.
- **Idioma:** identificadores em inglês; texto de UI/toast/comentários em PT-BR (convenção do projeto).

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/presentation/mutations.ts` | **novo** — `blockMutationInDemo(action)` compartilhado (toast + erro 403) |
| `src/lib/api/monitoring.ts` | importar `blockMutationInDemo` do novo util (remover cópia local) |
| `src/lib/presentation/factories/operator.ts` | **novo** — operador demo + builders determinísticos de todos os dados do operador |
| `src/lib/presentation/handlers/operator.ts` | **novo** — `handleOperatorGet` + `handleOperatorPost` (roteia `/painel-agentes/*`) |
| `src/lib/presentation/handlers/index.ts` | registrar os handlers do operador |
| `src/lib/api/agent-auth.ts` | `withPresentation` em `check`/`login`/`getProfile`; guards em `updateProfile`/`removeDND`; `logout` no-op em demo |
| `src/hooks/use-agent-socket.ts` | early-return estático sob `isPresentationActive()` |
| `src/lib/api/operator.ts` | guards `blockMutationInDemo` nos 7 métodos de mutação |
| `src/modules/operator/tabulation-modal.tsx` | guard `blockMutationInDemo` no `postTabulation` |

---

## Task 1: Util compartilhado `blockMutationInDemo`

**Files:**
- Create: `src/lib/presentation/mutations.ts`
- Modify: `src/lib/api/monitoring.ts` (remover a função local, importar do util)

- [ ] **Step 1: Criar o util**

`src/lib/presentation/mutations.ts`:

```ts
/**
 * Presentation Mode — bloqueio de mutações
 *
 * Em modo apresentação, ações que mudam estado (pausar, discar, tabular, etc.)
 * não são simuladas: exibem um toast e devolvem um erro controlado, sem tocar
 * no backend. Util compartilhado entre monitoring (admin) e operador.
 *
 * @module lib/presentation/mutations
 */

import type { ApiResponse } from "@/lib/api/base";
import { toast } from "@/lib/toast";

export function blockMutationInDemo<T = void>(action: string): ApiResponse<T> {
  toast(`A ação "${action}" não é simulada em modo apresentação.`, "warning");
  return { error: "[demo] mutation blocked", status: 403 };
}
```

> ⚠️ **Confirme o import do `toast`** durante a execução: olhe como `monitoring.ts:1-10` importa `toast` hoje e use o **mesmo path** (provável `@/lib/toast`; se for outro, ajuste). O objetivo é mover a função sem mudar a dependência.

- [ ] **Step 2: Refatorar `monitoring.ts` para usar o util**

Em `src/lib/api/monitoring.ts`: **remover** a função local `blockMutationInDemo` (hoje em `monitoring.ts:35-38`) e **adicionar** o import no topo do arquivo:

```ts
import { blockMutationInDemo } from "@/lib/presentation/mutations";
```

Mantenha todas as chamadas `blockMutationInDemo("...")` existentes intactas — só muda a origem da função.

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros. (Se acusar `toast` não encontrado, corrigir o path do import no util conforme o Step 1.)

- [ ] **Step 4: Checkpoint** — Task 1 passou no `tsc`. (Sem git.)

---

## Task 2: Factory do operador — núcleo (`factories/operator.ts`)

**Files:**
- Create: `src/lib/presentation/factories/operator.ts`

Cria o operador demo e os builders das seções do **núcleo do dashboard**. Builders do discador/tabulação entram na Task 3 (mesmo arquivo, append).

- [ ] **Step 1: Criar o arquivo com o núcleo**

`src/lib/presentation/factories/operator.ts`:

```ts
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
import type {
  OperatorLastCallsRaw,
  OperatorLastEvent,
} from "@/types/operator";
import {
  CANONICAL_PEOPLE,
  CANONICAL_PROJECTS,
} from "./_canonical";
import { makeRng, makePhoneBR, pick, intBetween } from "./common";

const BASE_NOW = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;

/** Início do dia de hoje (00:00 local) em ms — base para os buckets horários. */
function startOfTodayMs(): number {
  const d = new Date(BASE_NOW);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// ── Operador demo ─────────────────────────────────────────────────────────────
// Ana Silva (ramal 1001) + projeto canônico 1. Jornada fixa e plausível.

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
    logintime: 3 * 60 * 60, // 3h logado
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
// Record<ts_segundos, Partial<Record<tipo, bucket>>>. Buckets por hora 8h–17h.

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
  const iso = (ms: number) => new Date(ms).toISOString();
  const ext = DEMO_OPERATOR_EXTENSION;
  return [
    {
      id: 1,
      extension: ext,
      agent_id: "demo-agent",
      alias: "LOGIN",
      type: "PRODUTIVO",
      pause_id: 0,
      start: iso(start + 8 * HOUR),
      end: null,
      duration: null,
      status: "ABERTO",
      validated: 1,
      parent_id: null,
      project_id: 1,
    },
    {
      id: 2,
      extension: ext,
      agent_id: "demo-agent",
      alias: "PAUSA",
      type: "IMPRODUTIVO",
      pause_id: 2,
      start: iso(start + 10 * HOUR),
      end: iso(start + 10 * HOUR + 12 * MIN),
      duration: 12 * 60,
      status: "FECHADO",
      validated: 1,
      parent_id: 1,
      project_id: 1,
    },
    {
      id: 3,
      extension: ext,
      agent_id: "demo-agent",
      alias: "PAUSA",
      type: "PRODUTIVO",
      pause_id: 1,
      start: iso(start + 12 * HOUR),
      end: iso(start + 13 * HOUR),
      duration: 60 * 60,
      status: "FECHADO",
      validated: 1,
      parent_id: 1,
      project_id: 1,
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
```

> **Nota de tipos:** `DemoPauseOption`/`DemoPhoneContact` espelham os shapes locais que os hooks usam (`use-operator.ts:20-31`), que não são exportados. Definimos os nossos para o `tsc` validar a forma. `pick` é importado por simetria com a Task 3 (se não usado aqui, remova para evitar warning de import).

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros. (Confirme que `OperatorLastCallsRaw`, `OperatorLastEvent`, `AgentUser`, `AgentBreaks` casam — em especial `validated` aceita `number` e `breaks` é o objeto de 5 marcos.)

- [ ] **Step 3: Checkpoint** — Task 2 passou no `tsc`.

---

## Task 3: Factory do operador — discador/tabulação (append em `factories/operator.ts`)

**Files:**
- Modify: `src/lib/presentation/factories/operator.ts` (append)

Adiciona os builders das seções do discador/tabulação, derivados de um conjunto **único** de "tentativas do dia" para manter coerência entre `calls/today`, `my-calls`, `pending-tabulations`, forms e history.

- [ ] **Step 1: Append dos imports de tipo (no topo do arquivo, junto aos demais imports)**

```ts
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
import { makeName } from "./common";
```

- [ ] **Step 2: Append do bloco discador/tabulação (no fim do arquivo)**

```ts
// ── Desfechos (dispositions) — espelham handlers/dialer.ts ──────────────────
const DISPOSITION_DEFS: ReadonlyArray<{
  name: string;
  is_success: boolean;
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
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
  attempt_id: number;
  campaign_id: number;
  campaign_name: string;
  lead_id: number;
  lead_name: string;
  phone: string;
  document: string;
  email: string;
  answered_at: string;
  talk_seconds: number;
  needs_tabulation: boolean;
  disposition_id: number | null;
  disposition_name: string | null;
  minutes_ago: number;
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
    // As 4 primeiras ainda precisam tabular; as demais já têm desfecho.
    const pending = i < 4;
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
  // Algumas chamadas manuais (sem discador) para a aba "Manuais".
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
  // newest-first por calldate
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
    const overdue = i < 2; // 2 atrasados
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
    attempt: { id: a.attempt_id, phone: a.phone, status: "ANSWERED", answered_at: a.answered_at, tabulated: false },
    campaign: { id: a.campaign_id, name: a.campaign_name },
    lead: { id: a.lead_id, name: a.lead_name, document: a.document, email: a.email, external_reference: null },
    fields: tabulationFields(a),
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
      created_at: new Date(BASE_NOW - (i + 1) * 26 * HOUR).toISOString(),
    };
  });
  return { success: true, lead_id: leadId, total: items.length, items };
}
```

> **Coerência garantida:** `calls/today` (perna discador), `my-calls`, `pending-tabulations` e `attempts/{id}/tabulation` derivam todos de `demoAttempts()` → mesmos `attempt_id`/`lead_name`/`phone`/campanha. As 4 primeiras tentativas têm `needs_tabulation:true` → aparecem em "A tabular" e como âmbar "Tabular" no rail.

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros. (Atenção: `OperatorTodayCall.id` é **string**; `TabulationField.type`/`source` são unions literais; `status` de `DialerAgentCall` é `"ANSWERED"|"FINISHED"`.)

- [ ] **Step 4: Checkpoint** — Task 3 passou no `tsc`.

---

## Task 4: Handler `handlers/operator.ts` + registro

**Files:**
- Create: `src/lib/presentation/handlers/operator.ts`
- Modify: `src/lib/presentation/handlers/index.ts`

- [ ] **Step 1: Criar o handler**

`src/lib/presentation/handlers/operator.ts`:

```ts
/**
 * Special handler — Painel do Operador (modo apresentação)
 *
 * Cobre TODOS os GETs de `/painel-agentes/*` + o POST de login, devolvendo
 * dados sintéticos coerentes (factory `factories/operator`). Namespace
 * exclusivo do operador — sem colisão com `/dialer/*` (prefixo diferente).
 *
 * @module lib/presentation/handlers/operator
 */

import type { ApiResponse } from "@/lib/api/base";
import type { PaginationState } from "@/types/common";
import {
  buildDemoAgentUser,
  buildLastCallsRaw,
  buildLastEvents,
  buildPauseList,
  buildPhoneContacts,
  buildTodayCalls,
  buildDialerMyCalls,
  buildScheduled,
  buildPendingTabulations,
  buildTabulationForm,
  buildCallbackTabulationForm,
  buildHistory,
  pendingCount,
} from "../factories/operator";

const ok = <T>(data: T): ApiResponse<T> => ({ data, status: 200 });

function paginate<T>(items: T[], params: URLSearchParams): { data: T[]; pagination: PaginationState } {
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const limit = Math.max(1, Number(params.get("limit") ?? 20));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIdx = (page - 1) * limit;
  return {
    data: items.slice(startIdx, startIdx + limit),
    pagination: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

export async function handleOperatorGet<T>(path: string): Promise<ApiResponse<T> | null> {
  const qIdx = path.indexOf("?");
  const params = new URLSearchParams(qIdx >= 0 ? path.slice(qIdx + 1) : "");
  const base = (qIdx >= 0 ? path.slice(0, qIdx) : path).replace(/\/$/, "");

  if (!base.startsWith("/painel-agentes")) return null;

  // Auth / perfil
  if (base === "/painel-agentes/check") return ok(buildDemoAgentUser()) as ApiResponse<T>;
  if (base === "/painel-agentes/profile") return ok(buildDemoAgentUser()) as ApiResponse<T>;

  // Núcleo do dashboard
  if (base === "/painel-agentes/last-calls") return ok(buildLastCallsRaw()) as ApiResponse<T>;
  if (base === "/painel-agentes/last-events") return ok(buildLastEvents()) as ApiResponse<T>;
  if (base === "/painel-agentes/phone-list") return ok(buildPhoneContacts()) as ApiResponse<T>;
  if (base.startsWith("/painel-agentes/pause-list/")) return ok(buildPauseList()) as ApiResponse<T>;

  // Chamadas de hoje (paginado, filtro origin)
  if (base === "/painel-agentes/calls/today") {
    const origin = params.get("origin") ?? "all";
    let items = buildTodayCalls();
    if (origin === "dialer") items = items.filter((c) => c.from_dialer);
    else if (origin === "manual") items = items.filter((c) => !c.from_dialer);
    return ok(paginate(items, params)) as ApiResponse<T>;
  }

  // Discador
  if (base === "/painel-agentes/dialer/my-calls") {
    const paged = paginate(buildDialerMyCalls(), params);
    return ok({ ...paged, pending_count: pendingCount() }) as ApiResponse<T>;
  }
  if (base === "/painel-agentes/dialer/my-scheduled") {
    return ok(paginate(buildScheduled(), params)) as ApiResponse<T>;
  }
  if (base === "/painel-agentes/dialer/pending-tabulations") {
    const items = buildPendingTabulations();
    return ok({ data: items, count: items.length }) as ApiResponse<T>;
  }

  // Forms e history de tabulação
  let m = base.match(/^\/painel-agentes\/dialer\/attempts\/(\d+)\/tabulation$/);
  if (m) {
    const form = buildTabulationForm(Number(m[1]));
    return (form ? ok(form) : ok(buildTabulationForm(5000)!)) as ApiResponse<T>;
  }
  m = base.match(/^\/painel-agentes\/dialer\/callbacks\/(\d+)\/tabulation$/);
  if (m) {
    const form = buildCallbackTabulationForm(Number(m[1]));
    return (form ? ok(form) : ok(buildCallbackTabulationForm(7000)!)) as ApiResponse<T>;
  }
  m = base.match(/^\/painel-agentes\/dialer\/attempts\/(\d+)\/history$/);
  if (m) return ok(buildHistory("attempt", Number(m[1]))) as ApiResponse<T>;
  m = base.match(/^\/painel-agentes\/dialer\/callbacks\/(\d+)\/history$/);
  if (m) return ok(buildHistory("callback", Number(m[1]))) as ApiResponse<T>;

  return null;
}

export async function handleOperatorPost<T>(path: string, _body: unknown): Promise<ApiResponse<T> | null> {
  const base = path.replace(/\/$/, "");
  if (base === "/painel-agentes/login") {
    // Qualquer credencial entra. Token sintético + operador demo.
    return ok({ token: "demo-agent-token", data: buildDemoAgentUser() }) as ApiResponse<T>;
  }
  return null;
}
```

> **Por que `!` em `buildTabulationForm(5000)!`:** fallback defensivo — se o id pedido não existir no seed, devolve o primeiro attempt (sempre existe). Mantém a tela populada em vez de 404.

- [ ] **Step 2: Registrar no `handlers/index.ts`**

Em `src/lib/presentation/handlers/index.ts`:

1. Adicionar o import (junto aos demais, topo do arquivo):

```ts
import { handleOperatorGet, handleOperatorPost } from "./operator";
```

2. No `handleSpecialGet`, adicionar **logo no início** (antes do `dialer`), porque o namespace `/painel-agentes` é exclusivo:

```ts
  const operator = await handleOperatorGet<T>(path);
  if (operator) return operator;
```

3. Substituir o corpo de `handleSpecialPost` (hoje `return null;`) por:

```ts
export async function handleSpecialPost<T>(
  path: string,
  body: unknown,
): Promise<ApiResponse<T> | null> {
  const operator = await handleOperatorPost<T>(path, body);
  if (operator) return operator;
  return null;
}
```

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Checkpoint** — Task 4 passou no `tsc`.

---

## Task 5: Auth mock do agente (`agent-auth.ts`)

**Files:**
- Modify: `src/lib/api/agent-auth.ts`

- [ ] **Step 1: Reescrever o service com roteamento de apresentação**

Substituir o conteúdo de `src/lib/api/agent-auth.ts` por:

```ts
import { ApiService, setEzcallAgentToken, clearEzcallAgentToken, withPresentation } from "./base";
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";
import type { AgentLoginRequest, AgentUser } from "@/types/auth";

type BackendEnvelope<T> = { status?: number; success?: boolean; message?: string; data?: T } & Record<string, unknown>;

class AgentAuthApiService extends ApiService {
  async check() {
    const result = await withPresentation<BackendEnvelope<AgentUser>>(
      () => this.get<BackendEnvelope<AgentUser>>("/painel-agentes/check/"),
      "/painel-agentes/check/",
      "get",
    );
    const user = (result.data?.data ?? result.data) as AgentUser | undefined;
    return { ...result, data: user };
  }

  async login(credentials: AgentLoginRequest) {
    const result = await withPresentation<BackendEnvelope<AgentUser> & { token?: string }>(
      () => this.post<BackendEnvelope<AgentUser> & { token?: string }>("/painel-agentes/login/", credentials),
      "/painel-agentes/login/",
      "post",
      credentials,
    );
    if (result.data?.token) {
      setEzcallAgentToken(result.data.token as string);
    }
    return result;
  }

  async logout() {
    clearEzcallAgentToken();
    if (isPresentationActive()) return {};
    return this.put<void>("/painel-agentes/logout/", {});
  }

  async getProfile() {
    return withPresentation<AgentUser>(
      () => this.get<AgentUser>("/painel-agentes/profile/"),
      "/painel-agentes/profile/",
      "get",
    );
  }

  // PUT /painel-agentes/profile/ atualiza nome e senha do agente (senha
  // opcional). Backend faz md5 da senha antes de salvar. Espelha o legado
  // FormProfile.js (campos: name, password, password-confirm).
  async updateProfile(data: { name: string; password?: string }) {
    if (isPresentationActive()) return blockMutationInDemo("Salvar perfil");
    return this.put<void>("/painel-agentes/profile/", data);
  }

  async removeDND() {
    if (isPresentationActive()) return blockMutationInDemo("Remover DND");
    return this.post<void>("/painel-agentes/remove-dnd/", {});
  }
}

export const agentAuthApi = new AgentAuthApiService();
```

> **Por que funciona o login:** `withPresentation(..., "post", credentials)` → `presentationClient.post("/painel-agentes/login/", credentials)` → `handleSpecialPost` → `handleOperatorPost` devolve `{ data: { token: "demo-agent-token", data: AgentUser } }`. O `result.data?.token` existe → `setEzcallAgentToken` grava. O `AgentAuthProvider.login()` então chama `check()` (mock) e seta o user. Sem mexer no provider.

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros. (Confirme que `withPresentation` é exportado de `./base` — está em `base.ts:265`.)

- [ ] **Step 3: Checkpoint** — Task 5 passou no `tsc`.

---

## Task 6: Early-return estático no socket (`use-agent-socket.ts`)

**Files:**
- Modify: `src/hooks/use-agent-socket.ts`

- [ ] **Step 1: Inspecionar o topo do hook e o retorno**

Abrir `src/hooks/use-agent-socket.ts`. Localizar:
- o início do corpo do hook (após a linha que faz `const { user, logout } = useAgentAuth();`);
- o objeto de retorno (≈ linhas 455-467) para copiar **exatamente** os nomes/tipos dos 12 campos.

- [ ] **Step 2: Adicionar imports e o early-return**

No topo do arquivo, garantir o import do gate:

```ts
import { isPresentationActive } from "@/lib/presentation/gate";
```

Inserir, **imediatamente após** `const { user, logout } = useAgentAuth();` e **antes de qualquer outro hook** (`useState`/`useRef`/`useEffect`/`useReconnectingWebSocket`):

```ts
  // Modo apresentação: estado vivo sintético fixo, SEM abrir WebSocket.
  // (isPresentationActive é estável na sessão do operador → não viola a Regra
  // dos Hooks: o branch é o mesmo em todos os renders desta sessão.)
  if (isPresentationActive()) {
    return {
      connectionStatus: "connected" as const,
      deviceState: "NOT_INUSE" as const,
      eventStatus: false as const,
      pageLocked: false,
      eventLocked: false,
      eventLate: false,
      dndAlert: false,
      dismissDndAlert: () => {},
      dialerRingingCall: null,
      dialerAnsweredCall: null,
      clearDialerAnsweredCall: () => {},
    };
  }
```

> ⚠️ **Ajuste os literais ao tipo real** do retorno (Step 1). Se `connectionStatus`/`deviceState`/`eventStatus` forem tipados por aliases (`ConnectionStatus`, `AgentDeviceState`, `AgentSocketEventStatus | false`), os valores acima já são membros válidos — mas confirme que **todos os 12 campos** estão presentes e nenhum a mais. Se o ponto após `useAgentAuth()` já tiver hooks antes dele, mover o branch para o topo absoluto do corpo do hook (logo após pegar `user`).

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros. (Erros aqui = mismatch entre o objeto sintético e o tipo de retorno do hook — alinhar campo a campo.)

- [ ] **Step 4: Checkpoint** — Task 6 passou no `tsc`.

---

## Task 7: Guards de mutação no operador

**Files:**
- Modify: `src/lib/api/operator.ts`
- Modify: `src/modules/operator/tabulation-modal.tsx`

- [ ] **Step 1: Guards em `operator.ts`**

Em `src/lib/api/operator.ts`, adicionar no topo (após o import de `./base`):

```ts
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";
```

Prefixar o guard em cada um dos 7 métodos de mutação. **Atenção aos type params** de `blockMutationInDemo<T>`: `stopPause`/`removeDND`/`makeCall`/`hangupCall` têm retorno **rico** (não `void`), então o `T` precisa casar o tipo de `data` do método, senão o `tsc` acusa incompatibilidade de retorno. Corpos reais (de `operator.ts:40-86`) com os guards:

```ts
  async startPause(data: { pause_id: string }) {
    if (isPresentationActive()) return blockMutationInDemo("Iniciar pausa");
    return this.post<void>("/painel-agentes/pause/", data);
  }

  async stopPause() {
    if (isPresentationActive())
      return blockMutationInDemo<{ held_for_tabulation?: boolean; pending_count?: number }>("Encerrar pausa");
    return this.post<{
      held_for_tabulation?: boolean;
      pending_count?: number;
    }>("/painel-agentes/unpause/", {});
  }

  async unlock(data: { username: string; password: string }) {
    if (isPresentationActive()) return blockMutationInDemo("Desbloquear");
    return this.post<void>("/painel-agentes/unlock/", data);
  }

  async unlockRequest(data: UnlockRequestData) {
    if (isPresentationActive()) return blockMutationInDemo("Solicitar desbloqueio");
    return this.post<void>("/painel-agentes/unlock-request/", data);
  }

  async removeDND() {
    if (isPresentationActive())
      return blockMutationInDemo<{
        success: boolean;
        message?: string;
        held_for_tabulation?: boolean;
        pending_count?: number;
      }>("Remover DND");
    return this.post<{
      success: boolean;
      message?: string;
      held_for_tabulation?: boolean;
      pending_count?: number;
    }>("/painel-agentes/remove-dnd/", {});
  }

  async makeCall(number: string) {
    if (isPresentationActive())
      return blockMutationInDemo<{ success: boolean; message: string }>("Discar");
    return this.post<{ success: boolean; message: string }>(
      "/painel-agentes/make-call/",
      { number },
    );
  }

  async hangupCall() {
    if (isPresentationActive())
      return blockMutationInDemo<{ success: boolean; message: string }>("Desligar chamada");
    return this.post<{ success: boolean; message: string }>(
      "/painel-agentes/hangup/",
      {},
    );
  }
```

> O tipo local `UnlockRequestData` já existe em `operator.ts:15-17` — não redefinir. Os métodos GET do mesmo arquivo (`getLastCalls`/`getLastEvents`/`getPauseList`/`getPhoneList`) **não** recebem guard nem `withPresentation`: a tela consome esses dados via hooks SWR (`use-operator.ts`), que já passam pelo `swrFetcher` interceptado. (Se algum desses getters vier a ser chamado fora do SWR no futuro, aí sim envolver com `withPresentation`.)

- [ ] **Step 2: Guard no `postTabulation`**

Em `src/modules/operator/tabulation-modal.tsx`, na função `postTabulation` (≈ linha 59), adicionar imports no topo:

```ts
import { isPresentationActive } from "@/lib/presentation/gate";
import { blockMutationInDemo } from "@/lib/presentation/mutations";
```

E como primeira linha da função `postTabulation`:

```ts
  async function postTabulation(path: string, body: Record<string, unknown>) {
    if (isPresentationActive()) {
      blockMutationInDemo("Tabular chamada");
      return { ok: false, status: 403, json: { message: "[demo] mutation blocked" } };
    }
    // ...corpo existente (fetch real)...
  }
```

> O retorno deve casar o shape que o chamador espera (`{ ok, status, json }` — ver `tabulation-modal.tsx:59-72`). O `blockMutationInDemo` aqui é usado só pelo toast (ignoramos o `ApiResponse` que ele devolve).

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Checkpoint** — Task 7 passou no `tsc`.

---

## Task 8: Verificação end-to-end (Playwright em `localhost:88`)

**Files:** nenhum (validação).

> Pré-requisito: dev server do front já roda em `localhost:3000` (proxiado por nginx em `localhost:88`). **Acessar SEMPRE `http://localhost:88`** (cookie `EZCALL` / `SameSite=Lax` bloqueia a porta 3000 no Chrome).

- [ ] **Step 1: Ligar o modo apresentação**

Logar como admin (`admin`/`admin`) em `http://localhost:88/login` → abrir o menu do usuário no Sidebar → clicar "Modo apresentação" (deve mostrar "ATIVO"). Confirmar que o banner âmbar "Modo apresentação ativo" aparece no topo.

- [ ] **Step 2: Login mock do operador**

Navegar para `http://localhost:88/operator/login` → digitar **qualquer** usuário/senha → Entrar.
Expected: entra no `/operator/dashboard` como **Ana Silva** (ramal 1001); sem redirect de volta ao login.

- [ ] **Step 3: Conferir o núcleo populado**

Verificar visualmente (snapshot/screenshot):
- "Resumo do dia" com KPIs (Total/Atendidas/Não atendidas/TMA) e gráfico com barras;
- "Jornada de trabalho" (heatmap) preenchido;
- "Últimos eventos" listando LOGIN + pausas;
- abrir a lista de pausas (deve mostrar Almoço/Banheiro/Reunião/...).

- [ ] **Step 4: Conferir rail de chamadas + lista telefônica**

- Rail "Chamadas de hoje" com linhas (nome do lead, telefone, desfecho ✓/✕); itens do discador com âmbar "Tabular";
- "Ver todas" → filtro pill `Todas · Discador · Manuais` muda a lista;
- Abrir "Lista telefônica" → contatos com nome/ramal/telefone.

- [ ] **Step 5: Conferir discador/tabulação**

- "Agendadas" lista callbacks (2 com badge de atraso);
- "A tabular" lista pendências;
- Clicar numa pendência/agendada → modal de tabulação abre **populado** (lead, campos, desfechos) + aba/seção Histórico com itens.

- [ ] **Step 6: Conferir bloqueio de mutações**

Clicar em: Iniciar pausa, Discar (callback), Desligar, **Salvar** no modal de tabulação, Salvar perfil, Remover DND.
Expected: cada um exibe toast "A ação ... não é simulada em modo apresentação." e **nada muda**.

- [ ] **Step 7: Network limpo**

Abrir DevTools → Network. Recarregar `/operator/dashboard`.
Expected: **zero** requisições a `/ezcall/api/painel-agentes/*` com status real (todas interceptadas) e **zero** conexão WebSocket (`ez-call-agent-ws`). O indicador de status WS não aparece.

- [ ] **Step 8: Não-regressão (modo desligado)**

Voltar ao admin → desligar "Modo apresentação". Acessar o painel do operador com credenciais reais.
Expected: login real, WS real conecta, dados reais, mutações reais — comportamento idêntico ao de antes desta feature.

- [ ] **Step 9: Checkpoint final** — todas as seções populadas, mutações bloqueadas, network limpo, sem regressão. Feature completa (NÃO commitada — projeto não é git).

---

## Notas para o executor

- **Ordem das tasks importa:** 1 (util) → 2/3 (factory) → 4 (handler) → 5 (auth) → 6 (socket) → 7 (guards) → 8 (e2e). O handler depende da factory; o auth depende do handler+util; os guards dependem do util.
- **Determinismo:** todos os builders usam seeds fixos; nunca introduza `Math.random()` sem seed (quebraria a estabilidade entre polls).
- **Fail-closed:** se uma seção ficar vazia na verificação, é sinal de path não coberto no handler — comparar o path real (DevTools Network, antes de ligar a demo) com os matchers de `handleOperatorGet`.
- **Pós-implementação:** atualizar a seção "Docs vivos" do `ez-call-frontend/CLAUDE.md` e `docs/AGENT_PANEL_EVENTS.md` (nota: em modo apresentação o socket não conecta), e gravar uma memória de projeto.
