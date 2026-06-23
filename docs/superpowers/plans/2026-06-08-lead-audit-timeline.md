# Timeline de auditoria do lead (admin) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recomendado) ou executing-plans para implementar task-a-task. Steps usam checkbox (`- [ ]`).

**Goal:** No detalhe da campanha (admin), clicar num lead abre um SlideOver read-only com a timeline das tentativas daquele lead (data/hora, status, número, agente/ramal, desfecho).

**Architecture:** 1 endpoint PHP read-only (`GET /dialer/campaigns/{id}/leads/{lead_id}/attempts`) que lê `dialer_campaign_call_attempts` do lead com join de agente + disposition; frontend abre um `SlideOver` com timeline montada de componentes existentes (`Card`/`Badge` + pill `OUTCOME_META`). Read-only.

**Tech Stack:** ez-call-api (PHP 7.4 Slim 4 + Eloquent), ez-call-frontend (Next 16 + React 19 + SWR + Tailwind). Spec: `docs/superpowers/specs/2026-06-08-lead-audit-timeline-design.md`.

**Gates de verificação (este projeto NÃO tem unit runner):**
- Frontend: `npx tsc --noEmit` (gate obrigatório) + `npm run lint`. Sem jest/vitest — verificação funcional é visual (usuário). NÃO precisa `ds:update` (nada de catalogado muda).
- Backend: `php -l <arquivo>` + smoke `curl` (precisa token admin — área `dialer`).

---

## File Structure

**Criar:**
- `src/hooks/use-dialer-lead-attempts.ts` — hook SWR simples (não-paginado, key condicional).
- `src/modules/dialer/campaign-detail/lead-timeline-sheet.tsx` — SlideOver + timeline + item + helpers locais.

**Modificar:**
- `App/Model/Dialer/DialerCampaignCallAttempt.php` — relações read-only `agent()` + `disposition()`.
- `App/Controller/DialerCampaignLeadController.php` — método `attempts()`.
- `App/Config/routes.php` — rota `GET /dialer/campaigns/{id}/leads/{lead_id}/attempts`.
- `src/types/dialer.ts` — tipo `DialerLeadAttempt`.
- `src/lib/api/dialer.ts` — método `getLeadAttempts`.
- `src/modules/dialer/leads/lead-table.tsx` — prop `onRowClick?` + `onClick` na Row + cursor.
- `src/modules/dialer/campaign-detail/tab-leads.tsx` — estado do lead selecionado + render do SlideOver.

---

## Task 1 — Backend: relações read-only no model de attempts

**Files:** Modify `ez-call-api/App/Model/Dialer/DialerCampaignCallAttempt.php`

- [ ] **Step 1: Adicionar as duas relações belongsTo** (NÃO tocar `$fillable` — relações são read-only)

Inserir dentro da classe, após o bloco `$casts`:
```php
    public function agent()
    {
        return $this->belongsTo(\App\Model\EzCall\Agent::class, 'agent_id');
    }

    public function disposition()
    {
        return $this->belongsTo(DialerCampaignDisposition::class, 'disposition_id');
    }
```

- [ ] **Step 2: Verificar sintaxe**

Run: `docker exec ez-call-api php -l App/Model/Dialer/DialerCampaignCallAttempt.php`
Expected: `No syntax errors detected`

- [ ] **Step 3: Commit** (somente se o usuário pedir — caso contrário, não commitar)

---

## Task 2 — Backend: endpoint `attempts()` + rota

**Files:**
- Modify `ez-call-api/App/Controller/DialerCampaignLeadController.php` (novo método)
- Modify `ez-call-api/App/Config/routes.php` (nova rota, após a linha de `/{id}/leads`)

- [ ] **Step 1: Adicionar `use` do model de attempts no topo do controller** (junto dos outros `use App\Model\Dialer\...`)
```php
use App\Model\Dialer\DialerCampaignCallAttempt;
```

- [ ] **Step 2: Adicionar o método `attempts()`** ao final da classe `DialerCampaignLeadController` (espelha `index()`, mas read-only, sem paginação, ordem cronológica asc)
```php
    /**
     * GET /dialer/campaigns/{id}/leads/{lead_id}/attempts
     * Timeline read-only das tentativas do lead (auditoria). Ordem cronológica asc.
     */
    public function attempts($request, $response, $args)
    {
        $campaignId = $args['id'] ?? false;
        $leadId     = $args['lead_id'] ?? false;

        $leadOk = DialerCampaignLead::where('id', $leadId)
            ->where('campaign_id', $campaignId)
            ->exists();
        if (!$leadOk) {
            return $response->withJson(['message' => 'Lead não encontrado'], 404);
        }

        $items = DialerCampaignCallAttempt::with(['agent:id,name,extension', 'disposition'])
            ->where('campaign_id', $campaignId)
            ->where('lead_id', $leadId)
            ->select([
                'id', 'campaign_id', 'lead_id', 'phone_id', 'agent_id', 'extension',
                'phone', 'phone_normalized', 'status', 'failure_reason', 'disposition_id',
                'recycle_id', 'started_at', 'answered_at', 'ended_at',
                'talk_seconds', 'total_seconds', 'hangup_cause',
            ])
            ->orderBy('started_at', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        return $response->withJson($items->toArray());
    }
```

- [ ] **Step 3: Registrar a rota** em `App/Config/routes.php`, dentro do grupo `/campaigns`, **logo após** a linha `$campaignGroup->get('/{id}/leads', ...)`:
```php
        $campaignGroup->get('/{id}/leads/{lead_id}/attempts', [DialerCampaignLeadController::class, 'attempts']);
```
(SEM barra final — Slim é estrito. O grupo `/dialer` já tem `PermissionMiddleware('dialer')`.)

- [ ] **Step 4: Verificar sintaxe + recarregar**

Run: `docker exec ez-call-api php -l App/Controller/DialerCampaignLeadController.php && docker exec ez-call-api php -l App/Config/routes.php`
Expected: `No syntax errors detected` nos dois.
(Se a rota não responder, `docker restart ez-call-api`.)

- [ ] **Step 5: Smoke — RED depois GREEN** (precisa token admin da área `dialer`; obter via login admin do ambiente)

```bash
# 1) token admin (ajuste credenciais do ambiente):
TOKEN=$(curl -s -X POST http://localhost:88/ezcall/api/auth/ \
  -H 'Content-Type: application/json' \
  -d '{"username":"<admin>","password":"<senha>"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')

# 2) attempts do lead 10 da campanha 1 (homologado: attempts 12/13/14 = NO_ANSWER/AGENT_NO_ANSWER):
curl -s http://localhost:88/ezcall/api/dialer/campaigns/1/leads/10/attempts \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```
Expected GREEN: array com 3 itens em ordem asc; cada um `"status":"NO_ANSWER"`, `"failure_reason":"AGENT_NO_ANSWER"`, `"extension":"6666"`, `"agent":null`, `"disposition":null`.
Lead inexistente → `curl .../leads/999999/attempts` → 404 `{"message":"Lead não encontrado"}`.

- [ ] **Step 6: Commit** (somente se o usuário pedir)

---

## Task 3 — Frontend: tipo `DialerLeadAttempt` + método de API

**Files:**
- Modify `src/types/dialer.ts`
- Modify `src/lib/api/dialer.ts`

- [ ] **Step 1: Adicionar o tipo** ao final de `src/types/dialer.ts` (reusa `Disposition` já existente)
```ts
/** Agente resolvido (join read-only) numa tentativa do discador. */
export interface DialerLeadAttemptAgent {
  id: number;
  name: string | null;
  extension: string | null;
}

/** Uma tentativa de chamada do lead — linha da timeline de auditoria (read-only). */
export interface DialerLeadAttempt {
  id: number;
  campaign_id: number;
  lead_id: number;
  phone_id: number | null;
  agent_id: number | null;
  extension: string | null;           // ramal que tocou (presente mesmo em não-atendida)
  phone: string;
  phone_normalized: string;
  status: string;                     // ORIGINATED|RINGING|ANSWERED|FINISHED|NO_ANSWER|BUSY|...
  failure_reason: string | null;      // AGENT_NO_ANSWER | ABANDONED_IN_QUEUE | ...
  disposition_id: number | null;
  recycle_id: number | null;
  started_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
  talk_seconds: number;
  total_seconds: number;
  hangup_cause: string | null;
  agent: DialerLeadAttemptAgent | null;   // join: null quando agent_id é null
  disposition: Disposition | null;        // join: traz as flags p/ flagsToOutcome
}
```

- [ ] **Step 2: Adicionar o método** em `src/lib/api/dialer.ts` (espelha `getCampaignOverview`; sem paginação). Garantir `DialerLeadAttempt` no import de tipos do topo.
```ts
  async getLeadAttempts(campaignId: string | number, leadId: string | number) {
    const path = `/dialer/campaigns/${campaignId}/leads/${leadId}/attempts`;
    return withPresentation<DialerLeadAttempt[]>(
      () => this.get<DialerLeadAttempt[]>(path),
      path,
      "get",
    );
  }
```

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

## Task 4 — Frontend: hook `useDialerLeadAttempts`

**Files:** Create `src/hooks/use-dialer-lead-attempts.ts`

- [ ] **Step 1: Criar o hook** (SWR simples, key condicional — só busca quando aberto e com ids)
```ts
"use client";

/**
 * useDialerLeadAttempts
 *
 * Busca read-only das tentativas (attempts) de um lead para a timeline de auditoria.
 * Não-paginado: o conjunto por-lead é pequeno e limitado.
 *
 * @module hooks/use-dialer-lead-attempts
 */

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type { DialerLeadAttempt } from "@/types/dialer";

export function useDialerLeadAttempts(
  campaignId: string | number | null,
  leadId: number | null,
  enabled: boolean,
) {
  const key =
    enabled && campaignId != null && leadId != null
      ? `/dialer/campaigns/${campaignId}/leads/${leadId}/attempts`
      : null;

  const { data, error, isLoading } = useSWR<DialerLeadAttempt[]>(key, swrFetcher);

  return {
    attempts: data ?? [],
    isLoading: !!key && isLoading,
    error: error ? "Falha ao carregar o histórico do lead." : null,
  };
}
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

## Task 5 — Frontend: SlideOver + timeline + item

**Files:** Create `src/modules/dialer/campaign-detail/lead-timeline-sheet.tsx`

- [ ] **Step 1: Criar o componente completo** (SlideOver default import; Badge named; Card via barrel; pill via `flagsToOutcome`+`OUTCOME_META`)
```tsx
"use client";

/**
 * LeadTimelineSheet
 *
 * SlideOver read-only com a timeline de tentativas de um lead (auditoria).
 * Agrupa por rodada de reciclagem; desfecho via pill de disposition ou AGENT_NO_ANSWER.
 *
 * @module modules/dialer/campaign-detail/lead-timeline-sheet
 */

import SlideOver from "@/components/SlideOver";
import { Badge } from "@/components/Badge";
import { Card } from "@/components";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { History } from "lucide-react";
import { useDialerLeadAttempts } from "@/hooks/use-dialer-lead-attempts";
import { flagsToOutcome, OUTCOME_META } from "./disposition-outcome";
import type { DialerLeadAttempt, Lead } from "@/types/dialer";

interface LeadTimelineSheetProps {
  campaignId: string | number;
  lead: Lead | null;          // lead da linha clicada (header sem fetch extra)
  isOpen: boolean;
  onClose: () => void;
}

/** Pill de STATUS do attempt (paleta semântica: sucesso=verde, falha=âmbar, em-voo=neutro). */
const STATUS_PILL: Record<string, string> = {
  ANSWERED: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  FINISHED: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  NO_ANSWER: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  BUSY: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  CONGESTION: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  CANCELED: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  FAILED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};
const STATUS_PILL_DEFAULT = "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";

function fmtDateTime(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s.replace(" ", "T")); // "2026-06-08 13:02:55.000" → ISO-safe (Safari)
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

function fmtDuration(sec: number): string {
  if (!sec || sec <= 0) return "0s";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m${s.toString().padStart(2, "0")}s` : `${s}s`;
}

/** Agente legível: nome (ramal) se atendeu; senão "ramal N". */
function agentLabel(a: DialerLeadAttempt): string {
  if (a.agent?.name) return `${a.agent.name}${a.extension ? ` (${a.extension})` : ""}`;
  if (a.extension) return `ramal ${a.extension}`;
  return "—";
}

/** Agrupa attempts (já em ordem asc) por recycle_id, preservando a ordem de primeira aparição. */
function groupByRecycle(attempts: DialerLeadAttempt[]) {
  const groups: { key: string; label: string; items: DialerLeadAttempt[] }[] = [];
  const index = new Map<string, number>();
  for (const a of attempts) {
    const key = a.recycle_id == null ? "original" : `r${a.recycle_id}`;
    if (!index.has(key)) {
      index.set(key, groups.length);
      groups.push({
        key,
        label: a.recycle_id == null ? "Rodada original" : `Reciclagem #${a.recycle_id}`,
        items: [],
      });
    }
    groups[index.get(key)!].items.push(a);
  }
  return groups;
}

function TimelineItem({ attempt }: { attempt: DialerLeadAttempt }) {
  // Desfecho: disposition (pill colorido) > AGENT_NO_ANSWER ("agente não atendeu") > failure_reason/status cru.
  let outcome: { label: string; cls: string };
  if (attempt.disposition) {
    const meta = OUTCOME_META[flagsToOutcome(attempt.disposition)];
    outcome = { label: attempt.disposition.name || meta.label, cls: meta.pillClass };
  } else if (attempt.failure_reason === "AGENT_NO_ANSWER") {
    outcome = { label: "agente não atendeu", cls: STATUS_PILL_DEFAULT };
  } else {
    outcome = { label: attempt.failure_reason || attempt.status, cls: STATUS_PILL_DEFAULT };
  }

  const answered = !!attempt.answered_at;
  const dur = answered
    ? `fala ${fmtDuration(attempt.talk_seconds)}`
    : `${fmtDuration(attempt.total_seconds)}`;

  return (
    <Card className="p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{fmtDateTime(attempt.started_at)}</span>
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_PILL[attempt.status] ?? STATUS_PILL_DEFAULT}`}>
          {attempt.status}
        </span>
      </div>
      <div className="mt-1 text-sm font-medium">{attempt.phone}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>{agentLabel(attempt)}</span>
        <span aria-hidden>·</span>
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full font-medium ${outcome.cls}`}>
          {outcome.label}
        </span>
        <span aria-hidden>·</span>
        <span>{dur}</span>
      </div>
    </Card>
  );
}

export function LeadTimelineSheet({ campaignId, lead, isOpen, onClose }: LeadTimelineSheetProps) {
  const { attempts, isLoading, error } = useDialerLeadAttempts(campaignId, lead?.id ?? null, isOpen);
  const groups = groupByRecycle(attempts);

  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      title="Histórico do lead"
      subtitle={lead?.name ?? undefined}
      width="lg"
    >
      <div className="flex h-full flex-col gap-4">
        {lead && (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm">
            <div className="font-medium">{lead.name || "(sem nome)"}</div>
            <div className="text-xs text-muted-foreground">
              {[lead.document, lead.status, `${lead.attempts_count} tentativa(s)`]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
        )}

        {isLoading && (
          <div className="space-y-2">
            <SkeletonBar className="h-16 w-full" />
            <SkeletonBar className="h-16 w-full" />
            <SkeletonBar className="h-16 w-full" />
          </div>
        )}

        {!isLoading && error && (
          <EmptyState icon={History} title="Erro" description={error} />
        )}

        {!isLoading && !error && attempts.length === 0 && (
          <EmptyState icon={History} title="Sem tentativas" description="Este lead ainda não foi discado." />
        )}

        {!isLoading && !error && groups.map((g) => (
          <div key={g.key} className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {g.label}
            </div>
            {g.items.map((a) => (
              <TimelineItem key={a.id} attempt={a} />
            ))}
          </div>
        ))}
      </div>
    </SlideOver>
  );
}
```

- [ ] **Step 2: Verificar tipos + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros. (Se `EmptyState`/`SkeletonBar`/`Card`/`SlideOver`/`Badge` reclamarem de path, conferir o import exato em `lead-table.tsx` e `operator-calls-slideover.tsx` e alinhar. `Badge` ficou importado mas pode não ser usado — se o lint acusar import não usado, remover a linha do `Badge`.)

---

## Task 6 — Frontend: linha clicável + render do SlideOver

**Files:**
- Modify `src/modules/dialer/leads/lead-table.tsx`
- Modify `src/modules/dialer/campaign-detail/tab-leads.tsx`

- [ ] **Step 1: `lead-table.tsx` — adicionar prop `onRowClick`** na interface:
```tsx
interface LeadTableProps {
  leads: Lead[];
  isLoading?: boolean;
  currentSort?: { sortBy: string; sortOrder: "ASC" | "DESC" };
  onSort?: (sortBy: string, sortOrder: "ASC" | "DESC") => void;
  onRowClick?: (lead: Lead) => void;   // novo
}
```

- [ ] **Step 2: `lead-table.tsx` — tornar a Row clicável** (o `DataTableRow` já repassa `onClick`/`className` ao `<tr>`). Localizar `<DataTable.Row key={lead.id}>` (na `leads.map`) e trocar por:
```tsx
            <DataTable.Row
              key={lead.id}
              onClick={onRowClick ? () => onRowClick(lead) : undefined}
              className={onRowClick ? "cursor-pointer" : undefined}
            >
```
(Adicionar `onRowClick` à desestruturação das props do componente.)

- [ ] **Step 3: `tab-leads.tsx` — estado do lead selecionado + render do SlideOver.** Adicionar imports:
```tsx
import { useState } from "react";
import { LeadTimelineSheet } from "../campaign-detail/lead-timeline-sheet";
import type { Lead } from "@/types/dialer";
```
(ajustar o path relativo de `lead-timeline-sheet` conforme a localização de `tab-leads.tsx`; ela está em `campaign-detail/`, então o import é `"./lead-timeline-sheet"`.)

Dentro do componente, adicionar estado:
```tsx
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
```
Passar `onRowClick={setSelectedLead}` para o `<LeadTable ... />` existente, e renderizar o sheet (usar o `campaignId` que a tab já recebe/usa para `useDialerLeads`):
```tsx
      <LeadTimelineSheet
        campaignId={campaignId}
        lead={selectedLead}
        isOpen={selectedLead !== null}
        onClose={() => setSelectedLead(null)}
      />
```

- [ ] **Step 4: Verificar tipos + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 5: Verificação visual (usuário)** — acessar via `localhost:88`, ir em Discador → campanha → aba Leads, clicar num lead com tentativas (ex.: campanha 1, lead 10). Conferir: SlideOver abre, header do lead, grupo "Rodada original" com as 3 não-atendidas mostrando **"agente não atendeu"**, datas/horas e "ramal 6666". Estado vazio e loading OK.

- [ ] **Step 6: Commit** (somente se o usuário pedir)

---

## Self-review do plano
- **Cobertura do spec:** endpoint read-only asc ✓ (T2); relações agent/disposition ✓ (T1); SlideOver + timeline local sem catálogo ✓ (T5); agrupamento por recycle ✓ (T5 `groupByRecycle`); desfecho via OUTCOME_META + AGENT_NO_ANSWER ✓ (T5 `TimelineItem`); linha clicável ✓ (T6); tipo + API ✓ (T3); hook ✓ (T4).
- **Consistência de tipos:** `DialerLeadAttempt` (T3) ↔ select do endpoint (T2) ↔ uso no item (T5) batem (status/failure_reason/extension/agent/disposition/recycle_id/started_at/talk_seconds/total_seconds).
- **Sem placeholders:** todo step com código real ou comando exato. Pontos de "conferir path do import" são instruções concretas (mirror de arquivo existente), não TODOs.
