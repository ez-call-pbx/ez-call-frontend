# Modal de registros por tipo de chamada — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tornar as linhas da tabela "Por tipo de chamada" (resumos de ramal e operador) clicáveis para abrir um modal com os registros de chamada daquele tipo, do ramal, no dia atual — lidos de `cdr_recents` (ao vivo).

**Architecture:** Backend ganha um seletor de fonte (`?source=recent` → `RecentReportBuilderFactory`, já existente, lê `cdr_recents`; default `historic` mantém tudo igual) no `ReportController::getReport`. Frontend ganha um hook SWR sem URL-sync + um modal que reusa o `CallRecordTable`; os 2 resumos passam a abrir esse modal por tipo (linha = todos; célula Atendidas/Não atendidas = recorte por desfecho).

**Tech Stack:** Next.js 14 (App Router, TS), SWR, Tailwind, shadcn/ui (barrel `@/components`); backend Slim 4 + Eloquent (PHP 7.4).

**Convenções deste workspace (IMPORTANTES):**
- **Sem harness de teste unitário** (frontend não tem testes; backend sem phpunit). Verificação é **empírica**: `npx tsc --noEmit` (gate obrigatório) + `curl` no backend + **Playwright via porta 88** (NUNCA 3000 — cookie `EZCALL` é `SameSite=Lax`). Credenciais admin: `admin`/`admin`.
- **Dev server já roda** em `localhost:3000` (acesse por `localhost:88`); frontend recarrega via HMR. NÃO subir o dev server.
- **Backend dev usa `php -S` + OPcache** → após editar `.php`, rodar `docker restart ez-call-api` (~5s) antes de testar.
- **Commits ficam a critério do Carlos** (padrão do workspace: features "NÃO commitadas"). Os passos terminam em verificação, não em `git commit`.
- **Variáveis em inglês; UI copy em PT-BR.** Em views/módulos importar SEMPRE do barrel `@/components` (nunca de `@/components/ui/*`).

---

## Estrutura de arquivos

| Ação | Arquivo | Responsabilidade |
|---|---|---|
| Editar | `ez-call-api/App/Controller/ReportController.php` | Seletor de factory por `?source` (5 callsites do caminho ao vivo). |
| Criar | `ez-call-frontend/src/hooks/use-call-type-records.ts` | Hook SWR (sem URL-sync) que busca registros de `cdr_recents` por tipo+ramal+dia+desfecho+página+ordenação. |
| Criar | `ez-call-frontend/src/modules/call-records/call-type-records-modal.tsx` | Modal que reusa `CallRecordTable` + `Pagination` + link "Ver em Chamadas". |
| Editar | `ez-call-frontend/src/views/PbxRamaisResumo.tsx` | `CallsByTypeTable`: linha/células clicáveis + montar o modal (ramal = prop). |
| Editar | `ez-call-frontend/src/views/CallCenterOperadoresResumo.tsx` | `CallsByTypeTable`: idem (ramal = `data.agent.extension`). |

---

## Task 1: Backend — `?source=recent` aponta `getReport` para `cdr_recents`

**Files:**
- Modify: `ez-call-api/App/Controller/ReportController.php` (import no topo + bloco em `getReport` + 5 substituições nas linhas ~479/485/491/499/510)

- [ ] **Step 1: Adicionar o import da factory Recent**

No topo do arquivo, junto do `use App\Reports\HistoricReportBuilderFactory;` já existente, adicionar:

```php
use App\Reports\RecentReportBuilderFactory;
```

- [ ] **Step 2: Definir o seletor de factory dentro de `getReport`**

Em `getReport($filterBy, $request, $response)`, **logo antes** do comentário `// Filtros HTTP são declarados por CADA Builder...` (imediatamente antes do `$data = false;`), inserir:

```php
    // Fonte da consulta: 'recent' → cdr_recents (dia atual, ao vivo, p/ o modal
    // de registros do resumo); default 'historic' → cdr_logs (página Chamadas).
    // As duas factories têm a MESMA assinatura estática; só muda o FROM da SQL.
    // ATENÇÃO: o caminho de download (?download=true, helpers getXBuilder) NÃO é
    // parametrizado — segue histórico por design (o modal nunca baixa).
    $source  = $request->getParam('source', 'historic');
    $factory = $source === 'recent'
      ? RecentReportBuilderFactory::class
      : HistoricReportBuilderFactory::class;
```

- [ ] **Step 3: Trocar as 5 ocorrências do caminho ao vivo**

Dentro do bloco `try { ... }` de `getReport`, substituir `HistoricReportBuilderFactory::create` por `$factory::create` nas **5** chamadas (ramo `INCOMING` + ramo `else`). Resultado final:

```php
      if ($filterBy == 'INCOMING') {
        $incomingBuilder = $factory::create('INCOMING', $options);
        $incoming = $incomingBuilder->build();
        $incomingBuilder->applyFilters($request, $incoming);

        $unionParts = [];
        if ($disposition === 'ANSWERED' || $disposition === null) {
          $b = $factory::create('ANSWEREDINQUEUE', $options);
          $q = $b->build();
          $b->applyFilters($request, $q);
          $unionParts[] = $q;
        }
        if ($disposition !== 'ANSWERED') {
          $b = $factory::create('ABANDONEDINQUEUE', $options);
          $q = $b->build();
          $b->applyFilters($request, $q);
          $unionParts[] = $q;

          $bIvr = $factory::create('ABANDONEDINIVR', $options);
          $qIvr = $bIvr->build();
          $bIvr->applyFilters($request, $qIvr);
          $unionParts[] = $qIvr;
        }

        $data = $incoming;
        foreach ($unionParts as $part) {
          $data = $data->unionAll($part);
        }
      } else {
        $builder = $factory::create($filterBy, $options);
        $data = $builder->build();
        $builder->applyFilters($request, $data);
      }
```

> NÃO tocar nas 7 ocorrências dos helpers `getXBuilder` (linhas ~175–302) — são do download XLSX.

- [ ] **Step 4: Reiniciar o container e verificar a mudança default (retrocompat)**

```bash
docker restart ez-call-api && sleep 6
# default (historic) deve continuar funcionando — espera HTTP 200 com {data, pagination}
curl -s -u admin:admin "http://localhost:88/ezcall/api/call/reports/internal/?start_date=$(date +%F)&end_date=$(date +%F)&limit=1" | head -c 300; echo
```
Expected: JSON `{"data":[...],"pagination":{...}}` (HTTP 200). Comportamento idêntico ao de antes.

> Se `-u admin:admin` não autenticar (as rotas usam sessão/cookie, não Basic Auth), valide pela UI no Step 5 / pela aba Network do navegador. O ponto do Step 4 é só confirmar que o endpoint não quebrou (não retorna 500).

- [ ] **Step 5: Verificar `?source=recent` (cdr_recents)**

```bash
curl -s "http://localhost:88/ezcall/api/call/reports/internal/?source=recent&start_date=$(date +%F)&end_date=$(date +%F)&limit=1" | head -c 300; echo
```
Expected: HTTP 200 com o mesmo shape `{data, pagination}` (pode vir `data: []` se não houver chamada interna hoje). O importante: **não** retorna 400/500 — prova que `RecentReportBuilderFactory` foi exercida sem erro de SQL/UNION.

---

## Task 2: Frontend — hook `useCallTypeRecords` (SWR, sem URL-sync)

**Files:**
- Create: `ez-call-frontend/src/hooks/use-call-type-records.ts`

- [ ] **Step 1: Criar o hook**

```ts
/**
 * use-call-type-records
 *
 * Busca registros de chamada de UM tipo (incoming/outgoing/internal), de um
 * ramal, no dia informado, lendo de `cdr_recents` (`?source=recent`). Usado
 * pelo modal aberto a partir da tabela "Por tipo de chamada" dos resumos.
 *
 * Usa `useSWR` direto (NÃO `useGenericData`) para não sincronizar filtros com
 * a URL — é estado efêmero de modal. Só busca quando `enabled` (modal aberto).
 *
 * @module hooks/use-call-type-records
 */

"use client";

import useSWR from "swr";
import { callRecordsApi } from "@/lib/api/call-records";
import type { CallRecord } from "@/types/call-records";
import type { ApiListResponse } from "@/types/common";

export type CallTypeVariant = "incoming" | "outgoing" | "internal";
export type CallDisposition = "ANSWERED" | "NO ANSWER";

const LIMIT = 20;

interface UseCallTypeRecordsArgs {
  variant: CallTypeVariant;
  extension: string;
  /** Dia no formato `YYYY-MM-DD` (a data do próprio resumo). */
  date: string;
  disposition?: CallDisposition;
  page: number;
  sortBy: string;
  sortOrder: "ASC" | "DESC";
  /** Só busca quando true (modal aberto). */
  enabled: boolean;
}

export function useCallTypeRecords({
  variant,
  extension,
  date,
  disposition,
  page,
  sortBy,
  sortOrder,
  enabled,
}: UseCallTypeRecordsArgs) {
  const params = new URLSearchParams({
    source: "recent",
    extension,
    start_date: date,
    end_date: date,
    page: String(page),
    limit: String(LIMIT),
    sort_by: sortBy,
    sort_order: sortOrder,
  });
  if (disposition) params.set("disposition", disposition);
  const qs = params.toString();

  const key =
    enabled && extension && date ? `call-type-records:${variant}:${qs}` : null;

  const { data, error } = useSWR<ApiListResponse<CallRecord>>(key, async () => {
    const res =
      variant === "outgoing"
        ? await callRecordsApi.listOutgoing(qs)
        : variant === "internal"
          ? await callRecordsApi.listInternal(qs)
          : await callRecordsApi.listIncoming(qs);
    if (res.error || !res.data) {
      throw new Error(res.error ?? "Erro ao carregar registros");
    }
    return res.data;
  });

  return {
    records: data?.data ?? [],
    pagination: data?.pagination,
    isLoading: Boolean(key) && !data && !error,
    error,
  };
}
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros relacionados a `use-call-type-records.ts`.

---

## Task 3: Frontend — componente `CallTypeRecordsModal`

**Files:**
- Create: `ez-call-frontend/src/modules/call-records/call-type-records-modal.tsx`

- [ ] **Step 1: Criar o modal**

```tsx
/**
 * CallTypeRecordsModal
 *
 * Modal que lista os registros de chamada de um tipo (Recebidas/Originadas/
 * Internas) de um ramal no dia atual, reusando `CallRecordTable`. Aberto a
 * partir da tabela "Por tipo de chamada" dos resumos de ramal/operador.
 *
 * Lê de `cdr_recents` (ao vivo) via `useCallTypeRecords`. Paginação e
 * ordenação são estado local; o link "Ver em Chamadas" leva à página completa
 * já filtrada (ramal + dia + desfecho).
 *
 * @module modules/call-records/call-type-records-modal
 */

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, Button } from "@/components";
import Pagination from "@/components/Pagination";
import { CallRecordTable } from "./call-record-table";
import {
  useCallTypeRecords,
  type CallTypeVariant,
  type CallDisposition,
} from "@/hooks/use-call-type-records";

const VARIANT_LABEL: Record<CallTypeVariant, string> = {
  incoming: "Recebidas",
  outgoing: "Originadas",
  internal: "Internas",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant: CallTypeVariant;
  extension: string;
  /** Dia do resumo (`YYYY-MM-DD`). */
  date: string;
  disposition?: CallDisposition;
}

/** `YYYY-MM-DD` → `dd/mm/aaaa` (split de string, sem `new Date` p/ evitar UTC). */
function formatDayPtBR(iso: string): string {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function CallTypeRecordsModal({
  open,
  onOpenChange,
  variant,
  extension,
  date,
  disposition,
}: Props) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ sortBy: string; sortOrder: "ASC" | "DESC" }>(
    { sortBy: "calldate", sortOrder: "DESC" },
  );

  // (Re)abertura ou troca de recorte (tipo/desfecho/ramal) reseta paginação+ordem.
  useEffect(() => {
    if (open) {
      setPage(1);
      setSort({ sortBy: "calldate", sortOrder: "DESC" });
    }
  }, [open, variant, disposition, extension]);

  const { records, pagination, isLoading } = useCallTypeRecords({
    variant,
    extension,
    date,
    disposition,
    page,
    sortBy: sort.sortBy,
    sortOrder: sort.sortOrder,
    enabled: open,
  });

  const dispSuffix =
    disposition === "ANSWERED"
      ? " · Atendidas"
      : disposition === "NO ANSWER"
        ? " · Não atendidas"
        : "";
  const title = `${VARIANT_LABEL[variant]} · Ramal ${extension} · ${formatDayPtBR(date)}${dispSuffix}`;

  const handleSeeInCallRecords = () => {
    const p = new URLSearchParams({
      extension,
      start_date: date,
      end_date: date,
    });
    if (disposition) p.set("disposition", disposition);
    router.push(`/call-records/${variant}?${p.toString()}`);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="5xl"
      footer={
        <Button variant="outline" size="md" onClick={handleSeeInCallRecords}>
          Ver em Chamadas
        </Button>
      }
    >
      <div className="space-y-3">
        <CallRecordTable
          variant={variant}
          records={records}
          isLoading={isLoading}
          currentSort={sort}
          onSort={(sortBy, sortOrder) => {
            setSort({ sortBy, sortOrder });
            setPage(1);
          }}
        />
        {pagination && pagination.totalPages > 1 && (
          <Pagination pagination={pagination} onPageChange={setPage} />
        )}
      </div>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros. (Confirma que `Dialog`/`Button` saem do barrel, `Pagination` default import, e props do `CallRecordTable` batem.)

---

## Task 4: Frontend — fiar o modal no resumo do RAMAL (`PbxRamaisResumo`)

**Files:**
- Modify: `ez-call-frontend/src/views/PbxRamaisResumo.tsx` (função `CallsByTypeTable`, ~linhas 605–683)

- [ ] **Step 1: Importar o modal e os tipos**

No bloco de imports do arquivo, adicionar:

```tsx
import { useState } from "react";
import { CallTypeRecordsModal } from "@/modules/call-records/call-type-records-modal";
import type {
  CallTypeVariant,
  CallDisposition,
} from "@/hooks/use-call-type-records";
```

> Se `useState` já estiver importado de `"react"` no arquivo, apenas acrescente os outros dois imports. NÃO duplicar o import de `react`.

- [ ] **Step 2: Adicionar estado do modal + tornar linha/células clicáveis**

Substituir o corpo da função `CallsByTypeTable({ extension })`. A versão atual começa com:

```tsx
function CallsByTypeTable({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryOverview(extension);
  const byType = data?.calls.by_type;
```

Trocar por (adiciona estado + handler; e na linha de dados, torna a `DataTable.Row` clicável e as células Atendidas/Não atendidas/métricas com `stopPropagation`):

```tsx
function CallsByTypeTable({ extension }: { extension: string }) {
  const { data, isLoading } = useExtensionSummaryOverview(extension);
  const byType = data?.calls.by_type;

  const [modal, setModal] = useState<{
    variant: CallTypeVariant;
    disposition?: CallDisposition;
  } | null>(null);

  const open = (variant: CallTypeVariant, disposition?: CallDisposition) =>
    setModal({ variant, disposition });
```

E na renderização das linhas de dados (o ramo `: BY_TYPE_ORDER.map((dir) => { const row = byType[dir]; return (...) })`), trocar a `<DataTable.Row key={dir}>` e as 3 células relevantes por:

```tsx
                return (
                  <DataTable.Row
                    key={dir}
                    onClick={() => open(dir)}
                    className="cursor-pointer"
                  >
                    <DataTable.Cell>
                      <span className="text-sm font-medium">
                        {BY_TYPE_LABEL[row.type]}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell align="right">
                      <span className="text-sm font-medium">{row.total}</span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(dir, "ANSWERED");
                      }}
                    >
                      <span className="text-sm text-emerald-700 dark:text-emerald-400">
                        {row.answered}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(dir, "NO ANSWER");
                      }}
                    >
                      <span className="text-sm text-rose-600 dark:text-rose-400">
                        {row.not_answered}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-default"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-mono">
                        {sec2time(row.tma_sec)}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-default"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-mono">
                        {sec2time(row.billsec_sum)}
                      </span>
                    </DataTable.Cell>
                    <DataTable.Cell
                      align="right"
                      className="cursor-default"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-mono">
                        {sec2time(row.ringing_sec)}
                      </span>
                    </DataTable.Cell>
                  </DataTable.Row>
                );
```

> Mantém o conteúdo das células idêntico ao atual — só adiciona `onClick`/`className`. As células Tipo e Total não têm `onClick` próprio → herdam o clique da linha (= abre "todos").

- [ ] **Step 3: Renderizar o modal ao final da `CallsByTypeTable`**

Logo antes do `</div>` que fecha o card `<div className="rounded-xl border bg-card p-4">`, adicionar:

```tsx
      {modal && (
        <CallTypeRecordsModal
          open={modal !== null}
          onOpenChange={(o) => {
            if (!o) setModal(null);
          }}
          variant={modal.variant}
          extension={extension}
          date={data?.date ?? ""}
          disposition={modal.disposition}
        />
      )}
```

- [ ] **Step 4: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 5: Verificar ao vivo (Playwright, porta 88)**

Navegar a um resumo de ramal: `http://localhost:88/pbx/extensions/{ext}/summary` (login admin/admin; escolher um ramal com chamadas hoje). Na tabela "Por tipo de chamada":
- Clicar na **linha** "Recebidas" → modal abre com título `Recebidas · Ramal {ext} · dd/mm/aaaa`, tabela com registros, paginação se houver >1 página.
- Clicar no número **Atendidas** de "Originadas" → título termina em `· Atendidas`; só atendidas.
- Clicar no número **Não Atendidas** → título `· Não atendidas`.
- Clicar em **TMA/Falado/Esperando** → NÃO abre modal.
- Botão **"Ver em Chamadas"** → navega para `/call-records/{tipo}?extension=...&start_date=...&end_date=...` e a página abre filtrada.

Expected: todos os comportamentos acima. Sem erros no console.

---

## Task 5: Frontend — fiar o modal no resumo do OPERADOR (`CallCenterOperadoresResumo`)

**Files:**
- Modify: `ez-call-frontend/src/views/CallCenterOperadoresResumo.tsx` (função `CallsByTypeTable`, ~linhas 951–1010)

- [ ] **Step 1: Importar o modal e os tipos**

No bloco de imports, adicionar (o arquivo já importa `useRouter`; garantir `useState` de `"react"`):

```tsx
import { CallTypeRecordsModal } from "@/modules/call-records/call-type-records-modal";
import type {
  CallTypeVariant,
  CallDisposition,
} from "@/hooks/use-call-type-records";
```

> Se `useState` ainda não estiver no import de `"react"`, adicioná-lo lá. NÃO duplicar o import de `react`.

- [ ] **Step 2: Adicionar estado + clique (ramal vem de `data.agent.extension`)**

No início da função:

```tsx
function CallsByTypeTable({ agentId }: { agentId: string }) {
  const { data, isLoading } = useAgentSummaryOverview(agentId);
  const byType = data?.calls.by_type;
  const extension = data?.agent.extension ?? "";

  const [modal, setModal] = useState<{
    variant: CallTypeVariant;
    disposition?: CallDisposition;
  } | null>(null);

  const open = (variant: CallTypeVariant, disposition?: CallDisposition) =>
    setModal({ variant, disposition });
```

- [ ] **Step 3: Tornar linha/células clicáveis (idêntico ao Task 4 Step 2)**

Aplicar a MESMA transformação do Task 4 Step 2 à `DataTable.Row key={dir}` e suas 5 células de número (Total herda da linha; Atendidas→`open(dir,"ANSWERED")`; Não Atendidas→`open(dir,"NO ANSWER")`; TMA/Falado/Esperando→`stopPropagation` sem abrir). O JSX das células do operador é idêntico ao do ramal (mesmos campos `row.total/answered/not_answered/tma_sec/billsec_sum/ringing_sec`), então o bloco a aplicar é exatamente o do Task 4 Step 2.

- [ ] **Step 4: Renderizar o modal ao final da `CallsByTypeTable`**

Antes do `</div>` que fecha o card `<div className="rounded-xl border bg-card p-4">`:

```tsx
      {modal && extension && (
        <CallTypeRecordsModal
          open={modal !== null}
          onOpenChange={(o) => {
            if (!o) setModal(null);
          }}
          variant={modal.variant}
          extension={extension}
          date={data?.date ?? ""}
          disposition={modal.disposition}
        />
      )}
```

- [ ] **Step 5: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 6: Verificar ao vivo (Playwright, porta 88)**

Navegar a um resumo de operador: `http://localhost:88/call-center/agents/{id}/summary` (operador com chamadas hoje). Repetir as verificações do Task 4 Step 5 (linha abre todos; Atendidas/Não atendidas filtram; métricas não abrem; "Ver em Chamadas" navega). Confirmar que o **ramal no título** bate com o ramal do agente.

Expected: comportamentos OK; sem erros no console.

---

## Task 6: Verificação final integrada

- [ ] **Step 1: Gate de tipos limpo**

Run: `npx tsc --noEmit`
Expected: 0 erros em todo o projeto.

- [ ] **Step 2: Conferir retrocompatibilidade da página Chamadas**

Navegar `http://localhost:88/call-records/incoming` (sem `source`) e confirmar que a listagem continua carregando normalmente (lê `cdr_logs`, comportamento inalterado).

- [ ] **Step 3: Conferir consistência de contagem (esperado pequeno desvio)**

Comparar o número de uma linha do resumo (ex.: Recebidas = N, de `call_processed`) com a contagem do modal (de `cdr_recents`, ao vivo). Pode haver desvio de 1–2 chamadas mais recentes — é o trade-off documentado na spec, não um bug.

- [ ] **Step 4: (Opcional) Modo apresentação `?mock=1`**

Abrir um resumo com `?mock=1` e clicar numa linha. Se o modal vier vazio, é porque o handler de presentation de `/call/reports/*` não casa com a query incluindo `source=recent` — registrar como follow-up (não bloqueia o caminho real). Ajuste, se necessário: tornar o matcher do handler de presentation insensível ao param `source`.

---

## Self-review (cobertura da spec)

- **§3 fonte cdr_recents** → Task 1 (factory por `?source=recent`).
- **§4 backend (5 callsites ao vivo, 7 download intactos)** → Task 1 Steps 2–3.
- **§5 interação (linha=todos; Atendidas=ANSWERED; Não atendidas=NO ANSWER; métricas não disparam)** → Task 4 Step 2 / Task 5 Step 3.
- **§6 modal (Dialog 5xl + CallRecordTable + paginação/sort + link "Ver em Chamadas")** → Task 3.
- **§7 arquivos** → hook (Task 2), modal (Task 3), 2 views (Tasks 4–5), backend (Task 1). **Sem edição em `call-records.ts`** (os métodos `list*` aceitam a query string crua → `source=recent` vai nos params do hook).
- **§9 edge cases** → ramal ausente guardado (`modal && extension`, `enabled`/`key` exigem extension+date); dia vazio tratado por `EmptyState` do `CallRecordTable`; presentation = Task 6 Step 4; UNION usa `$factory` em todas as partes (Task 1 Step 3); verificação tsc/Playwright/curl ao longo das tasks.
- **§10 fora de escopo** → sem rotas novas, sem filtros/download no modal, sem extração de componente compartilhado.
