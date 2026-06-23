# Painel do operador — "Minhas chamadas" do discador + tabulação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao operador um SlideOver no painel listando suas chamadas do discador (pendentes de tabulação no topo + histórico read-only) e um modal para tabular as pendentes, destravando o agente.

**Architecture:** Relação chamada↔agente por **`extension` da sessão** (não `agent_id`, que está NULL). Backend = 1 endpoint novo no `DialerTabulationController` (PHP) + alinhar o gate de tabulação para `extension`; reusa `show`/`save`. Frontend = `SlideOver` + `Dialog` (catalogados) com fetch SWR dual-token; modal renderiza os campos mapeados do projeto reusando o motor do `field-form.tsx`.

**Tech Stack:** PHP 7.4 (Slim 4 + Eloquent/Capsule), Next.js 14 + React 19, SWR, `@/components/*` + `@/components/Form`.

**Spec:** [`docs/superpowers/specs/2026-06-05-operator-dialer-calls-panel-design.md`](../specs/2026-06-05-operator-dialer-calls-panel-design.md). **Gaps relacionados:** [`ez-call-dialer/docs/LEAD_LIFECYCLE_GAPS.md`](../../../../ez-call-dialer/docs/LEAD_LIFECYCLE_GAPS.md).

> **Convenções não-óbvias** (verificadas no código):
> - PHP roda **7.4** no container — NÃO usar sintaxe 8.x (`str_contains`, enums, named args, `?type` em todo lugar). Após editar `.php`, pode precisar `docker restart ez-call-api` (OPcache do `php -S`).
> - Rotas Slim do operador: **SEM** barra final em sub-rotas tipo `/{id}/...`; o grupo é `/painel-agentes` (`AgentAuthMiddleware`).
> - Não há harness de unit test PHP para controllers — **verificação = smoke `curl`** (padrão do projeto). Frontend: `tsc` + `eslint` + validação manual (6666/123123).
> - Query params **snake_case** (`page`, `limit`). `/painel-agentes/*` no front usa **agent token** automaticamente via `swrFetcher`.
> - Usar SÓ componentes catalogados. Em dúvida de prop, consultar Storybook (`npm run ds`) / MCP `ezcall-design-system` / `docs/COMPONENT_GUIDELINES.md`.

---

## File Structure

**Backend (`ez-call-api`):**
- Modify: `App/Controller/DialerTabulationController.php` — novo método `myCalls()`; alinhar gate (`show`/`save`/`pending`) de `agent_id` → `extension`.
- Modify: `App/Config/routes.php` — registrar `GET /painel-agentes/dialer/my-calls`.

**Frontend (`ez-call-frontend`):**
- Modify: `src/types/dialer.ts` — tipos `DialerAgentCall`, `TabulationFormResponse`, `TabulationField`, `TabulationDisposition`.
- Create: `src/hooks/use-dialer-calls.ts` — `useMyDialerCalls(page)` + `useTabulationForm(attemptId)`.
- Create: `src/modules/operator/operator-calls-slideover.tsx` — o SlideOver (2 seções) + lista.
- Create: `src/modules/operator/tabulation-modal.tsx` — modal de tabulação dinâmico.
- Create: `src/modules/operator/tabulation-fields.tsx` — render `field_type` → componente do `@/components/Form`.
- Modify: `src/modules/operator/operator-dashboard.tsx` — botão fixo (badge `pending_count`) que abre o SlideOver.

---

## PHASE 1 — Backend

### Task 1: Endpoint `GET /painel-agentes/dialer/my-calls`

**Files:**
- Modify: `App/Controller/DialerTabulationController.php` (adicionar método `myCalls` após `pending`, ~l.341)
- Modify: `App/Config/routes.php` (após l.520, dentro do grupo `/painel-agentes`)

- [ ] **Step 1: Registrar a rota**

Em `App/Config/routes.php`, logo após a linha `$group->get('/dialer/pending-tabulations', ...)` (l.520):

```php
  $group->get('/dialer/my-calls', [DialerTabulationController::class, 'myCalls']);
```

- [ ] **Step 2: Implementar `myCalls()`**

Em `App/Controller/DialerTabulationController.php`, adicionar o método (após `pending()`, antes de `dispositions()`). Usa `DB` (já importado) + `Paginate::shape` + `paginationParam` (helpers da base). Relaciona por **`extension`**:

```php
  // ===== GET /painel-agentes/dialer/my-calls =====

  /**
   * Chamadas do agente logado (ANSWERED/FINISHED), pendentes de tabulação fixadas no topo.
   * Escopo por extension da sessão (attempt.agent_id é NULL no fluxo do discador).
   * Paginado; inclui pending_count (total sem tabulação) para o badge do painel.
   */
  public function myCalls($request, $response, $args)
  {
    $auth = $this->resolveAgent($request);
    if (!$auth['ok']) return $this->err($response, $auth['code'], $auth['message']);

    $page  = (int) ($request->getParam('page', 1));
    $limit = $this->paginationParam($request, 20);

    $base = DB::table('dialer_campaign_call_attempts as a')
      ->leftJoin('dialer_campaigns as c', 'c.id', '=', 'a.campaign_id')
      ->leftJoin('dialer_campaign_leads as l', 'l.id', '=', 'a.lead_id')
      ->leftJoin('dialer_campaign_dispositions as d', 'd.id', '=', 'a.disposition_id')
      ->where('a.extension', $auth['extension'])
      ->whereIn('a.status', $this->pendingStatus); // ['ANSWERED','FINISHED']

    $columns = [
      'a.id as attempt_id', 'a.campaign_id', 'c.name as campaign_name',
      'a.lead_id', 'l.name as lead_name', 'l.external_reference',
      'a.phone', 'a.status', 'a.answered_at', 'a.talk_seconds',
      'a.disposition_id', 'd.name as disposition_name',
    ];

    $paginator = (clone $base)
      ->orderByRaw('(a.disposition_id IS NULL) DESC')
      ->orderByDesc('a.answered_at')
      ->orderByDesc('a.id')
      ->paginate($limit, $columns, 'page', $page);

    $paginator->getCollection()->transform(function ($r) {
      return [
        'attempt_id'         => (int) $r->attempt_id,
        'campaign_id'        => (int) $r->campaign_id,
        'campaign_name'      => $r->campaign_name,
        'lead_id'            => (int) $r->lead_id,
        'lead_name'          => $r->lead_name,
        'external_reference' => $r->external_reference,
        'phone'              => $r->phone,
        'status'             => $r->status,
        'answered_at'        => $r->answered_at,
        'talk_seconds'       => (int) $r->talk_seconds,
        'needs_tabulation'   => is_null($r->disposition_id),
        'disposition_name'   => $r->disposition_name,
      ];
    });

    $out = Paginate::shape($paginator);
    $out['pending_count'] = (int) (clone $base)->whereNull('a.disposition_id')->count();

    return $response->withJson($out);
  }
```

- [ ] **Step 3: Confirmar import do `Paginate`**

Verifique no topo de `DialerTabulationController.php` se há `use App\Util\Paginate;`. Se NÃO houver, adicione junto aos outros `use` (após `use Illuminate\Database\Capsule\Manager as DB;`):

```php
use App\Util\Paginate;
```

Run: `grep -n "use App\\\\Util\\\\Paginate" App/Controller/DialerTabulationController.php`
Expected: 1 linha. Se vazio, o `use` acima precisa ser adicionado.

- [ ] **Step 4: Restart + smoke (lista)**

Pegue um token de agente do 6666 logando, depois chame o endpoint. Comandos:

```bash
docker restart ez-call-api && sleep 6
# login do agente (CPF COM máscara — vide convenção):
TOKEN=$(curl -s -X POST http://localhost:88/ezcall/api/painel-agentes/login/ \
  -H 'Content-Type: application/json' \
  -d '{"agent_login":"666.666.666-66","agent_password":"123123"}' | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
echo "token=${TOKEN:0:12}..."
curl -s "http://localhost:88/ezcall/api/painel-agentes/dialer/my-calls?page=1&limit=20" \
  -H "Authorization: Bearer $TOKEN" | head -c 1200; echo
```

Expected: JSON `{"data":[...],"pagination":{...},"pending_count":N}`. `data[]` traz `attempt_id`, `lead_name`, `phone`, `status`, `needs_tabulation` (os attempts do 6666; pendentes com `needs_tabulation:true` no topo).

> Se o login não devolver `token` no shape acima, inspecione `curl ... /painel-agentes/login/` cru e ajuste o `sed` — o objetivo é só obter o Bearer do agente para o smoke.

- [ ] **Step 5: Commit**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-api
git add App/Controller/DialerTabulationController.php App/Config/routes.php
git commit -m "feat(dialer-tabulation): endpoint my-calls do operador (escopo por extension)"
```

---

### Task 2: Alinhar o gate de tabulação para `extension`

Hoje `show`/`save`/`pending` filtram por `agent_id` (NULL nos attempts do discador) → lista vazia / 403. Trocar para `extension`.

**Files:**
- Modify: `App/Controller/DialerTabulationController.php` (l.~65 `show`, l.~150 `save`, l.~315 `pending`)

- [ ] **Step 1: `show()` — comparar por extension**

Localize em `show()` (≈ l.65):

```php
    if ((int) $attempt->agent_id !== (int) $auth['agent_id']) {
```
Troque por:
```php
    if ((string) $attempt->extension !== (string) $auth['extension']) {
```

- [ ] **Step 2: `save()` — comparar por extension**

Localize em `save()` (≈ l.150) o MESMO trecho:

```php
    if ((int) $attempt->agent_id !== (int) $auth['agent_id']) {
```
Troque por:
```php
    if ((string) $attempt->extension !== (string) $auth['extension']) {
```

- [ ] **Step 3: `pending()` — filtrar por extension**

Em `pending()` (≈ l.314-315):

```php
    $rows = DialerCampaignCallAttempt::query()
      ->where('agent_id', $auth['agent_id'])
```
Troque a linha do `where` por:
```php
    $rows = DialerCampaignCallAttempt::query()
      ->where('extension', $auth['extension'])
```

- [ ] **Step 4: Verificar que não restou comparação por agent_id no gate**

Run: `grep -n "agent_id.*auth\['agent_id'\]\|->where('agent_id', \$auth" App/Controller/DialerTabulationController.php`
Expected: as ocorrências restantes são SÓ de **escrita de auditoria** (`'agent_id' => $auth['agent_id']` em `save`/`scheduleCallback`) — essas PERMANECEM. Nenhuma comparação de gate (`!==`) nem `where('agent_id', ...)` de leitura deve sobrar.

- [ ] **Step 5: Restart + smoke (show + save)**

```bash
docker restart ez-call-api && sleep 6
# (reusar $TOKEN da Task 1; se expirou, refazer o login)
# pega 1 attempt pendente:
AID=$(curl -s "http://localhost:88/ezcall/api/painel-agentes/dialer/my-calls?limit=1" \
  -H "Authorization: Bearer $TOKEN" | sed -n 's/.*"attempt_id":\([0-9]*\).*/\1/p')
echo "attempt=$AID"
# show do form (campos + dispositions) — antes dava 403, agora 200:
curl -s "http://localhost:88/ezcall/api/painel-agentes/dialer/attempts/$AID/tabulation" \
  -H "Authorization: Bearer $TOKEN" | head -c 800; echo
```

Expected: `show` retorna **200** com `{success, attempt, lead, fields, dispositions}` (antes do fix dava 403). Guardar um `disposition_id` válido + campos obrigatórios para testar o `save` na Task 8 (não tabular agora se quiser preservar o estado para o teste E2E do front).

- [ ] **Step 6: Commit**

```bash
git add App/Controller/DialerTabulationController.php
git commit -m "fix(dialer-tabulation): relacionar tabulação ao agente por extension (agent_id é NULL)"
```

---

## PHASE 2 — Frontend: listagem

### Task 3: Tipos + hooks de dados

**Files:**
- Modify: `src/types/dialer.ts`
- Create: `src/hooks/use-dialer-calls.ts`

- [ ] **Step 1: Tipos**

Em `src/types/dialer.ts`, adicionar (no fim do arquivo):

```ts
export interface DialerAgentCall {
  attempt_id: number;
  campaign_id: number;
  campaign_name: string | null;
  lead_id: number;
  lead_name: string | null;
  external_reference: string | null;
  phone: string;
  status: "ANSWERED" | "FINISHED";
  answered_at: string | null;
  talk_seconds: number;
  needs_tabulation: boolean;
  disposition_name: string | null;
}

export interface TabulationDisposition {
  id: number;
  name: string;
  is_success: boolean;
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
}

export interface TabulationField {
  id: number;
  label: string;
  type: "TEXT" | "TEXTAREA" | "NUMBER" | "DATE" | "DATETIME" | "BOOLEAN" | "EMAIL" | "DOCUMENT" | "SELECT";
  source: "IMPORTED" | "CUSTOM";
  visible: boolean;
  editable: boolean;
  required: boolean;
  options: string[] | null;
  value: string | null;
}

export interface TabulationFormResponse {
  success: boolean;
  attempt: { id: number; phone: string; status: string; answered_at: string | null };
  campaign: { id: number; name: string };
  lead: { id: number; name: string | null; document?: string | null; email?: string | null };
  fields: TabulationField[];
  dispositions: TabulationDisposition[];
}
```

- [ ] **Step 2: Hooks**

Criar `src/hooks/use-dialer-calls.ts` (mesmo padrão do `useLastCalls` — SWR direto com `swrFetcher`, que já roteia o agent token para `/painel-agentes/*`):

```ts
"use client";

import useSWR from "swr";
import { swrFetcher } from "@/lib/swr";
import type {
  DialerAgentCall,
  TabulationFormResponse,
} from "@/types/dialer";
import type { PaginationState } from "@/hooks/use-pagination";

interface MyCallsResponse {
  data: DialerAgentCall[];
  pagination: PaginationState;
  pending_count: number;
}

export function useMyDialerCalls(page = 1, limit = 20) {
  const { data, error, isLoading, mutate } = useSWR<MyCallsResponse>(
    `/painel-agentes/dialer/my-calls?page=${page}&limit=${limit}`,
    swrFetcher,
    { refreshInterval: 20000, revalidateOnFocus: true },
  );

  return {
    calls: data?.data ?? [],
    pagination: data?.pagination,
    pendingCount: data?.pending_count ?? 0,
    isLoading,
    error,
    mutate,
  };
}

export function useTabulationForm(attemptId: number | null) {
  const { data, error, isLoading, mutate } = useSWR<TabulationFormResponse>(
    attemptId ? `/painel-agentes/dialer/attempts/${attemptId}/tabulation` : null,
    swrFetcher,
  );
  return { form: data, isLoading, error, mutate };
}
```

> `PaginationState` vem de `@/hooks/use-pagination` (mesmo tipo usado por `useGenericData`). Se o caminho diferir, ajuste o import — confirme com `grep -rn "export.*PaginationState" src/hooks`.

- [ ] **Step 3: Verificar tipos**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros nos arquivos novos.

- [ ] **Step 4: Commit**

```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
git add src/types/dialer.ts src/hooks/use-dialer-calls.ts
git commit -m "feat(operator): tipos + hooks das chamadas do discador do agente"
```

---

### Task 4: Componente do SlideOver com a listagem

**Files:**
- Create: `src/modules/operator/operator-calls-slideover.tsx`

- [ ] **Step 1: Componente da linha + lista + SlideOver**

Criar `src/modules/operator/operator-calls-slideover.tsx`. Usa `SlideOver`, `Badge`, `Pagination`, `Button` (catalogados). Pendentes (`needs_tabulation`) clicáveis; histórico read-only. Seção de baixo = placeholder.

```tsx
"use client";

import { useState } from "react";
import SlideOver from "@/components/SlideOver";
import { Badge } from "@/components/Badge";
import { Pagination } from "@/components/Pagination";
import { useMyDialerCalls } from "@/hooks/use-dialer-calls";
import type { DialerAgentCall } from "@/types/dialer";
import { Phone, Clock, AlertCircle } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onTabulate: (call: DialerAgentCall) => void;
}

function CallRow({ call, onTabulate }: { call: DialerAgentCall; onTabulate: (c: DialerAgentCall) => void }) {
  const pending = call.needs_tabulation;
  const base = "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm";
  const tone = pending
    ? "border-attention/40 bg-attention/5 cursor-pointer hover:bg-attention/10"
    : "border-border bg-card";
  return (
    <div
      className={`${base} ${tone}`}
      onClick={pending ? () => onTabulate(call) : undefined}
      role={pending ? "button" : undefined}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-medium truncate">
          <Phone className="h-3.5 w-3.5 shrink-0 opacity-60" />
          {call.lead_name || call.phone}
          {pending && <Badge variant="attention">Sem tabulação</Badge>}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {call.campaign_name} · {call.phone}
          {call.answered_at ? ` · ${call.answered_at}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-xs text-muted-foreground flex items-center gap-1">
        {pending ? (
          <span className="flex items-center gap-1 text-attention">
            <AlertCircle className="h-3.5 w-3.5" /> bloqueia novas chamadas
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> {call.disposition_name || call.status}
          </span>
        )}
      </div>
    </div>
  );
}

export function OperatorCallsSlideOver({ isOpen, onClose, onTabulate }: Props) {
  const [page, setPage] = useState(1);
  const { calls, pagination, pendingCount, isLoading } = useMyDialerCalls(page);

  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      title="Minhas chamadas"
      subtitle={pendingCount > 0 ? `${pendingCount} sem tabulação` : undefined}
      width="lg"
    >
      <div className="flex h-full flex-col gap-4">
        {/* Linha 1 (50%): chamadas */}
        <section className="flex flex-1 min-h-0 flex-col">
          <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Chamadas</h3>
          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {isLoading && <div className="text-sm text-muted-foreground">Carregando…</div>}
            {!isLoading && calls.length === 0 && (
              <div className="text-sm text-muted-foreground">Nenhuma chamada recente.</div>
            )}
            {calls.map((c) => (
              <CallRow key={c.attempt_id} call={c} onTabulate={onTabulate} />
            ))}
          </div>
          {pagination && pagination.totalPages > 1 && (
            <div className="pt-2">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </section>

        {/* Linha 2 (50%): agendadas — placeholder */}
        <section className="flex flex-1 min-h-0 flex-col border-t pt-3">
          <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Agendadas</h3>
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            Em breve
          </div>
        </section>
      </div>
    </SlideOver>
  );
}
```

> **Verificar props catalogadas** antes de assumir: `Badge` (`variant`), `Pagination` (`page`/`totalPages`/`onPageChange`) e classes de cor (`attention`, `muted-foreground`, `card`, `border`) — confira no Storybook (`npm run ds`) / `docs/CHART_COLORS.md` / `docs/COMPONENT_GUIDELINES.md` e ajuste nomes de prop/cor conforme o catálogo real. A cor de "atenção" é `attention` (laranja) por convenção do projeto.

- [ ] **Step 2: Verificar tipos/lint**

Run: `npx tsc --noEmit && npx eslint src/modules/operator/operator-calls-slideover.tsx`
Expected: sem erros. Corrigir nomes de prop/cor que o catálogo real exigir.

- [ ] **Step 3: Commit**

```bash
git add src/modules/operator/operator-calls-slideover.tsx
git commit -m "feat(operator): SlideOver de chamadas do discador (pendentes no topo + histórico)"
```

---

### Task 5: Trigger no painel do operador

**Files:**
- Modify: `src/modules/operator/operator-dashboard.tsx`

- [ ] **Step 1: Estado + botão + render do SlideOver**

No `OperatorDashboard`, adicionar estado e o botão (no header, junto dos demais controles). Imports no topo:

```tsx
import { useState } from "react";
import { OperatorCallsSlideOver } from "./operator-calls-slideover";
import { useMyDialerCalls } from "@/hooks/use-dialer-calls";
import { Button } from "@/components/Button";
import { Badge } from "@/components/Badge";
import { PhoneCall } from "lucide-react";
import type { DialerAgentCall } from "@/types/dialer";
```

Dentro do componente (perto dos outros hooks/estados):

```tsx
  const [callsOpen, setCallsOpen] = useState(false);
  const [tabulating, setTabulating] = useState<DialerAgentCall | null>(null);
  const { pendingCount } = useMyDialerCalls(1); // só para o badge do header
```

No header (junto dos botões/ações existentes), adicionar o gatilho:

```tsx
  <Button variant="outline" onClick={() => setCallsOpen(true)} className="relative">
    <PhoneCall className="h-4 w-4" />
    Minhas chamadas
    {pendingCount > 0 && (
      <Badge variant="attention" className="ml-1">{pendingCount}</Badge>
    )}
  </Button>
```

Antes do fechamento do JSX raiz do componente, renderizar o SlideOver:

```tsx
  <OperatorCallsSlideOver
    isOpen={callsOpen}
    onClose={() => setCallsOpen(false)}
    onTabulate={(call) => setTabulating(call)}
  />
```

> O `tabulating` será consumido pelo `TabulationModal` na Task 8. Por ora ele só guarda a chamada clicada (sem efeito visível ainda).

- [ ] **Step 2: Verificar tipos/lint + visual**

Run: `npx tsc --noEmit && npx eslint src/modules/operator/operator-dashboard.tsx`
Expected: sem erros. Manualmente (6666/123123, via `localhost:88` → painel do operador): o botão "Minhas chamadas" aparece com o badge; clicar abre o SlideOver com a lista (pendentes no topo). Histórico não clicável.

- [ ] **Step 3: Commit**

```bash
git add src/modules/operator/operator-dashboard.tsx
git commit -m "feat(operator): botão Minhas chamadas (badge de pendências) abre o SlideOver"
```

---

## PHASE 3 — Frontend: modal de tabulação

### Task 6: Render dinâmico dos campos (`field_type` → componente)

**Files:**
- Create: `src/modules/operator/tabulation-fields.tsx`

- [ ] **Step 1: Componente que mapeia o tipo do campo**

Criar `src/modules/operator/tabulation-fields.tsx`. Reusa os Fields catalogados (mesmo conjunto do `field-form.tsx`). Renderiza só `visible`; `editable=false` → desabilitado.

```tsx
"use client";

import { Input, Textarea, Select, Switch, DatePicker, NumberInput, MaskedInput } from "@/components/Form";
import type { TabulationField } from "@/types/dialer";

export function TabulationFieldControl({ field }: { field: TabulationField }) {
  if (!field.visible) return null;

  const name = `field_${field.id}`;
  const common = { name, label: field.label, disabled: !field.editable } as const;

  switch (field.type) {
    case "TEXTAREA":
      return <Textarea {...common} />;
    case "NUMBER":
      return <NumberInput {...common} />;
    case "DATE":
      return <DatePicker {...common} editable />;
    case "DATETIME":
      return <DatePicker {...common} editable />; // TimePicker complementar é evolução
    case "BOOLEAN":
      return <Switch {...common} />;
    case "EMAIL":
      return <Input {...common} type="email" />;
    case "DOCUMENT":
      return <MaskedInput {...common} mask="cpf" />;
    case "SELECT":
      return (
        <Select
          {...common}
          options={(field.options ?? []).map((o) => ({ value: o, label: o }))}
        />
      );
    case "TEXT":
    default:
      return <Input {...common} />;
  }
}
```

> **Verificar props no catálogo**: `disabled`/`label`/`name` são as props padrão dos Fields (vide `field-form.tsx`); `DatePicker editable` (modo dd/mm/aaaa que guarda YYYY-MM-DD — `docs`/memória `reference_datepicker_editable_mode`); `MaskedInput` máscara CPF/CNPJ — confirme o nome exato da prop de máscara no Storybook do `MaskedInput` e ajuste (`mask="cpf"` é placeholder do contrato — trocar pelo da lib se diferir).

- [ ] **Step 2: Verificar tipos/lint**

Run: `npx tsc --noEmit && npx eslint src/modules/operator/tabulation-fields.tsx`
Expected: sem erros (ajustar props conforme catálogo).

- [ ] **Step 3: Commit**

```bash
git add src/modules/operator/tabulation-fields.tsx
git commit -m "feat(operator): render dinâmico de campos da tabulação por field_type"
```

---

### Task 7: Modal de tabulação

**Files:**
- Create: `src/modules/operator/tabulation-modal.tsx`

- [ ] **Step 1: Modal com Form + dispositions + campos + submit**

Criar `src/modules/operator/tabulation-modal.tsx`. `Dialog` catalogado, `Form` com `react-hook-form`. Carrega o form via `useTabulationForm`. Monta o payload `{disposition_id, field_values, callback_at?}` e faz `POST` via `ApiService`/`fetch` com agent token. `callback_at` aparece quando a disposition selecionada tem `requires_callback`.

```tsx
"use client";

import { useMemo, useState } from "react";
import Dialog from "@/components/Dialog";
import { Form, Select, DatePicker } from "@/components/Form";
import { Button } from "@/components/Button";
import { useTabulationForm } from "@/hooks/use-dialer-calls";
import { TabulationFieldControl } from "./tabulation-fields";
import { swrFetcher } from "@/lib/swr";
import { BASE_URL } from "@/environments";
import { getEzcallAgentToken } from "@/lib/api/base";
import { toast } from "@/lib/toast";
import type { DialerAgentCall } from "@/types/dialer";

interface Props {
  call: DialerAgentCall | null;
  onClose: () => void;
  onSaved: () => void; // chama mutate() da lista
}

async function submitTabulation(attemptId: number, body: Record<string, unknown>) {
  const token = getEzcallAgentToken();
  const res = await fetch(`${BASE_URL}/painel-agentes/dialer/attempts/${attemptId}/tabulation`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

export function TabulationModal({ call, onClose, onSaved }: Props) {
  const attemptId = call?.attempt_id ?? null;
  const { form } = useTabulationForm(attemptId);
  const [submitting, setSubmitting] = useState(false);
  const [dispositionId, setDispositionId] = useState<string>("");

  const selectedDisp = useMemo(
    () => form?.dispositions.find((d) => String(d.id) === dispositionId),
    [form, dispositionId],
  );

  if (!call) return null;

  const onSubmit = async (values: Record<string, unknown>) => {
    if (!dispositionId) {
      toast("Selecione uma tabulação", "error");
      return;
    }
    // separa field_<id> → field_values{ id: valor }
    const field_values: Record<string, unknown> = {};
    Object.entries(values).forEach(([k, v]) => {
      if (k.startsWith("field_")) field_values[k.replace("field_", "")] = v;
    });
    const body: Record<string, unknown> = {
      disposition_id: Number(dispositionId),
      field_values,
    };
    if (selectedDisp?.requires_callback && values.callback_at) body.callback_at = values.callback_at;

    setSubmitting(true);
    const { ok, status, json } = await submitTabulation(call.attempt_id, body);
    setSubmitting(false);

    if (ok) {
      toast("Tabulação registrada — agente liberado", "success");
      onSaved();
      onClose();
    } else if (status === 422) {
      toast(json?.message || "Verifique os campos obrigatórios", "error");
    } else {
      toast("Falha ao tabular", "error");
    }
  };

  return (
    <Dialog open={!!call} onOpenChange={(o) => { if (!o) onClose(); }} title="Tabular chamada">
      <div className="mb-3 text-sm text-muted-foreground">
        {call.lead_name || call.phone} · {call.campaign_name} · {call.phone}
      </div>

      {!form && <div className="text-sm text-muted-foreground">Carregando formulário…</div>}

      {form && (
        <Form onSubmit={onSubmit} className="space-y-3">
          <Select
            name="disposition_id"
            label="Tabulação"
            options={form.dispositions.map((d) => ({ value: String(d.id), label: d.name }))}
            value={dispositionId}
            onChange={(v: string) => setDispositionId(v)}
          />

          {form.fields.map((f) => (
            <TabulationFieldControl key={f.id} field={f} />
          ))}

          {selectedDisp?.requires_callback && (
            <DatePicker name="callback_at" label="Agendar retorno" editable />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>{submitting ? "Salvando…" : "Tabular"}</Button>
          </div>
        </Form>
      )}
    </Dialog>
  );
}
```

> **Verificar no catálogo**: API do `Dialog` (`open`/`onOpenChange`/`title` — vide `src/stories/ui/Dialog.stories.tsx`), do `Form` (`onSubmit`, integração RHF), e do `Select` controlado (`value`/`onChange` vs `name` no contexto do Form). Se o `Select` catalogado for puramente RHF-driven, troque o controle manual de `dispositionId` por `useWatch({name:"disposition_id"})` (padrão do `field-form.tsx`). `toast` de `@/lib/toast`; `getEzcallAgentToken` de `@/lib/api/base`; `BASE_URL` de `@/environments` (mesmos usados pelo `swrFetcher`).

- [ ] **Step 2: Verificar tipos/lint**

Run: `npx tsc --noEmit && npx eslint src/modules/operator/tabulation-modal.tsx`
Expected: sem erros (ajustar APIs ao catálogo).

- [ ] **Step 3: Commit**

```bash
git add src/modules/operator/tabulation-modal.tsx
git commit -m "feat(operator): modal de tabulação dinâmico (consome show/save do painel)"
```

---

### Task 8: Ligar clique → modal → refresh

**Files:**
- Modify: `src/modules/operator/operator-dashboard.tsx`

- [ ] **Step 1: Renderizar o modal e religar a lista**

No `operator-dashboard.tsx`, importar e renderizar o `TabulationModal`, e expor um `mutate` para a lista recarregar após tabular. Como a lista vive dentro do `OperatorCallsSlideOver`, a forma mais simples é forçar refetch via `key` SWR global — use o `mutate` do SWR por chave. Importar:

```tsx
import { TabulationModal } from "./tabulation-modal";
import { mutate as globalMutate } from "swr";
```

Renderizar (perto do `OperatorCallsSlideOver`):

```tsx
  <TabulationModal
    call={tabulating}
    onClose={() => setTabulating(null)}
    onSaved={() => {
      // revalida todas as páginas de my-calls (a chave começa com este path)
      globalMutate(
        (key) => typeof key === "string" && key.startsWith("/painel-agentes/dialer/my-calls"),
        undefined,
        { revalidate: true },
      );
    }}
  />
```

> O matcher de chave do `globalMutate` revalida o badge (`pendingCount`) e a lista de uma vez. Confirme que a versão do SWR suporta o key-matcher (função) — está em uso no projeto via `refetchKey`/`invalidateAllForPrefix` (vide `use-generic-cache.ts`); se preferir, reaproveite esse helper em vez do `globalMutate` cru.

- [ ] **Step 2: Verificar tipos/lint**

Run: `npx tsc --noEmit && npx eslint src/modules/operator/operator-dashboard.tsx`
Expected: sem erros.

- [ ] **Step 3: Smoke E2E manual (6666/123123)**

Pré-condição: existir ≥1 attempt pendente do 6666 (gerar via o cenário do discador, ou usar um já existente). Passos:
1. Login operador (`localhost:88` → painel), abrir "Minhas chamadas".
2. Clicar numa pendente (topo) → modal abre com a disposição + campos mapeados do projeto.
3. Escolher disposição, preencher obrigatórios, "Tabular".
4. Expected: toast de sucesso; modal fecha; a pendência **some** do topo (vira histórico) e o badge decrementa; no backend o agente é destravado (DND/pausa removidos) — confirmar com:
   ```bash
   docker exec ez-call-redis redis-cli -a "$REDIS_PASS" --scan --pattern "*Dnd*6666*"
   ```
   (DND do 6666 não deve mais constar; ou checar via painel que o agente saiu da pausa de tabulação.)

- [ ] **Step 4: Commit**

```bash
git add src/modules/operator/operator-dashboard.tsx
git commit -m "feat(operator): liga clique→modal→refresh; tabular destrava o agente"
```

---

## Self-Review

**Spec coverage:**
- §4.1 endpoint my-calls → Task 1 ✅ · §4.2 alinhar gate por extension → Task 2 ✅
- §5.1 hooks → Task 3 ✅ · §5.2 SlideOver/listagem → Tasks 4-5 ✅ · modal → Tasks 6-7-8 ✅
- §5.3 mapa field_type→componente → Task 6 ✅ · §6 estados de borda (loading/empty/422) → Tasks 4,7 ✅
- Refinamento "tabulação só p/ não-tabuladas; histórico read-only nome/número/status" → Task 4 (CallRow: `pending` clicável, histórico estático) ✅
- Não-objetivos (Agendadas placeholder, sem WS, sem fix de gaps, sem agent_id) → respeitados (Task 4 placeholder; nada do dialer Node tocado).

**Placeholder scan:** sem "TODO/TBD". As notas "> Verificar no catálogo…" são instruções deliberadas (o usuário pediu usar só componentes existentes + Storybook/MCP); cada uma aponta o que confirmar e o fallback. Código real em todos os steps.

**Type consistency:** `DialerAgentCall`/`TabulationField`/`TabulationDisposition`/`TabulationFormResponse` (Task 3) usados igual em Tasks 4/6/7. Hooks `useMyDialerCalls`/`useTabulationForm` (Task 3) chamados com a mesma assinatura nas Tasks 4/5/7. Payload do POST `{disposition_id, field_values, callback_at?}` casa com o `save()` do backend (CLAUDE.md: `field_values: {field_id: valor}`). Campo `needs_tabulation` (bool) consistente backend↔front.

**Riscos de fidelidade (assumir e ajustar no catálogo):** nomes de prop de `Badge`/`Pagination`/`Dialog`/`MaskedInput`/`Select` controlado e a forma idiomática do `Form` (RHF puro vs controlado). Cada step tem `tsc`+`eslint` como rede e nota de onde confirmar (Storybook `npm run ds` / MCP `ezcall-design-system`).
