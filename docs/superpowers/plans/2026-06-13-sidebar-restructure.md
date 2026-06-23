# Reestruturação do Sidebar — Implementation Plan

> ⚠️ **CORREÇÃO PÓS-EXECUÇÃO (2026-06-13) — leia antes de usar este plano.**
> As Tasks 1 e 2 abaixo (fundir as 3 views de Registros numa view única `CallRecordsCalls` com `?type=` + redirects) foram **revertidas**. Motivo: `CallRecordTable`/`CallRecordsFilters` recebem prop `variant` (`incoming`/`outgoing`/`internal`) que muda colunas/filtros — **só `incoming` mostra a coluna/filtro "Fila"**; uma view única quebraria isso. **O que de fato ficou no código:** as **3 páginas/views permanecem** (`CallRecords{Incoming,Outgoing,Internal}.tsx` + pages `/call-records/{incoming,outgoing,internal}`), cada uma passando seu `variant` e com título "Chamadas"; a **navegação por abas** é o novo componente `src/modules/call-records/call-records-tabs.tsx` (`CallRecordsTabs` = `Tabs variant="pill"` full-width com ícone, navega por rota); sidebar "Chamadas" → `/call-records/incoming`. **Não há** view `CallRecordsCalls`, rota `/call-records/calls`, hook genérico `useCallRecords`, nem redirects. A **Task 3 (nav.ts) vale** como descrita, exceto o href de "Chamadas" = `/call-records/incoming`. Detalhe canônico no spec (seção 5, atualizada) e na memória `project_sidebar_restructure_visao_geral_chamadas_tabs`.
>
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganizar o sidebar (rename "Dashboard" → "Visão Geral", aninhar a Visão Geral em "Relatórios" onde faz sentido, manter Operadores/relatórios do CC, criar acordeon Relatórios em Filas, achatar Registros) e fundir as 3 páginas de registros de chamada (Recebidas/Realizadas/Internas) em uma única view com abas Entrada/Saída/Interna.

**Architecture:** Mudança quase inteiramente declarativa em `src/config/nav.ts` (estrutura de `adminNavGroups`). A única mudança de código de feature é consolidar 3 views quase idênticas (`CallRecordsIncoming/Outgoing/Internal`) numa view única `CallRecordsCalls` com `Tabs variant="pill"`, parametrizada por um hook genérico `useCallRecords(variant)`. Rotas antigas viram redirects no `next.config.mjs`.

**Tech Stack:** Next.js 14 App Router, TypeScript, SWR (`useGenericData`/`useUrlFilters`), componentes catalogados (`Tabs`, `PageHeader`, `ActionBar`, `DateRangePicker`, `CallRecordTable`), lucide-react icons.

**Convenções deste projeto (substituem o default TDD do skill):**
- **Não há unit test runner** (sem jest/vitest). Verificação = `npx tsc --noEmit` (gate obrigatório) + `npm run lint` + validação visual via Playwright (MCP browser).
- **Workspace não é git** — não há passos de commit. Cada tarefa termina com o gate tsc/lint.
- **Dev já está rodando.** Acessar **sempre via `http://localhost:88`** (não `:3000` — cookie `EZCALL` SameSite=Lax). HMR recarrega sozinho; mudanças em rota nova podem exigir um reload da página.
- **Regra de ouro de imports:** componentes catalogados via `@/components` (barrel) ou seus paths catalogados (`@/components/PageHeader` etc., como já faz o código existente). Nunca `@/components/ui/*` em feature code.

---

## Estrutura de arquivos

| Arquivo | Responsabilidade | Ação |
|---|---|---|
| `src/hooks/use-call-records.ts` | Hooks de dados dos registros | Modificar: adicionar `useCallRecords(variant)` genérico; os 3 named viram delegadores |
| `src/views/CallRecordsCalls.tsx` | View unificada de chamadas (abas) | **Criar** |
| `src/app/(protected)/call-records/calls/page.tsx` | Rota da view unificada | **Criar** |
| `src/views/CallRecordsIncoming.tsx`, `CallRecordsOutgoing.tsx`, `CallRecordsInternal.tsx` | Views antigas (substituídas) | **Remover** |
| `src/app/(protected)/call-records/{incoming,outgoing,internal}/page.tsx` | Rotas antigas | **Remover** |
| `next.config.mjs` | Redirects das rotas antigas → nova | Modificar |
| `src/config/nav.ts` | Estrutura do sidebar | Modificar (o grosso) |

`src/views/CallRecords.tsx` (dashboard/Visão Geral de Registros), `src/modules/call-records/call-record-table.tsx`, `call-records-filters.tsx` e `src/lib/api/call-records.ts` **não mudam**.

---

### Task 1: Hook genérico + view unificada de Chamadas + rota

Cria a rota `/call-records/calls` funcionando, antes de o nav apontar para ela.

**Files:**
- Modify: `src/hooks/use-call-records.ts:14-47`
- Create: `src/views/CallRecordsCalls.tsx`
- Create: `src/app/(protected)/call-records/calls/page.tsx`

- [ ] **Step 1: Adicionar hook genérico `useCallRecords(variant)` e delegar os 3 named**

Substituir o bloco das linhas 14-47 de `src/hooks/use-call-records.ts` (constante `REPORT_DATE_FILTERS` + os 3 `export function useIncoming/Outgoing/InternalCallRecords`) por:

```ts
const REPORT_DATE_FILTERS = ["start_date", "end_date"];

/**
 * Hook genérico de registros de chamada, parametrizado pela variante
 * (entrada/saída/interna). Compartilha a mecânica de filtros/sort/paginação
 * via `useGenericData` — só troca o fetcher e a cacheKeyPrefix.
 *
 * `CallReportVariant` ("incoming" | "outgoing" | "internal") é a fonte única
 * do tipo, reusada também por `callRecordsDownloadUrl`.
 */
export function useCallRecords(variant: CallReportVariant) {
  return useGenericData<CallRecord>({
    fetcher: (params) =>
      variant === "outgoing"
        ? callRecordsApi.listOutgoing(params)
        : variant === "internal"
          ? callRecordsApi.listInternal(params)
          : callRecordsApi.listIncoming(params),
    cacheKeyPrefix: `call-records-${variant}`,
    defaultSortBy: "calldate",
    defaultSortOrder: "DESC",
    hiddenFilterKeys: REPORT_DATE_FILTERS,
    preservedOnClearKeys: REPORT_DATE_FILTERS,
  });
}

// Delegadores mantidos por compatibilidade (consumidos por hooks/views legados).
export const useIncomingCallRecords = () => useCallRecords("incoming");
export const useOutgoingCallRecords = () => useCallRecords("outgoing");
export const useInternalCallRecords = () => useCallRecords("internal");
```

E adicionar o import do tipo no topo do arquivo (junto aos imports existentes, após a linha 8 `import type { CallRecord } ...`):

```ts
import type { CallReportVariant } from "@/lib/api/call-records";
```

> Mantém o comentário-bloco existente sobre `REPORT_DATE_FILTERS` (linhas 10-14) acima da constante, se desejar — não é obrigatório repeti-lo. `useGenericData`, `callRecordsApi` e `CallRecord` já estão importados no arquivo.

- [ ] **Step 2: Criar a view unificada `src/views/CallRecordsCalls.tsx`**

```tsx
/**
 * Chamadas Page (Registros)
 *
 * Listagem unificada de registros de chamada com abas Entrada/Saída/Interna.
 * Substitui as 3 views separadas (Recebidas/Realizadas/Internas).
 *
 * Funcionalidades:
 * - Abas pill para alternar entre os 3 tipos de registro
 * - Tabela paginada + filtros + ordenação (estado compartilhado na URL entre abas)
 * - Download XLSX por aba (variant correta)
 *
 * @module views/CallRecordsCalls
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallRecords } from "@/hooks/use-call-records";
import { CallRecordTable } from "@/modules/call-records/call-record-table";
import { CallRecordsFilters } from "@/modules/call-records/call-records-filters";
import Pagination from "@/components/Pagination";
import { PageHeader } from "@/components/PageHeader";
import { ActionBar } from "@/components/ActionBar";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Button } from "@/components/Button";
import { Tabs } from "@/components";
import {
  callRecordsDownloadUrl,
  type CallReportVariant,
} from "@/lib/api/call-records";

const TABS: { value: CallReportVariant; label: string }[] = [
  { value: "incoming", label: "Entrada" },
  { value: "outgoing", label: "Saída" },
  { value: "internal", label: "Interna" },
];

function isVariant(v: string | null): v is CallReportVariant {
  return v === "incoming" || v === "outgoing" || v === "internal";
}

export default function CallRecordsCalls() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Aba inicial vem do ?type= (deep-link / redirect das rotas antigas); depois
  // o estado vive em React local. O ?type= é removido da URL no mount para não
  // ser interpretado como filtro pelo useUrlFilters (que trata params
  // desconhecidos como filtro e os enviaria ao backend / os apagaria no Limpar).
  const [tab, setTab] = useState<CallReportVariant>(() => {
    const t = searchParams?.get("type") ?? null;
    return isVariant(t) ? t : "incoming";
  });

  useEffect(() => {
    if (!searchParams?.get("type")) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("type");
    const qs = params.toString();
    router.replace(qs ? `/call-records/calls?${qs}` : "/call-records/calls");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    data,
    isLoading,
    pagination,
    goToPage,
    filters,
    activeFiltersCount,
    applyFilters,
    clearFilters,
    sorts,
    applySort,
  } = useCallRecords(tab);

  const records = useMemo(() => data ?? [], [data]);

  const handleDownload = () =>
    window.open(callRecordsDownloadUrl(tab, filters), "_blank");

  return (
    <>
      <PageHeader
        title="Chamadas"
        actions={
          <ActionBar>
            <DateRangePicker
              value={{
                start_date: filters.start_date as string | undefined,
                end_date: filters.end_date as string | undefined,
              }}
              onValueChange={(range) => applyFilters(range)}
            />
            <Button variant="outline" size="md" onClick={handleDownload}>
              Baixar
            </Button>
            <CallRecordsFilters
              filters={filters}
              activeCount={activeFiltersCount}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </ActionBar>
        }
      />

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as CallReportVariant)}
        variant="pill"
        className="mb-4"
      >
        <Tabs.List>
          {TABS.map((t) => (
            <Tabs.Trigger key={t.value} value={t.value}>
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>

      <CallRecordTable
        records={records}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
      />

      <Pagination pagination={pagination} onPageChange={goToPage} />
    </>
  );
}
```

> **Por que `tab` em estado local + strip do `?type=`:** `useUrlFilters` (lido por `useCallRecords`→`useGenericData`) trata QUALQUER query param não-reservado como filtro (`src/hooks/use-url-filters.ts:130-134`) e o `clearFilters` apaga-o. Deixar `?type=` na URL vazaria `type` para o backend e o "Limpar Filtros" zeraria a aba. Lendo no mount e removendo da URL, a aba fica em React local e o `useCallRecords` só vê page/sort/filtros legítimos. Trocar de aba troca `cacheKeyPrefix`/fetcher → SWR refaz o fetch da variante; filtros/datas seguem compartilhados (vêm da URL).

- [ ] **Step 3: Criar a page `src/app/(protected)/call-records/calls/page.tsx`**

```tsx
"use client";
export const dynamic = "force-dynamic";

import CallRecordsCalls from "@/views/CallRecordsCalls";

export default function Page() {
  return <CallRecordsCalls />;
}
```

- [ ] **Step 4: Gate TypeScript + lint**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit && npm run lint`
Expected: zero erros de tipo; lint sem erros novos. (Se o lint apontar `Tabs` sem `Tabs.Content`, é esperado e não é erro — o pill aqui é um seletor de modo, padrão já usado no Relatório Operacional.)

- [ ] **Step 5: Verificação visual (Playwright MCP)**

1. `browser_navigate` → `http://localhost:88/call-records/calls`
2. Se cair na tela de login: logar com `admin` / `admin`, então renavegar.
3. `browser_snapshot` → confirmar: título "Chamadas"; três abas pill **Entrada / Saída / Interna** (Entrada ativa); ActionBar com DateRangePicker + "Baixar" + Filtros; tabela de registros carregada.
4. `browser_click` na aba "Saída" → a tabela recarrega (registros de saída). Repetir em "Interna".
Expected: as 3 abas alternam o conteúdo; sem erro de console (`browser_console_messages` limpo de erros).

---

### Task 2: Redirects das rotas antigas + remoção das views/pages antigas

**Files:**
- Modify: `next.config.mjs:39-43` (array do `redirects()`)
- Delete: `src/app/(protected)/call-records/incoming/page.tsx`, `.../outgoing/page.tsx`, `.../internal/page.tsx`
- Delete: `src/views/CallRecordsIncoming.tsx`, `src/views/CallRecordsOutgoing.tsx`, `src/views/CallRecordsInternal.tsx`

- [ ] **Step 1: Adicionar 3 redirects no `next.config.mjs`**

Dentro do `async redirects() { return [ ... ] }`, adicionar estas 3 entradas ao array (logo após as entradas `/operador*` existentes):

```js
      {
        source: "/call-records/incoming",
        destination: "/call-records/calls?type=incoming",
        permanent: true,
      },
      {
        source: "/call-records/outgoing",
        destination: "/call-records/calls?type=outgoing",
        permanent: true,
      },
      {
        source: "/call-records/internal",
        destination: "/call-records/calls?type=internal",
        permanent: true,
      },
```

> Sem `basePath: false` (diferente do rewrite da API) — são rotas de página, então o `basePath` deve ser aplicado, igual aos redirects `/operador*`. O Next preserva os query params da URL original e os mescla com `?type=`.

- [ ] **Step 2: Remover as 3 pages antigas**

Run:
```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
rm src/app/\(protected\)/call-records/incoming/page.tsx
rm src/app/\(protected\)/call-records/outgoing/page.tsx
rm src/app/\(protected\)/call-records/internal/page.tsx
rmdir src/app/\(protected\)/call-records/incoming src/app/\(protected\)/call-records/outgoing src/app/\(protected\)/call-records/internal
```

- [ ] **Step 3: Remover as 3 views antigas**

Run:
```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend
rm src/views/CallRecordsIncoming.tsx src/views/CallRecordsOutgoing.tsx src/views/CallRecordsInternal.tsx
```

- [ ] **Step 4: Confirmar que nada mais importa as views/rotas removidas**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && grep -rn "CallRecordsIncoming\|CallRecordsOutgoing\|CallRecordsInternal\|call-records/incoming\|call-records/outgoing\|call-records/internal" src`
Expected: **nenhuma** ocorrência (o nav.ts ainda não foi alterado, mas ele referencia `/call-records/incoming` etc. nos itens antigos — então é esperado ver as 3 referências em `src/config/nav.ts`; elas somem na Task 3). Qualquer outra ocorrência fora de `nav.ts` deve ser investigada.

- [ ] **Step 5: Gate TypeScript + lint**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit && npm run lint`
Expected: zero erros. (Reiniciar o dev server **não** é necessário; mudar `next.config.mjs` exige reload — o HMR pode não recarregar redirects automaticamente.)

- [ ] **Step 6: Verificação visual (Playwright MCP) — redirects**

1. `browser_navigate` → `http://localhost:88/call-records/outgoing`
2. `browser_snapshot` → a URL final deve ser `/call-records/calls` (com `type` consumido/strippado) e a aba **Saída** ativa.
3. Repetir com `/call-records/internal` (aba **Interna**) e `/call-records/incoming` (aba **Entrada**).
Expected: cada rota antiga abre a view nova na aba correta. (Se o redirect não disparar, recarregar o dev — `next.config.mjs` é lido no boot.)

---

### Task 3: Reestruturar `src/config/nav.ts`

**Files:**
- Modify: `src/config/nav.ts:18-208` (bloco de imports de ícones + `adminNavGroups`)

- [ ] **Step 1: Atualizar o import de ícones (remover não-usados)**

Substituir o bloco de import `lucide-react` (linhas 19-38) por (remove `PhoneIncoming`, `PhoneOutgoing`, `PhoneForwarded`, `Target`, `BookOpen`, que deixam de ser usados):

```ts
import {
  Home,
  LayoutDashboard,
  Building2,
  PhoneCall,
  Headphones,
  Briefcase,
  FileBarChart,
  Pause,
  UserCog,
  List,
  Activity,
  Megaphone,
  type LucideIcon,
} from "lucide-react";
```

- [ ] **Step 2: Substituir `adminNavGroups`**

Substituir todo o array `export const adminNavGroups: NavGroup[] = [ ... ];` (linhas 80-208) por:

```ts
export const adminNavGroups: NavGroup[] = [
  {
    title: null,
    items: [{ label: "Home", href: "/", icon: Home, always: true }],
  },
  {
    title: "PABX",
    module: "pbx",
    requires: "pbx",
    items: [
      { label: "Departamentos", href: "/pbx/departments", icon: Building2 },
      { label: "Ramais", href: "/pbx/extensions", icon: PhoneCall },
      {
        // Pai-acordeon SEM `requires`: assim a "Visão Geral" (sem permissão)
        // aparece para quem só tem o módulo; os relatórios reais ficam gated
        // por `reports` em cada filho.
        label: "Relatórios",
        href: "/pbx/reports",
        icon: FileBarChart,
        children: [
          { label: "Visão Geral", href: "/pbx" },
          {
            label: "Sintético",
            href: "/pbx/reports/synthetic",
            requires: "reports",
          },
          {
            label: "Analítico",
            href: "/pbx/reports/analytic",
            requires: "reports",
          },
        ],
      },
    ],
  },
  {
    title: "Call Center",
    module: "callcenter",
    requires: "callcenter",
    items: [
      { label: "Projetos", href: "/call-center/projects", icon: Briefcase },
      { label: "Pausas", href: "/call-center/pauses", icon: Pause },
      { label: "Operadores", href: "/call-center/agents", icon: UserCog },
      {
        label: "Relatórios",
        href: "/call-center/reports",
        icon: FileBarChart,
        children: [
          { label: "Visão Geral", href: "/call-center" },
          {
            label: "Sintético",
            href: "/call-center/reports/synthetic",
            requires: "reports",
          },
          {
            label: "Analítico",
            href: "/call-center/reports/analytic",
            requires: "reports",
          },
          {
            label: "Operacional",
            href: "/call-center/reports/operational",
            requires: "reports",
          },
          {
            label: "Pausas",
            href: "/call-center/reports/pauses",
            requires: "reports",
          },
          {
            label: "Desbloqueios",
            href: "/call-center/reports/unlocks",
            requires: "reports",
          },
        ],
      },
    ],
  },
  {
    title: "Filas",
    requires: "queues",
    items: [
      { label: "Filas", href: "/queues/manage", icon: List },
      {
        // `/queues/reports` não tem página — é só chave de expand/active do
        // acordeon (o pai não navega). SEM `requires` (ver PABX).
        label: "Relatórios",
        href: "/queues/reports",
        icon: FileBarChart,
        children: [
          { label: "Visão Geral", href: "/queues" },
          { label: "SLA", href: "/queues/sla", requires: "reports" },
        ],
      },
    ],
  },
  {
    title: "Registros",
    requires: "reports",
    items: [
      { label: "Visão Geral", href: "/call-records", icon: LayoutDashboard },
      { label: "Chamadas", href: "/call-records/calls", icon: PhoneCall },
    ],
  },
  {
    title: "Discador",
    module: "dialer",
    requires: "dialer",
    items: [
      { label: "Visão Geral", href: "/dialer", icon: LayoutDashboard },
      { label: "Campanhas", href: "/dialer/campaigns", icon: Megaphone },
    ],
  },
  {
    title: "Monitoramento",
    requires: "monitor",
    items: [
      { label: "Visão Geral", href: "/monitoring", icon: Activity },
      { label: "Agentes", href: "/monitoring/agents", icon: Headphones },
      { label: "Filas", href: "/monitoring/queues", icon: List },
      { label: "Ramais", href: "/monitoring/extensions", icon: PhoneCall },
    ],
  },
];
```

> A lógica de visibilidade/active (`getVisibleNavGroups`, `isItemActive`) **não muda** — já trata: (a) pai-acordeon mantido se tiver ≥1 filho visível, então usuário sem `reports` vê "Relatórios" só com "Visão Geral"; (b) Visão Geral com href de 2 segmentos (`/pbx`, `/call-center`, `/queues`) casa por igualdade exata; estando nela, o acordeon auto-expande via `hasActiveChild`.

- [ ] **Step 3: Gate TypeScript + lint**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit && npm run lint`
Expected: zero erros (sem ícone não-usado; sem referência a `/call-records/{incoming,outgoing,internal}` restante).

- [ ] **Step 4: Verificação visual (Playwright MCP) — árvore do sidebar**

Com usuário **admin** (admin/admin) logado em `http://localhost:88`:
1. `browser_snapshot` do sidebar → confirmar a árvore:
   - **PABX:** Departamentos · Ramais · Relatórios ▸
   - **Call Center:** Projetos · Pausas · Operadores · Relatórios ▸
   - **Filas:** Filas · Relatórios ▸
   - **Registros:** Visão Geral · Chamadas
   - **Discador:** Visão Geral · Campanhas
   - **Monitoramento:** Visão Geral · Agentes · Filas · Ramais
2. `browser_click` em "Relatórios" do PABX → expande mostrando **Visão Geral / Sintético / Analítico**; clicar "Visão Geral" → navega para `/pbx` e o dashboard do PABX carrega.
3. Repetir: "Relatórios" do Call Center expande os 6 filhos (Visão Geral + Sintético + Analítico + Operacional + Pausas + Desbloqueios); "Relatórios" de Filas expande Visão Geral + SLA.
4. Registros → "Chamadas" abre `/call-records/calls` com as 3 abas.
5. Discador/Monitoramento → "Visão Geral" navega para `/dialer` e `/monitoring`.
Expected: árvore conforme acima; navegação correta; ao estar em `/pbx`, o acordeon "Relatórios" do PABX aparece auto-expandido com "Visão Geral" destacada.

---

### Task 4: Verificação final consolidada

- [ ] **Step 1: Gate final**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit && npm run lint`
Expected: zero erros.

- [ ] **Step 2: Walkthrough Playwright completo**

1. Logado como admin em `http://localhost:88`:
   - Navegar por todas as Visões Gerais (PABX `/pbx`, CC `/call-center`, Filas `/queues`, Registros `/call-records`, Discador `/dialer`, Monitoramento `/monitoring`) — cada uma carrega o dashboard correto.
   - Em Registros → Chamadas: trocar as 3 abas e baixar (botão "Baixar") na aba "Saída" — confirmar que abre nova janela com URL contendo `/call/reports/outgoing/?...download=true` (`browser_network_requests` ou inspeção da URL).
   - Confirmar redirects: `/call-records/incoming|outgoing|internal` abrem a aba certa.
2. `browser_console_messages` → sem erros.
Expected: tudo verde; nenhum 404; downloads com a variante correta por aba.

- [ ] **Step 3: (Opcional) Visibilidade sem permissão `reports`**

Se houver usuário de teste com módulo PBX/CC mas **sem** a permissão `reports`: logar e confirmar que o acordeon "Relatórios" mostra **apenas** "Visão Geral" (os relatórios reais somem). Se não houver tal usuário, registrar como verificação manual pendente — o comportamento é garantido pela lógica de `getVisibleNavGroups` (filho-Visão-Geral sem `requires` + pai sem `requires`).

---

## Self-Review

**1. Spec coverage** (contra `2026-06-13-sidebar-restructure-design.md`):
- Rename Dashboard→Visão Geral (todos os módulos) → Task 3 ✓
- Visão Geral aninhada em Relatórios sem exigir `reports` (PABX/CC/Filas) → Task 3, pai sem `requires` + filho sem `requires` ✓
- CC mantém Operadores + 5 relatórios → Task 3 ✓
- Filas ganha acordeon Relatórios {Visão Geral, SLA} → Task 3 ✓
- Registros achatado {Visão Geral, Chamadas} → Task 3 ✓
- Monitoramento mantém Ramais (engano do rascunho) → Task 3 ✓
- Ordem Visão Geral → Sintético → Analítico → Task 3 ✓
- Acordeons fechados por default (sem mexer no Sidebar.tsx) → nenhuma mudança em `Sidebar.tsx` ✓
- Merge das 3 views em Chamadas com abas Entrada/Saída/Interna + `?type=` → Task 1 ✓
- Rota `/call-records/calls` + redirects das 3 antigas → Task 1 + Task 2 ✓
- Rotas dos 5 módulos preservadas → Task 3 (nenhuma rota nova além de `/call-records/calls`) ✓
- Verificação tsc + Playwright → Tasks 1-4 ✓

**2. Placeholder scan:** nenhum TBD/TODO; todo step de código tem o código completo; comandos exatos com expected. ✓

**3. Type consistency:** `CallReportVariant` (`"incoming"|"outgoing"|"internal"`) é a fonte única, reusada por `useCallRecords`, pela view e por `callRecordsDownloadUrl` (já existente). `tab` é `CallReportVariant`. `callRecordsApi.list{Incoming,Outgoing,Internal}(params)` mantém a mesma forma de chamada do código atual (compatível com `useGenericData`). `Tabs` usado como `value`/`onValueChange`/`variant="pill"` conforme API catalogada. ✓
