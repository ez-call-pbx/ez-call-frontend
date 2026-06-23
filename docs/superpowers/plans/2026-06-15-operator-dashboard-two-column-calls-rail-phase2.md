# Painel do Operador — Fase 2: unificação das chamadas de hoje — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir a fonte da lista "Chamadas de hoje" (rail + Dialog "Ver todas") do dado-só-discador (Fase 1) por um endpoint novo que lista TODAS as chamadas do agente hoje (recebidas + originadas + internas) a partir de `call_processed`, marcando quais vieram do discador, com filtro `Todas · Discador · Manuais`.

**Architecture:** Backend novo `GET /painel-agentes/calls/today` no `ez-call-api` lê `call_processed` (conn `data_reports`) escopado por `extension` + hoje, e correlaciona com `dialer_campaign_call_attempts` (banco `ezcall`, mesmo servidor MySQL → join cross-DB com prefixo `ezcall.` hardcoded, padrão já usado por `DashboardReportService`) para trazer `from_dialer`/`campaign_name`/`lead_name`/`attempt_id`/`needs_tabulation`. O frontend troca o hook da lista, adiciona uma row própria (`OperatorTodayCallRow`) e o filtro de origem; chamadas de discador pendentes seguem clicáveis para tabular (a `TabulationModal` só consome `attempt_id`/`lead_name`/`phone`/`campaign_name`).

**Tech Stack:** PHP 7.4 + Slim 4 + Eloquent/Capsule (`DB::connection('data_reports')`); Next.js 14 + TS + SWR.

**⚠️ Convenções (sem git; PHP 7.4; restart pós-edição):**
- Workspace **não é git** — sem commits. Gate frontend: `npx tsc --noEmit` limpo + Playwright em `http://localhost:88`. Gate backend: a query roda no MySQL + (quando possível) curl autenticado.
- **PHP 7.4** no container — NÃO usar sintaxe PHP 8 (`str_contains`, enums, named args, `readonly`, constructor promotion). Arrow `fn()` e null-coalescing são OK.
- **Após editar `.php` em `ez-call-api/App/`, `docker restart ez-call-api`** (o built-in server não revalida via bind mount de forma confiável). Sintoma: curl devolve comportamento antigo apesar do arquivo já alterado.
- Responder ao usuário sempre em PT-BR.

**Spec:** `docs/superpowers/specs/2026-06-15-operator-dashboard-two-column-calls-rail-design.md` · **Fase 1:** `.../plans/2026-06-15-operator-dashboard-two-column-calls-rail-phase1.md`

---

## Fatos do backend (confirmados na exploração)

- **Extension da sessão:** `$session = $request->getAttribute('session'); $extension = $session['data']['extension'] ?? false;` (padrão de `AgentPanelController::getLastCalls`, `:717`).
- **Janela "hoje":** `$startDt = \Carbon\Carbon::now()->toDateString() . ' 00:00:00'; $endExclusive = date('Y-m-d H:i:s', strtotime('+1 second'));` (mesmo de `getLastCalls`; o PHP do container já roda no fuso `America/Sao_Paulo`, e `call_processed.calldate` é local → sem conversão extra).
- **`call_processed` (conn `data_reports`)** colunas relevantes: `id, type, uniqueid, linkedid, queue_id, calldate, src, dst, extension, answered, disposition, duration, billsec`.
- **Cross-DB join VIÁVEL** (mesmo servidor MySQL): padrão literal em `DashboardReportService.php:502` → `DB::connection('data_reports')->table('call_processed')->join('ezcall.agents as a', ...)`. Qualifica `ezcall.` hardcoded.
- **`dialer_campaign_call_attempts`** (banco `ezcall`): colunas de correlação `asterisk_uniqueid` / `asterisk_linkedid` (com prefixo `asterisk_`), `campaign_id`, `lead_id`, `disposition_id`, `status`, `id`. Campanha = `ezcall.dialer_campaigns(id,name)`; lead = `ezcall.dialer_campaign_leads(id,name)`.
- **Helpers da base `Controller`:** `$this->paginationParam($request, 20)` e `App\Util\Paginate::shape($lengthAwarePaginator)` → `{data, pagination:{page,limit,total,totalPages,hasNext,hasPrev}}`.
- **`TabulationModal` (frontend)** source `attempt` usa só `call.attempt_id`, `call.lead_name`, `call.phone`, `call.campaign_name`.

---

## Task 1: Endpoint `GET /painel-agentes/calls/today` (backend)

**Files:**
- Modify: `ez-call-api/App/Controller/AgentPanelController.php` (novo método `callsToday` + imports `DB`/`Paginate` se faltarem)
- Modify: `ez-call-api/App/Config/routes.php` (rota nova no grupo `/painel-agentes`, após `device-state`)

- [ ] **Step 1: Garantir imports no topo do `AgentPanelController.php`**

Verifique o bloco `use` no topo. Se não existirem, adicione (perto dos outros `use`):

```php
use Illuminate\Database\Capsule\Manager as DB;
use App\Util\Paginate;
```

`Carbon` já é usado em `getLastCalls` (não precisa adicionar). Confirme com: `grep -n "use Illuminate\\\\Database\\\\Capsule\\\\Manager\|use App\\\\Util\\\\Paginate\|use Carbon" App/Controller/AgentPanelController.php`.

- [ ] **Step 2: Adicionar o método `callsToday` ao `AgentPanelController`**

Adicione este método dentro da classe (perto de `getLastCalls`):

```php
/**
 * Chamadas de HOJE do agente logado (recebidas + originadas + internas), a partir
 * de call_processed (conn data_reports). Marca quais vieram do discador via
 * correlação com ezcall.dialer_campaign_call_attempts (uniqueid/linkedid).
 *
 * Query params: ?origin=all|dialer|manual (default all), ?page, ?limit.
 *
 * Caveat de freshness: call_processed é repovoado pelo ez-call-report-generate a
 * cada ~10 min → a lista pode ter lag de até ~10 min (mesmo lag dos resumos/dashboards).
 */
public function callsToday($request, $response, $args)
{
  $session   = $request->getAttribute('session');
  $extension = $session['data']['extension'] ?? false;
  if (!$extension) {
    return $response->withJson(['message' => 'Sessão de agente inválida'], 401);
  }

  $page   = (int) $request->getParam('page', 1);
  $limit  = $this->paginationParam($request, 20);
  $origin = $request->getParam('origin', 'all'); // all | dialer | manual

  $startDt      = \Carbon\Carbon::now()->toDateString() . ' 00:00:00';
  $endExclusive = date('Y-m-d H:i:s', strtotime('+1 second'));

  // Predicado de correlação com o attempt do discador (mesmo servidor MySQL → ezcall.*).
  $match = '(dca.asterisk_uniqueid = cp.uniqueid OR dca.asterisk_linkedid = cp.linkedid)';
  $existsExpr = "EXISTS (SELECT 1 FROM ezcall.dialer_campaign_call_attempts dca WHERE $match)";

  $base = DB::connection('data_reports')->table('call_processed as cp')
    ->where('cp.extension', $extension)
    ->where('cp.calldate', '>=', $startDt)
    ->where('cp.calldate', '<', $endExclusive)
    ->whereIn('cp.type', ['INCOMING', 'OUTGOING', 'ANSWEREDINQUEUE', 'INTERNALIN', 'INTERNALOUT']);

  if ($origin === 'dialer') {
    $base->whereRaw($existsExpr);
  } elseif ($origin === 'manual') {
    $base->whereRaw("NOT $existsExpr");
  }

  // Subqueries correlacionadas pegam o attempt casado mais recente (ORDER BY dca.id DESC).
  // Volume pequeno (1 agente / 1 dia, página de 20) → custo aceitável.
  $columns = [
    'cp.id',
    'cp.type',
    'cp.uniqueid',
    'cp.linkedid',
    'cp.calldate',
    'cp.src',
    'cp.dst',
    'cp.duration',
    'cp.billsec',
    'cp.disposition',
    DB::raw("(SELECT dca.id FROM ezcall.dialer_campaign_call_attempts dca WHERE $match ORDER BY dca.id DESC LIMIT 1) as attempt_id"),
    DB::raw("(SELECT (dca.disposition_id IS NULL AND dca.status IN ('ANSWERED','FINISHED')) FROM ezcall.dialer_campaign_call_attempts dca WHERE $match ORDER BY dca.id DESC LIMIT 1) as needs_tabulation"),
    DB::raw("(SELECT c.name FROM ezcall.dialer_campaign_call_attempts dca JOIN ezcall.dialer_campaigns c ON c.id = dca.campaign_id WHERE $match ORDER BY dca.id DESC LIMIT 1) as campaign_name"),
    DB::raw("(SELECT l.name FROM ezcall.dialer_campaign_call_attempts dca JOIN ezcall.dialer_campaign_leads l ON l.id = dca.lead_id WHERE $match ORDER BY dca.id DESC LIMIT 1) as lead_name"),
  ];

  $paginator = (clone $base)
    ->orderByDesc('cp.calldate')
    ->orderByDesc('cp.id')
    ->paginate($limit, $columns, 'page', $page);

  $inTypes = ['INCOMING', 'ANSWEREDINQUEUE', 'INTERNALIN'];
  $paginator->getCollection()->transform(function ($r) use ($inTypes) {
    $direction = in_array($r->type, $inTypes, true) ? 'in' : 'out';
    $attemptId = $r->attempt_id !== null ? (int) $r->attempt_id : null;
    return [
      'id'                => (int) $r->id,
      'type'              => $r->type,
      'direction'         => $direction,
      'calldate'          => $r->calldate,
      'peer_number'       => $direction === 'in' ? $r->src : $r->dst,
      'duration'          => (int) $r->duration,
      'billsec'           => (int) $r->billsec,
      'disposition'       => $r->disposition,
      'from_dialer'       => $attemptId !== null,
      'campaign_name'     => $r->campaign_name,
      'lead_name'         => $r->lead_name,
      'attempt_id'        => $attemptId,
      'needs_tabulation'  => (bool) $r->needs_tabulation,
      'recording_file_id' => $r->uniqueid ?: $r->linkedid,
    ];
  });

  return $response->withJson(Paginate::shape($paginator));
}
```

- [ ] **Step 3: Registrar a rota**

Em `ez-call-api/App/Config/routes.php`, no grupo `$app->group('/painel-agentes', ...)`, logo após a linha `$group->get('/device-state/', [AgentPanelController::class, 'getDeviceState']);`, adicione (SEM barra final, como `device-state`):

```php
  $group->get('/calls/today', [AgentPanelController::class, 'callsToday']);
```

- [ ] **Step 4: Restart + validar o SQL cross-DB direto no MySQL (gate independente de auth)**

```bash
docker restart ez-call-api
```

Valide a query crítica (cross-DB join) direto no banco, escolhendo um ramal real com chamadas hoje (troque `8888` e a data se preciso). Use as credenciais do `.env-dev`:

```bash
docker exec ez-call-mysql sh -lc 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" reports -e "
SELECT cp.id, cp.type, cp.calldate,
  (SELECT dca.id FROM ezcall.dialer_campaign_call_attempts dca
     WHERE dca.asterisk_uniqueid = cp.uniqueid OR dca.asterisk_linkedid = cp.linkedid
     ORDER BY dca.id DESC LIMIT 1) AS attempt_id
FROM call_processed cp
WHERE cp.extension = \"8888\"
  AND cp.calldate >= CURDATE()
  AND cp.type IN (\"INCOMING\",\"OUTGOING\",\"ANSWEREDINQUEUE\",\"INTERNALIN\",\"INTERNALOUT\")
ORDER BY cp.calldate DESC LIMIT 10;"'
```

Expected: a query **roda sem erro** (sem `ERROR 1146 table doesn't exist` nem erro de acesso cross-DB) e devolve linhas (ou vazio se o ramal não teve chamadas hoje). Se der erro de acesso a `ezcall.*`, o usuário do `data_reports` não enxerga o banco `ezcall` — PARAR e escalar (o pressuposto de mesmo-servidor/permissão falhou).

- [ ] **Step 5 (opcional, se houver sessão de agente): validar o endpoint HTTP**

Se você tiver um token de agente (cookie EZCALL ou Bearer `ezcall_agent_token` de uma sessão de operador logada), confirme o shape:

```bash
curl -s "http://localhost:88/ezcall/api/painel-agentes/calls/today?origin=all&limit=5" \
  -H "Authorization: Bearer <AGENT_TOKEN>" | head -c 1200
```

Expected: JSON `{data:[{id,type,direction,peer_number,from_dialer,campaign_name,...}], pagination:{...}}`. Sem token, pule este step — a validação visual final (Task 4 / Playwright logado) cobre o HTTP.

---

## Task 2: Tipo + hook no frontend

**Files:**
- Modify: `ez-call-frontend/src/types/dialer.ts` (novo tipo `OperatorTodayCall`)
- Create: `ez-call-frontend/src/hooks/use-operator-calls.ts` (hook `useMyCallsToday`)

- [ ] **Step 1: Adicionar o tipo `OperatorTodayCall`**

No fim de `src/types/dialer.ts`, adicione:

```ts
/**
 * Chamada de hoje do operador (endpoint unificado `/painel-agentes/calls/today`).
 * Recebida/originada/interna a partir de `call_processed`, com flag de discador.
 */
export interface OperatorTodayCall {
  id: number;
  type: string;
  direction: "in" | "out";
  calldate: string;
  peer_number: string | null;
  duration: number;
  billsec: number;
  disposition: string | null;
  from_dialer: boolean;
  campaign_name: string | null;
  lead_name: string | null;
  attempt_id: number | null;
  needs_tabulation: boolean;
  recording_file_id: string | null;
}

export type OperatorCallsOrigin = "all" | "dialer" | "manual";
```

- [ ] **Step 2: Criar o hook `useMyCallsToday`**

Crie `src/hooks/use-operator-calls.ts` (espelha o estilo direto-SWR de `use-dialer-calls.ts`):

```ts
/**
 * Hook das chamadas de HOJE do operador (endpoint unificado `/painel-agentes/calls/today`).
 * Recebidas + originadas + internas a partir de `call_processed`, com flag de discador
 * e filtro de origem (Todas/Discador/Manuais). Espelha o estilo direto-SWR de
 * `use-dialer-calls.ts` (rota `/painel-agentes/*`, agent token via `swrFetcher`).
 *
 * @module hooks/use-operator-calls
 */

"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type { OperatorTodayCall, OperatorCallsOrigin } from "@/types/dialer";
import type { PaginationState } from "@/hooks/use-pagination";

interface MyCallsTodayResponse {
  data: OperatorTodayCall[];
  pagination: PaginationState;
}

export function useMyCallsToday(
  origin: OperatorCallsOrigin = "all",
  page = 1,
  limit = 20,
) {
  const { data, error, isLoading, mutate } = useSWR<MyCallsTodayResponse>(
    `/painel-agentes/calls/today?origin=${origin}&page=${page}&limit=${limit}`,
    swrFetcher,
    { refreshInterval: 30000, revalidateOnFocus: true },
  );
  return {
    calls: data?.data ?? [],
    pagination: data?.pagination,
    isLoading,
    error,
    mutate,
  };
}
```

- [ ] **Step 3: tsc**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: 0 erros.

---

## Task 3: Row unificada `OperatorTodayCallRow`

**Files:**
- Modify: `ez-call-frontend/src/modules/operator/operator-call-rows.tsx` (adicionar `OperatorTodayCallRow`; remover `CallRow`, que deixa de ser usada)

- [ ] **Step 1: Adicionar `OperatorTodayCallRow` e remover `CallRow`**

Em `operator-call-rows.tsx`: **remova** a função `CallRow` (e os imports que ficarem órfãos — `DialerAgentCall`, `AlertCircle` só se não forem mais usados) e **adicione** a row unificada. Mantenha `ScheduledRow` intacta. Resultado dos imports + nova row:

```tsx
"use client";

import { Badge } from "@/components/Badge";
import type {
  DialerAgentScheduledCall,
  OperatorTodayCall,
} from "@/types/dialer";
import { formatDateTimeOnlyPtBR, sec2time } from "@/lib/formatters";
import {
  Phone,
  CalendarClock,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";

/**
 * Uma chamada de hoje (log unificado). Direção por ícone (↘ recebida / ↗ originada).
 * Tag "Discador" quando `from_dialer`. Pendente de tabulação (discador) → âmbar +
 * clicável → `onTabulate` (abre a `TabulationModal`).
 */
export function OperatorTodayCallRow({
  call,
  onTabulate,
}: {
  call: OperatorTodayCall;
  onTabulate: (c: OperatorTodayCall) => void;
}) {
  const pending = call.from_dialer && call.needs_tabulation && call.attempt_id !== null;
  const time = (call.calldate || "").slice(11, 16); // "HH:MM" de "YYYY-MM-DD HH:MM:SS"
  const title = call.lead_name || call.peer_number || "—";
  const DirIcon = call.direction === "in" ? ArrowDownLeft : ArrowUpRight;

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
          <DirIcon
            className={`h-3.5 w-3.5 shrink-0 ${
              call.direction === "in" ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600 dark:text-blue-400"
            }`}
          />
          {title}
          {call.from_dialer && (
            <Badge
              variant="secondary"
              className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border-indigo-300 dark:border-indigo-600"
            >
              Discador
            </Badge>
          )}
          {pending && (
            <Badge
              variant="secondary"
              className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-600"
            >
              Tabular
            </Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {time} &middot; {call.peer_number || "—"}
          {call.campaign_name ? ` · ${call.campaign_name}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-xs text-muted-foreground flex items-center gap-1">
        <Phone className="h-3.5 w-3.5" /> {sec2time(call.billsec)}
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

> `call.calldate` vem cru como `YYYY-MM-DD HH:MM:SS` → `.slice(11,16)` extrai `HH:MM` (confirmado). `sec2time` já é usado no dashboard. `formatDateTimeOnlyPtBR` segue sendo usado pela `ScheduledRow` (por isso continua no import).

- [ ] **Step 2: tsc**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: 0 erros (e nenhuma referência órfã a `CallRow`).

---

## Task 4: Trocar a fonte na rail + Dialog + filtro + tabulação inline

**Files:**
- Modify: `ez-call-frontend/src/modules/operator/operator-calls-rail.tsx` (`TodayCallsPanel` usa `useMyCallsToday` + `OperatorTodayCallRow`)
- Modify: `ez-call-frontend/src/modules/operator/operator-calls-dialog.tsx` (usa `useMyCallsToday` + filtro pill + `OperatorTodayCallRow` + nota de lag)
- Modify: `ez-call-frontend/src/modules/operator/operator-dashboard.tsx` (tabular a partir do log unificado + matcher SWR do `TabulationModal`)

- [ ] **Step 1: `TodayCallsPanel` (rail) consome o endpoint unificado**

Em `operator-calls-rail.tsx`:
1. Trocar o import de hook: remover `useMyDialerCalls` do import de `@/hooks/use-dialer-calls` (manter `useMyScheduledDialerCalls`); adicionar `import { useMyCallsToday } from "@/hooks/use-operator-calls";`.
2. Trocar o import de row: `import { OperatorTodayCallRow, ScheduledRow } from "./operator-call-rows";` (remover `CallRow`).
3. Trocar o tipo do callback: `import type { DialerAgentScheduledCall, OperatorTodayCall } from "@/types/dialer";` (remover `DialerAgentCall`).
4. Reescrever `TodayCallsPanel` e a prop `onTabulate` de `OperatorCallsRail`:

```tsx
interface RailProps {
  onTabulate: (call: OperatorTodayCall) => void;
  onTabulateScheduled: (scheduled: DialerAgentScheduledCall) => void;
}
```

```tsx
function TodayCallsPanel({
  onTabulate,
}: {
  onTabulate: (c: OperatorTodayCall) => void;
}) {
  const { calls, isLoading } = useMyCallsToday("all", 1);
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
          <OperatorTodayCallRow key={c.id} call={c} onTabulate={onTabulate} />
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
```

(`OperatorCallsRail` segue passando `onTabulate`/`onTabulateScheduled` aos painéis, sem outra mudança.)

- [ ] **Step 2: tsc parcial** (vai acusar o Dialog até a próxima edição — ok seguir)

Run: `npx tsc --noEmit` — pode reportar erro em `operator-calls-dialog.tsx` (prop `onTabulate` agora `OperatorTodayCall`); resolvido no Step 3.

- [ ] **Step 3: `OperatorCallsDialog` — fonte unificada + filtro + lag**

Reescreva `operator-calls-dialog.tsx`:

```tsx
/**
 * OperatorCallsDialog — "Ver todas" as chamadas de hoje (lista completa paginada).
 *
 * Lê o endpoint unificado `/painel-agentes/calls/today` (recebidas + originadas +
 * internas, com flag de discador) e filtra por origem: Todas · Discador · Manuais.
 *
 * @module modules/operator/operator-calls-dialog
 */

"use client";

import { useState } from "react";
import { Dialog, Tabs } from "@/components";
import Pagination from "@/components/Pagination";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { useMyCallsToday } from "@/hooks/use-operator-calls";
import type { OperatorTodayCall, OperatorCallsOrigin } from "@/types/dialer";
import { OperatorTodayCallRow } from "./operator-call-rows";
import { PhoneOff } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  onTabulate: (call: OperatorTodayCall) => void;
}

const ORIGIN_TABS: { value: OperatorCallsOrigin; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "dialer", label: "Discador" },
  { value: "manual", label: "Manuais" },
];

export function OperatorCallsDialog({ open, onClose, onTabulate }: Props) {
  const [origin, setOrigin] = useState<OperatorCallsOrigin>("all");
  const [page, setPage] = useState(1);
  const { calls, pagination, isLoading } = useMyCallsToday(origin, page);

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title="Chamadas de hoje"
      maxWidth="2xl"
    >
      <div className="mb-3">
        <Tabs
          variant="pill"
          value={origin}
          onValueChange={(v) => {
            setOrigin(v as OperatorCallsOrigin);
            setPage(1);
          }}
        >
          <Tabs.List>
            {ORIGIN_TABS.map((t) => (
              <Tabs.Trigger key={t.value} value={t.value}>
                {t.label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs>
      </div>
      <div className="space-y-2">
        {isLoading &&
          Array.from({ length: 5 }).map((_, i) => (
            <SkeletonBar key={i} className="h-12 w-full" />
          ))}
        {!isLoading && calls.length === 0 && (
          <EmptyState
            icon={PhoneOff}
            compact
            title="Nenhuma chamada"
            description="Sem chamadas para este filtro hoje."
          />
        )}
        {calls.map((c) => (
          <OperatorTodayCallRow
            key={c.id}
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
      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        As chamadas podem levar alguns minutos para aparecer aqui.
      </p>
    </Dialog>
  );
}
```

> API do `Tabs` confirmada — compound Radix, idêntica ao uso em `modules/settings/processing-logs-modal.tsx:129`: `<Tabs value onValueChange variant="pill"><Tabs.List><Tabs.Trigger value>…`. Sem `Tabs.Content` (é filtro puro; a lista renderiza fora do `<Tabs>`).

- [ ] **Step 4: Dashboard — tabular a partir do log unificado + matcher SWR**

Em `operator-dashboard.tsx`:

1. A `<aside>` passa um adaptador no `onTabulate` que converte `OperatorTodayCall` → o objeto mínimo que a `TabulationModal` (source attempt) consome (`attempt_id`, `lead_name`, `phone`, `campaign_name`). Só chama quando há `attempt_id` (pendente de tabulação):

```tsx
<OperatorCallsRail
  onTabulate={(call) => {
    if (call.attempt_id == null) return;
    setTabulating({
      attempt_id: call.attempt_id,
      lead_name: call.lead_name,
      phone: call.peer_number,
      campaign_name: call.campaign_name,
    } as DialerAgentCall);
  }}
  onTabulateScheduled={(scheduled) => setTabulatingScheduled(scheduled)}
/>
```

> O `as DialerAgentCall` é intencional: a `TabulationModal` (`tabulation-modal.tsx:200,230-232`) só lê esses 4 campos do `source.call`; o resto do form vem de `useTabulationForm(attempt_id)`. Mantém `DialerAgentCall` como tipo do estado `tabulating` (sem tocar na modal).

2. No `onSaved` do `<TabulationModal>` (`:445-456`), adicionar a chave do endpoint novo ao matcher de revalidação:

```tsx
globalMutate(
  (key) =>
    typeof key === "string" &&
    (key.startsWith("/painel-agentes/dialer/my-calls") ||
      key.startsWith("/painel-agentes/dialer/my-scheduled") ||
      key.startsWith("/painel-agentes/calls/today")),
  undefined,
  { revalidate: true },
);
```

- [ ] **Step 5: tsc + validação visual Playwright**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: 0 erros.

Playwright em `http://localhost:88` (operador logado):
1. Rail "Chamadas de hoje" agora mostra **recebidas + originadas + internas** (ícone ↘/↗), com tag "Discador" nas do discador.
2. "Ver todas →" abre o Dialog com o filtro pill **Todas · Discador · Manuais**; trocar filtro recarrega a lista e reseta a página.
3. Rodapé do Dialog mostra a nota de lag.
4. Uma chamada de discador pendente (tag "Tabular", âmbar) é clicável → abre a `TabulationModal`; salvar revalida a lista.
5. Chamadas não-discador são read-only (sem ação).

Screenshot do estado para o usuário.

---

## Self-review (preenchido)

- **Cobertura do spec (Fase 2):** endpoint `call_processed` + extension + hoje + tipos (Task 1) ✓ · flag discador via correlação `asterisk_uniqueid`/`linkedid` (Task 1) ✓ · filtro `origin` all/dialer/manual (Task 1 + Task 4 Step 3) ✓ · troca de fonte rail + Dialog (Task 4) ✓ · direção por ícone, tag Discador (Task 3) ✓ · tabulação inline preservada das pendentes (Task 1 expõe `attempt_id`/`needs_tabulation`; Task 4 adapta) ✓ · lag documentado na UI (Task 4 Step 3) ✓ · matcher SWR atualizado (Task 4 Step 4) ✓.
- **Placeholders:** nenhum — código completo. As 2 verificações pendentes foram **resolvidas**: `calldate` cru `YYYY-MM-DD HH:MM:SS` (`.slice(11,16)`); `Tabs` compound Radix com `value`/`onValueChange` (confirmado em `processing-logs-modal.tsx`).
- **Consistência de tipos:** `OperatorTodayCall` definido na Task 2 e usado idêntico em Task 3 (row) e Task 4 (rail/dialog/dashboard); hook retorna `{calls, pagination, isLoading}` igual ao consumo; shape do backend (Task 1 transform) casa campo-a-campo com o tipo TS (`from_dialer`/`attempt_id`/`needs_tabulation`/`peer_number`/`recording_file_id`).

## Riscos / atenção

- **Permissão cross-DB:** se o usuário MySQL da conn `data_reports` não tiver `SELECT` em `ezcall.*`, o join falha (Task 1 Step 4 detecta antes do frontend). Mitigação: é o mesmo padrão de `DashboardReportService` (que já roda em prod), então a permissão deve existir.
- **Performance das subqueries correlacionadas:** 4 por linha da página (20). Volume de 1 agente/1 dia é pequeno. Se `dialer_campaign_call_attempts` for grande e `asterisk_uniqueid`/`asterisk_linkedid` não tiverem índice, o filtro `origin=dialer/manual` (EXISTS sobre todas as candidatas) pode ficar lento — medir; índice é follow-up de ops, fora deste plano.
- **Lag ~10 min** (call_processed) — esperado e rotulado na UI.
- **`Tabs` (compound Radix) e `calldate.slice(11,16)`** — assinatura/formato já confirmados (sem ressalva pendente).
```
