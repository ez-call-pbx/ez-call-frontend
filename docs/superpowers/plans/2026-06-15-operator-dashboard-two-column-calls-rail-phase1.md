# Painel do Operador — Layout 2 colunas + rail de chamadas (Fase 1) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reestruturar o corpo do painel do operador em duas colunas (esquerda ~70% com o dashboard atual intacto, rail direita ~30% sticky com Agendadas no topo + Últimas chamadas), aposentando o botão "Minhas chamadas" e o SlideOver.

**Architecture:** Só frontend (Fase 1). Recompõe componentes existentes: as duas seções do `OperatorCallsSlideOver` migram para `OperatorCallsRail` (rail) + `OperatorCallsDialog` ("Ver todas"); as rows são extraídas para `operator-call-rows.tsx` (reuso). A lista é alimentada pelo dado **existente** do discador (`useMyDialerCalls` / `useMyScheduledDialerCalls`) — a unificação recebida+originada é Fase 2 (plano separado).

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind, SWR. Componentes do barrel `@/components` (`Card`, `Dialog`, `Badge`, `Pagination`) e `@/modules/common` (`EmptyState`, `SkeletonBar`).

**⚠️ Convenções deste repo (NÃO há git):** o workspace **não é repositório git** — não há passos de `git commit`. O gate de cada task é **`npx tsc --noEmit` limpo** (obrigatório) + validação visual via **Playwright em `http://localhost:88`** (não 3000 — cookie EZCALL). O frontend dev já roda (HMR); **não suba o dev server**. Não há test runner unitário no frontend deste projeto — a validação é tsc + Playwright, seguindo o padrão do projeto (não inventar testes unitários). Responder ao usuário sempre em PT-BR.

**Spec:** `docs/superpowers/specs/2026-06-15-operator-dashboard-two-column-calls-rail-design.md`

---

## Estrutura de arquivos

| Arquivo | Responsabilidade | Ação |
|---|---|---|
| `src/modules/operator/operator-call-rows.tsx` | `CallRow` (chamada discador) + `ScheduledRow` (agendada) compactas, reusadas por rail e Dialog | **Criar** |
| `src/modules/operator/operator-calls-dialog.tsx` | Dialog "Ver todas" — lista completa paginada das chamadas de hoje | **Criar** |
| `src/modules/operator/operator-calls-rail.tsx` | `OperatorCallsRail` = `ScheduledCallsPanel` (topo) + `TodayCallsPanel` (6 + "Ver todas") | **Criar** |
| `src/modules/operator/operator-dashboard.tsx` | Grid 70/30, container 1600, remove botão + SlideOver + estado `callsOpen`, monta `<aside>` | **Modificar** |
| `src/modules/operator/operator-calls-slideover.tsx` | Conteúdo migrado para rail + Dialog | **Deletar** |

---

## Task 1: Extrair as rows compartilhadas (`operator-call-rows.tsx`)

**Files:**
- Create: `src/modules/operator/operator-call-rows.tsx`

As rows vêm do `operator-calls-slideover.tsx:35-131` (idênticas), com **um ajuste de copy** para caber em 30%: o texto pendente "bloqueia novas chamadas" vira só "tabular".

- [ ] **Step 1: Criar o arquivo com as duas rows**

```tsx
/**
 * Rows de chamadas do operador — compartilhadas entre a rail e o Dialog "Ver todas".
 *
 * `CallRow` — uma chamada do discador (pendente de tabulação fixada/clicável → abre
 * `TabulationModal`; tabulada read-only). `ScheduledRow` — uma chamada AGENDADA
 * (callback PENDING); clicar abre a tabulação. Extraídas do antigo
 * `operator-calls-slideover` para reuso.
 *
 * @module modules/operator/operator-call-rows
 */

"use client";

import { Badge } from "@/components/Badge";
import type { DialerAgentCall, DialerAgentScheduledCall } from "@/types/dialer";
import { formatDateTimeOnlyPtBR } from "@/lib/formatters";
import { Phone, Clock, AlertCircle, CalendarClock } from "lucide-react";

export function CallRow({
  call,
  onTabulate,
}: {
  call: DialerAgentCall;
  onTabulate: (c: DialerAgentCall) => void;
}) {
  const pending = call.needs_tabulation;
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
        pending
          ? "border-amber-300 bg-amber-500/5 cursor-pointer hover:bg-amber-500/10 dark:border-amber-600"
          : "border-border bg-card"
      }`}
      onClick={pending ? () => onTabulate(call) : undefined}
      role={pending ? "button" : undefined}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-medium truncate">
          <Phone className="h-3.5 w-3.5 shrink-0 opacity-60" />
          {call.lead_name || call.phone}
          {pending && (
            <Badge
              variant="secondary"
              className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-600"
            >
              Sem tabulação
            </Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {call.campaign_name} &middot; {call.phone}
          {call.answered_at ? ` · ${call.answered_at}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-xs text-muted-foreground flex items-center gap-1">
        {pending ? (
          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <AlertCircle className="h-3.5 w-3.5" /> tabular
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />{" "}
            {call.disposition_name || call.status}
          </span>
        )}
      </div>
    </div>
  );
}

export function ScheduledRow({
  call,
  onTabulate,
}: {
  call: DialerAgentScheduledCall;
  onTabulate: (c: DialerAgentScheduledCall) => void;
}) {
  return (
    <div
      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
        call.overdue
          ? "border-amber-300 bg-amber-500/5 hover:bg-amber-500/10 dark:border-amber-600"
          : "border-border bg-card hover:bg-secondary/60"
      }`}
      onClick={() => onTabulate(call)}
      role="button"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-medium truncate">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 opacity-60" />
          {call.lead_name || call.phone || "Lead"}
          {call.overdue && (
            <Badge
              variant="secondary"
              className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-600"
            >
              Atrasada
            </Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {call.campaign_name}
          {call.phone ? ` · ${call.phone}` : ""}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          Agendada: {formatDateTimeOnlyPtBR(call.scheduled_at)}
          {call.disposition_name ? ` · ${call.disposition_name}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-xs text-muted-foreground flex items-center gap-1">
        <Phone className="h-3.5 w-3.5" /> Discar
      </div>
    </div>
  );
}
```

- [ ] **Step 2: tsc limpo**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros (arquivo novo importado por ninguém ainda; valida tipos `DialerAgentCall`/`DialerAgentScheduledCall` e `formatDateTimeOnlyPtBR`).

---

## Task 2: Dialog "Ver todas" (`operator-calls-dialog.tsx`)

**Files:**
- Create: `src/modules/operator/operator-calls-dialog.tsx`

Reusa `CallRow` (Task 1) + `useMyDialerCalls(page)` paginado. `Dialog maxWidth="2xl"` (800px). Loading com `SkeletonBar`, vazio com `EmptyState`.

- [ ] **Step 1: Criar o arquivo**

```tsx
/**
 * OperatorCallsDialog — "Ver todas" as chamadas de hoje (lista completa paginada).
 *
 * Fase 1: lê o dado existente do discador (`useMyDialerCalls`). A unificação com
 * recebidas/originadas + filtro Todas/Discador/Manuais chega na Fase 2 (troca a
 * fonte de dados deste componente).
 *
 * @module modules/operator/operator-calls-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components";
import Pagination from "@/components/Pagination";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { useMyDialerCalls } from "@/hooks/use-dialer-calls";
import type { DialerAgentCall } from "@/types/dialer";
import { CallRow } from "./operator-call-rows";
import { PhoneOff } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  onTabulate: (call: DialerAgentCall) => void;
}

export function OperatorCallsDialog({ open, onClose, onTabulate }: Props) {
  const [page, setPage] = useState(1);
  const { calls, pagination, isLoading } = useMyDialerCalls(page);

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title="Chamadas de hoje"
      maxWidth="2xl"
    >
      <div className="space-y-2">
        {isLoading &&
          Array.from({ length: 5 }).map((_, i) => (
            <SkeletonBar key={i} className="h-12 w-full" />
          ))}
        {!isLoading && calls.length === 0 && (
          <EmptyState
            icon={PhoneOff}
            compact
            title="Nenhuma chamada hoje"
            description="As chamadas do dia aparecem aqui."
          />
        )}
        {calls.map((c) => (
          <CallRow
            key={c.attempt_id}
            call={c}
            onTabulate={(call) => {
              onTabulate(call);
              onClose();
            }}
          />
        ))}
      </div>
      {pagination && pagination.totalPages > 1 && (
        <div className="pt-3">
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            alwaysVisible={false}
          />
        </div>
      )}
    </Dialog>
  );
}
```

- [ ] **Step 2: tsc limpo**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros. (Confirma props do `Dialog` — `onOpenChange` aceita `() => void`, como em `Confirm` — e do `Pagination`.)

---

## Task 3: A rail (`operator-calls-rail.tsx`)

**Files:**
- Create: `src/modules/operator/operator-calls-rail.tsx`

Duas seções em `Card`s: **Agendadas** (topo, contagem + badge vermelho de atrasadas) e **Chamadas de hoje** (6 recentes + "Ver todas →" abrindo o Dialog da Task 2).

- [ ] **Step 1: Criar o arquivo**

```tsx
/**
 * OperatorCallsRail — rail direita do painel do operador (coluna de "agir agora").
 *
 * Topo: `ScheduledCallsPanel` (chamadas AGENDADAS do dia — compromissos; badge
 * vermelho quando há atrasada). Abaixo: `TodayCallsPanel` (as 6 últimas chamadas
 * de hoje + "Ver todas →" abrindo `OperatorCallsDialog`).
 *
 * Fase 1: dado vem do discador (`useMyScheduledDialerCalls` / `useMyDialerCalls`).
 * As ações (discar/desligar/tabular) vivem na `TabulationModal`, aberta pelos
 * callbacks `onTabulate`/`onTabulateScheduled` levantados na dashboard.
 *
 * @module modules/operator/operator-calls-rail
 */

"use client";

import { useState } from "react";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import {
  useMyDialerCalls,
  useMyScheduledDialerCalls,
} from "@/hooks/use-dialer-calls";
import type { DialerAgentCall, DialerAgentScheduledCall } from "@/types/dialer";
import { CallRow, ScheduledRow } from "./operator-call-rows";
import { OperatorCallsDialog } from "./operator-calls-dialog";
import { CalendarClock, PhoneCall, PhoneOff, CalendarX } from "lucide-react";

interface RailProps {
  onTabulate: (call: DialerAgentCall) => void;
  onTabulateScheduled: (scheduled: DialerAgentScheduledCall) => void;
}

function ScheduledCallsPanel({
  onTabulateScheduled,
}: {
  onTabulateScheduled: (s: DialerAgentScheduledCall) => void;
}) {
  const { scheduled, isLoading } = useMyScheduledDialerCalls(1);
  const overdueCount = scheduled.filter((s) => s.overdue).length;

  return (
    <Card variant="default">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <CalendarClock className="h-4 w-4 opacity-70" />
          Agendadas
          {scheduled.length > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              ({scheduled.length})
            </span>
          )}
        </h3>
        {overdueCount > 0 && (
          <Badge
            variant="secondary"
            className="bg-red-500/15 text-red-700 dark:text-red-400 border-red-300 dark:border-red-600"
          >
            {overdueCount} atrasada{overdueCount > 1 ? "s" : ""}
          </Badge>
        )}
      </div>
      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {isLoading &&
          Array.from({ length: 2 }).map((_, i) => (
            <SkeletonBar key={i} className="h-14 w-full" />
          ))}
        {!isLoading && scheduled.length === 0 && (
          <EmptyState
            icon={CalendarX}
            compact
            title="Nenhuma agendada"
            description="Sem chamadas agendadas para hoje."
          />
        )}
        {scheduled.map((s) => (
          <ScheduledRow
            key={s.callback_id}
            call={s}
            onTabulate={onTabulateScheduled}
          />
        ))}
      </div>
    </Card>
  );
}

function TodayCallsPanel({
  onTabulate,
}: {
  onTabulate: (c: DialerAgentCall) => void;
}) {
  const { calls, isLoading } = useMyDialerCalls(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const recent = calls.slice(0, 6);

  return (
    <Card variant="default">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <PhoneCall className="h-4 w-4 opacity-70" />
          Chamadas de hoje
        </h3>
      </div>
      <div className="space-y-2">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => (
            <SkeletonBar key={i} className="h-12 w-full" />
          ))}
        {!isLoading && recent.length === 0 && (
          <EmptyState
            icon={PhoneOff}
            compact
            title="Nenhuma chamada hoje"
            description="As chamadas do dia aparecem aqui."
          />
        )}
        {recent.map((c) => (
          <CallRow key={c.attempt_id} call={c} onTabulate={onTabulate} />
        ))}
      </div>
      {recent.length > 0 && (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="mt-3 w-full rounded-lg border border-border py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
        >
          Ver todas →
        </button>
      )}
      <OperatorCallsDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onTabulate={onTabulate}
      />
    </Card>
  );
}

export function OperatorCallsRail({
  onTabulate,
  onTabulateScheduled,
}: RailProps) {
  return (
    <div className="space-y-4">
      <ScheduledCallsPanel onTabulateScheduled={onTabulateScheduled} />
      <TodayCallsPanel onTabulate={onTabulate} />
    </div>
  );
}
```

- [ ] **Step 2: tsc limpo**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros. (Confirma que `Card` aceita `variant="default"` + children; `Badge variant="secondary"`; ícones `CalendarX`/`PhoneOff` existem em lucide-react.)

---

## Task 4: Integrar a rail no dashboard + grid 70/30 (`operator-dashboard.tsx`)

**Files:**
- Modify: `src/modules/operator/operator-dashboard.tsx` (imports, estado, header, `<main>`, overlays)

### 4a — Imports

- [ ] **Step 1: Trocar imports do SlideOver/Badge/PhoneCall pela rail**

Em `operator-dashboard.tsx:12-25`, remover `PhoneCall,` da lista de ícones lucide (continua `Phone` para os KPI cards):

```tsx
import {
  Phone,
  Clock,
  PauseCircle,
  BookOpen,
  LogOut,
  User,
  ChevronDown,
  Sun,
  Moon,
  Bell,
  BellOff,
} from "lucide-react";
```

Trocar o import do SlideOver (`:47`) pela rail:

```tsx
import { OperatorCallsRail } from "./operator-calls-rail";
```

Remover o import `useMyDialerCalls` (`:33`) e o import `Badge` (`:53`) — ambos só serviam ao botão removido. Confirme com busca que `Badge` não é usado em nenhum outro ponto do arquivo antes de remover.

### 4b — Estado e hook do botão

- [ ] **Step 2: Remover estado `callsOpen` e o hook `pendingCount`**

Remover `:70` `const [callsOpen, setCallsOpen] = useState(false);` e `:79` `const { pendingCount } = useMyDialerCalls(1);`. Manter `tabulating`/`tabulatingScheduled` (`:72-75`) — a rail os alimenta.

### 4c — Header: remover o botão "Minhas chamadas"

- [ ] **Step 3: Apagar o `<Button>` "Minhas chamadas"**

Remover o bloco `:202-213` inteiro (do `<Button variant="outline" onClick={() => setCallsOpen(true)} ...>` até o `</Button>`). O primeiro filho da `<div>` direita do header passa a ser o `<PauseSelector>`.

### 4d — `<main>`: grid 70/30 + container 1600

- [ ] **Step 4: Alargar os dois containers para 1600**

`operator-dashboard.tsx:189` (header inner) e `:343` (main): trocar `max-w-7xl` por `max-w-[1600px]` (mantendo `mx-auto px-4 sm:px-6`).

- [ ] **Step 5: Converter o `<main>` em grid e embrulhar o conteúdo atual na coluna esquerda**

Substituir a abertura do `<main>` (`:343`) e o fechamento (`:423`). O conteúdo atual (`ScheduleDisplay`, os 3 KPIs, `WorkJourneyChart`, `DailySummary`, `LastEvents` — `:344-422`) fica **inalterado**, apenas movido para dentro do `<div>` da coluna esquerda. A `<aside>` com a rail é adicionada como segunda coluna:

```tsx
      {/* Main content — grid 70/30: esquerda = dashboard atual; rail = agir agora */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-6">
          {/* ↓↓↓ CONTEÚDO ATUAL INALTERADO (Schedule, KPIs, Jornada, Resumo, Eventos) ↓↓↓ */}
          <Card variant="default">
            <ScheduleDisplay user={user} />
          </Card>

          {/* ... os 3 KPI cards, <Card title="Jornada de Trabalho">, <DailySummary/>,
              <Card title="Últimos Eventos"> permanecem exatamente como estão ... */}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
          <OperatorCallsRail
            onTabulate={(call) => setTabulating(call)}
            onTabulateScheduled={(scheduled) => setTabulatingScheduled(scheduled)}
          />
        </aside>
      </main>
```

> Nota de responsividade: abaixo de `xl` (1280px) cai para 1 coluna e a rail vai **abaixo** do dashboard (ordem do DOM) — operadores usam desktop, então é fallback. Mover "Agendadas" para o topo no mobile via `order` é follow-up trivial se pedirem.
>
> Nota de sticky: `xl:top-20` (80px) é uma folga sob o header sticky; se o header crescer/encolher, ajustar esse valor e o `calc(100vh-6rem)`. Validar no Step 7.

### 4e — Overlays: remover o SlideOver

- [ ] **Step 6: Apagar o `<OperatorCallsSlideOver>`**

Remover o bloco `:425-433` (comentário + `<OperatorCallsSlideOver ... />`). **Manter** `<TabulationModal>` (`:438-458`), `<DialerIncomingCard>` (`:463`), `<PhoneListDialog>` e demais overlays — intactos.

- [ ] **Step 7: tsc limpo + validação visual Playwright**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros (nenhuma referência remanescente a `callsOpen`/`setCallsOpen`/`PhoneCall`/`Badge`/`OperatorCallsSlideOver`/`useMyDialerCalls`).

Playwright em `http://localhost:88` (logar no painel do operador — credenciais de agente do ambiente dev):
1. Tela carrega em **duas colunas** no desktop largo (esquerda dashboard, rail à direita).
2. Header **não** tem mais o botão "Minhas chamadas"; status/pausa/lista telefônica/menu presentes.
3. Rail mostra "Agendadas" no topo e "Chamadas de hoje" abaixo; se houver agendada atrasada, badge vermelho "N atrasada(s)".
4. Rolar a coluna esquerda → a rail permanece visível (sticky).
5. "Ver todas →" abre o Dialog com a lista paginada; fecha no X/backdrop.
6. Clicar numa agendada / numa chamada pendente abre a `TabulationModal` (mesmo comportamento de antes).
7. Encolher a janela < 1280px → empilha em 1 coluna sem quebra de layout.

Tirar screenshot do estado desktop para o usuário revisar.

---

## Task 5: Deletar o SlideOver órfão

**Files:**
- Delete: `src/modules/operator/operator-calls-slideover.tsx`

- [ ] **Step 1: Confirmar que ninguém mais importa o SlideOver**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && grep -rn "operator-calls-slideover\|OperatorCallsSlideOver" src/`
Expected: nenhuma ocorrência (após Task 4 o dashboard já não importa).

- [ ] **Step 2: Deletar o arquivo**

Run: `rm src/modules/operator/operator-calls-slideover.tsx`

- [ ] **Step 3: tsc limpo**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros.

---

## Self-review (preenchido)

- **Cobertura do spec (Fase 1):** container 1600 (Task 4 Step 4) ✓ · grid 70/30 sticky (4 Step 5) ✓ · Agendadas no topo com contagem/atrasadas substituindo o badge do botão (Task 3) ✓ · Últimas 6 + "Ver todas" Dialog (Task 3 + 2) ✓ · estados loading/vazio com `SkeletonBar`/`EmptyState` (Tasks 2,3) ✓ · aposenta botão + SlideOver (Task 4 Step 3/6, Task 5) ✓ · ações de tabulação preservadas via callbacks levantados (Task 4 Step 5) ✓.
- **Placeholders:** nenhum — todo arquivo novo tem código completo; remoções referenciam linhas exatas do estado atual do arquivo.
- **Consistência de tipos:** `CallRow`/`ScheduledRow` (Task 1) reusadas em Dialog (2) e rail (3) com a mesma assinatura; `onTabulate: (call: DialerAgentCall) => void` e `onTabulateScheduled: (s: DialerAgentScheduledCall) => void` idênticos do dashboard até a rail; `Dialog onOpenChange` recebe `() => void` (mesmo padrão do `Confirm`); `useMyDialerCalls`/`useMyScheduledDialerCalls` retornam `{ calls|scheduled, pagination, isLoading }` conforme `use-dialer-calls.ts`.

## Fora de escopo (Fase 2 — plano separado)

Endpoint `GET /painel-agentes/calls/today` (call_processed + join discador via `EXISTS`), troca da fonte do `TodayCallsPanel`/`OperatorCallsDialog`, filtro `Todas · Discador · Manuais`, rótulo de lag ~10 min. Detalhado no spec.
