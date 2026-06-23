# CLAUDE.md — EzCall Frontend

> Premissas e regras de engenharia para este projeto. Leia primeiro. Quando tiver dúvida, prefira o que está aqui ao que parece intuitivo.

## ⚠️ Leitura obrigatória antes de tocar em código

Este CLAUDE.md é o **resumo executivo**. As regras canônicas estão em outros arquivos — sempre consulte estes antes de criar ou alterar componentes/views/hooks:

1. **[AGENTS.md](AGENTS.md)** (448 linhas, fonte de verdade) — regras de componentes, formulários, mutations, cache, toast, ActionBar, FilterDrawer, padrão de mutação em hook, padrão de Header. **O addendum no final tem as regras específicas do EzCall** (auth dual, trailing slash, nginx, cache layers, invalidação SWR de item vs lista).
2. **[docs/COMPONENT_GUIDELINES.md](docs/COMPONENT_GUIDELINES.md)** — catálogo de mapeamento `ui/* → catalogado` e regra do barrel.
3. **[docs/MONITORING_RULES.md](docs/MONITORING_RULES.md)** — regras canônicas do módulo de monitoramento (universo de ramais, cascata de Indisponível, shapes WS problemáticos, performance Sets/Maps, modo apresentação). **Leia antes de tocar em `src/modules/monitoring/*` ou `useMonitoringPanel`.**
4. **[docs/PREFERENCES.md](docs/PREFERENCES.md)** — sistema de preferências de UI por usuário (`usePreference`). **Use sempre que precisar persistir estado UI** (filtros, toggles, ordenação) — não escreva `localStorage` direto.
5. **[docs/PERMISSIONS.md](docs/PERMISSIONS.md)** — autorização **por área/módulo** (10 chaves: admin, callcenter, pbx, monitor, reports, etc.). **Use `<Can>` / `<RequirePermission>` / `hasPermission()` em vez de `isAdmin()` ou `role === "X"`** ao gating UI. Catálogo em `src/lib/permissions.ts` espelha `ez-call-api/App/Config/permissions.php`.
6. **[docs/CHART_COLORS.md](docs/CHART_COLORS.md)** — paleta canônica de gráficos (recharts). Tabela conceito → token (`Atendidas → answered_strong`, `Abandonadas → attention`, `SLA → inbound`, etc.). **Leia antes de criar/alterar charts.** Tokens deprecados marcados com `@deprecated` em `chart-colors.ts`.
7. **MCP server (`mcp-server/`)** — quando disponível via `.mcp.json`, expõe ferramentas `list_components`, `get_component`, `get_design_tokens`, `get_screenshot`. **Use antes de inventar componentes.** Exemplo: ao precisar de campo numérico, chame `list_components` filtrando "Form Fields" — vai aparecer `NumberInput` pronto, em vez de fazer `<Input>` com `onKeyDown` manual.
8. **Storybook** (`npm run storybook`, porta 6006) — catálogo visual interativo. Se o componente não está lá, ainda não existe; criar no nível dos componentes pai.

Quando este CLAUDE.md e o AGENTS.md divergirem, **o AGENTS.md vence** — ele é a fonte de verdade e foi atualizado mais recentemente. Este arquivo deve refletir o AGENTS.md, não substituí-lo.

## Contexto do projeto

EzCall é a plataforma de atendimento (PABX + Call Center + Filas + Monitoramento) construída sobre o **frontend base do CRM** (`/Users/carlos/root/ezcrm/versions/base/frontend`). O design system, hooks genéricos, layout e padrões visuais vêm desse base — **siga o base como referência sempre que possível**.

- **Frontend**: Next.js 14 App Router (TypeScript, Tailwind, shadcn/ui, SWR, React Hook Form + Zod)
- **Backend**: PHP Slim + Eloquent em container Docker, exposto em `http://localhost:88/ezcall/api`
- **Containers**: o projeto roda em containers (Docker Compose). O frontend dev escuta em `localhost:3000` — **não tentar subir o dev server, já está rodando**
- **Auth**: JWT Bearer token em `localStorage` (`ezcall_token` para admin, `ezcall_agent_token` para agente). WebSocket usa cookie `EZCALL` (mantemos `credentials: "include"`)

## Repositórios irmãos

- `../ez-call-api` — backend Slim PHP
- `../ez-call-server-ws` — WebSocket de monitoramento
- `../ez-call-agent-ws` — WebSocket do painel do agente
- `/Users/carlos/root/ezcrm/versions/base/frontend` — **base de referência** (NÃO `ezcrm-beta`, que é uma versão diferente)

---

## Regra de ouro de componentes

**Em views/módulos importe sempre do barrel `@/components`. NUNCA importe direto de `@/components/ui/*` em código de feature.**

```tsx
// ✅ Faça
import { Button, Card, Tabs, Dialog, Confirm, ConfirmWithAwareness, RowActionsMenu, Popover, Skeleton } from "@/components";

// ❌ Não faça (vaza primitivo shadcn no código de feature)
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/popover";
```

O barrel `src/components/index.ts` reexporta:
- Componentes catalogados (`@/components/Button`, `Card`, `Dialog`, `Tabs`, `Dropdown`, `DataTable`, `Tooltip`, `InfoHint`, `Pagination`, `Loading`, `ActionBar`, `BulkActionsToolbar`, `FilterDrawer`, `SearchableSelect`, `AutoComplete`, `SubNav`, `Layout`, `Sidebar`, `Alert`, `Badge`, `Avatar`).
- Primitivos shadcn ainda sem wrapper (`Popover`, `Separator`, `Skeleton`) — re-exportados pelo barrel para que feature code use um único path.

As **exceções** ao "não importe `ui/*`" são:
- `src/components/*.tsx` — os wrappers catalogados encapsulam o primitivo (ex.: `Tooltip.tsx` consome `ui/tooltip`).
- `src/views/StyleGuide.tsx` — catálogo visual, importa primitivos para documentação.
- `src/modules/common/skeleton.tsx` — wrapper interno que expõe `SkeletonBar`/`SkeletonFullPage`.

Catálogo completo e mapeamento de variants em [`docs/COMPONENT_GUIDELINES.md`](docs/COMPONENT_GUIDELINES.md). Catálogo visual em [`src/views/StyleGuide.tsx`](src/views/StyleGuide.tsx) e [`src/views/FormGuide.tsx`](src/views/FormGuide.tsx).

> **Alterou um componente catalogado (`src/components/*.tsx` raiz) ou um campo de formulário (`src/components/Form/Fields/*`)? É obrigatório atualizar a story do Storybook E o catálogo do MCP.** Toda prop nova ganha `argType` + uma story; depois rode `npm run ds:update` (regenera `mcp-server/data/components.json` + screenshots — use `ds:update:fast` para só os dados). `components.json`/PNGs são **gerados**, nunca editados à mão. `ui/*` continua somente leitura. Regra canônica completa no [AGENTS.md §1](AGENTS.md).

### Mapeamentos críticos `ui/* → catalogado`

| Caso | Use |
|---|---|
| Botões | `Button` (variant `primary` em vez de `default` do shadcn) |
| Confirmação simples | `Confirm` (de `Dialog`) |
| Confirmação destrutiva CRUD com "estou ciente..." | `ConfirmWithAwareness` (gerencia checkbox internamente) |
| Tabs (página de detalhe) | `Tabs variant="underline"` |
| Tabs (filtros) | `Tabs variant="pill"` |
| Menu de ações de linha em tabela | `RowActionsMenu` (`actions={[{icon, label, onClick, variant}]}`) — separador automático entre `default` e `danger` |
| Dropdown geral | `Dropdown` (API flexível com `items[]`: `item` / `separator` / `label` / `radio`) |
| Tabela | `DataTable.Root/Header/HeaderRow/HeaderCell/Body/Row/Cell` (+ `SkeletonRow`, `SelectAllHeaderCell`, `SelectCell`) |

### Form fields suportam modo standalone

Os campos de `@/components/Form` (`Input`, `Select`, `Checkbox`, `Switch`, etc.) **detectam automaticamente** quando estão fora de `<Form>` e aceitam `value` + `onChange`/`onValueChange`. **Use sempre essa rota** para filtros, drawers e dialogs — nunca importe `ui/input`/`ui/select`/`ui/checkbox` direto.

```tsx
// Standalone (fora de <Form>) — válido
<Select name="status" label="Status" value={v} onValueChange={setV} options={[...]} />
```

> **`required` dinâmico (campos condicionalmente obrigatórios) — fix de raiz (2026-06-15):** o hook compartilhado `src/components/Form/hooks/useFieldValidation.ts` **sempre** emite a chave `required` (`"Campo obrigatório"` quando true, `false` quando não). Antes só adicionava quando `true` — e como o RHF registra regras por `name` e faz **merge** em `control._fields[name]._f`, um campo que passava de obrigatório → opcional em runtime **mantinha a regra antiga e continuava bloqueando o submit**. Se você criar um form onde `required` muda em runtime (ex.: tabulação do discador que dispensa campos), isso já funciona; mudar a prop NÃO precisa de `clearErrors`/remount para o submit, mas use `clearErrors(nomes)` se quiser limpar o erro visual *stale* na hora da transição. Memória `project_dialer_tabulation_callback_required_skip_fix`.

### Empty / loading states

- **Nunca** escreva `<div>Nenhum X encontrado.</div>` ou `<div>Carregando...</div>` no JSX. Use `EmptyState` (com `icon` + `title` + `description`) e `Loading` / `SkeletonBar`.
- Para listagens em tabela, durante `isLoading` renderize 5 linhas de `<SkeletonBar>` em cada coluna.

### Componentes Radix em modais (Dialog + Popover)

Popovers do Radix (`MultiSelect`, `DatePicker`, `Combobox`, `AutoComplete`, `TimePicker`) e tooltips (`Tooltip`, `InfoHint`) renderizam em portal fora do `<Dialog>`. Há quatro cuidados quando esses popovers/tooltips aparecem **dentro de Dialog**:

1. **`MultiSelect` precisa `modal={false}`** — sem isso, o outside-click do popover é interceptado pelo Dialog (modal externo) e o popover não fecha. A prop existe e default é `true` para preservar comportamento atual.
2. **Z-index** — popovers, tooltips e **dropdowns/menus** (ex.: `RowActionsMenu` dentro de Dialog) são elevados a `z-70` (acima do Dialog `z-[60]`) via regra global em `globals.css`, que mira `[data-slot="popover-content"]`, `[data-slot="tooltip-content"]` **e `[data-radix-popper-content-wrapper]`** com **`z-index: 70 !important`**. O `!important` é **obrigatório**: o Radix põe `z-index: 50` **inline** no wrapper do popper (que é `position:fixed` → cria stacking context próprio; subir só o conteúdo interno não escapa), e estilo inline vence stylesheet sem `!important`. Se um novo portal Radix ficar atrás do Dialog, estender essa regra é o ponto canônico — homologue via `elementFromPoint` (o a11y snapshot lista o menu mesmo ocluído). Detalhe: [[reference-dropdown-zindex-radix-inline]] na memória.
3. **Outside-click no Dialog** — o backdrop do Dialog para `pointerdown` **só quando o alvo é o próprio backdrop** (`target === backdrop`). Isso preserva a defesa contra SlideOver/Sheet de baixo e ao mesmo tempo deixa popovers internos detectarem outside-click. Se mudar essa lógica, valide com MultiSelect dentro de Dialog.
4. **Fechar-no-backdrop exige que o gesto COMECE no backdrop** (fix 2026-06-12) — o `onClick` do backdrop só fecha quando `e.target === backdrop` **E** o `pointerdown` também foi no backdrop (`pointerDownTargetRef`, gravado no mesmo listener nativo `stop` do item 3). Motivo: um `click` é despachado no **ancestral comum** dos alvos de `mousedown` e `mouseup`; se o conteúdo se re-renderiza/re-centraliza entre os dois (ex.: trocar de pill de filtro numa lista curta que encolhe e re-centraliza o modal), o `mouseup` cai no backdrop e o `click` resolve no backdrop → fecharia por engano. De brinde, mata o clássico "seleciono texto dentro, solto fora → fecha". Mudança estritamente mais conservadora (fecha em menos casos). Detalhe: [[ezcall-dialog-popover-interaction]] §6.

```tsx
// ✅ Dentro de Dialog
<Dialog open={open} onOpenChange={setOpen} ...>
  <Form>
    <MultiSelect name="projects" options={...} modal={false} />
  </Form>
</Dialog>

// ✅ Fora de Dialog (ex.: filtros, drawer)
<MultiSelect name="projects" options={...} />  {/* default modal=true */}
```

---

## Backend ↔ Frontend (contratos)

Backend e frontend foram **alinhados em 2026-05-22** (Ondas 1 e 2 do `BACKEND_ALIGNMENT_TODO`). Hoje os shapes batem direto, sem adapter de runtime para a maioria dos endpoints. Lista completa do que migrou em [`docs/BACKEND_ALIGNMENT_TODO.md`](docs/BACKEND_ALIGNMENT_TODO.md).

Contratos canônicos hoje:

1. **Listagens paginadas** retornam `{ data: T[], pagination: { page, limit, total, totalPages, hasNext, hasPrev } }` (via helper `App\Util\Paginate::shape` no backend). `useGenericData` consome direto. Frontend manda `?limit=N&page=N` — backend aceita `limit` (preferência) ou `pagination` (legado) via `Controller::paginationParam`.
2. **Endpoints `/list/`** (combos) devolvem `Array<{ value: string, label: string }>` — `value` sempre string desde 2026-05-22. Cobre projects, pauses, agents, departments, extensions, queues, queue-members, roles, users, flows, integrations. Não precisa de `String(option.value)` no consumidor.
3. **`SystemUser.role_alias`** é o campo flat canônico (ex: `"ADMIN"`, `"MANAGER"`). Backend serializa via `$appends = ['role_alias']` no model. NUNCA confundir com `AdminUser.role` (do `/auth/check/`, outro tipo, ainda flat) — ver [PERMISSIONS.md](docs/PERMISSIONS.md).
4. **`/auth/check/` lê snapshot da sessão Redis** (não do banco) — espera só `{name, departments[], projects[], role, modules}`, sem `id`/`email`/`username`. Para esses, use `GET /auth/profile/`. Mutações via `PUT /auth/profile/` regravam o snapshot — já implementado.
5. **Dashboards 3-níveis** (`/dashboards/{pbx,callcenter,queue,record,home-*}/`) — backend devolve mapas aninhados `[id][ts][type]` (desde 2026-06-11 computados de `call_processed` direto; `ez-call-stats` abandonado, mas o **shape não mudou**); frontend tem adapter em `lib/api/*.ts` que aplaina via `flattenTimeseries`/`aggregateById`/`adaptModuleDashboard`. Refatorar só se backend rebuild — adapter funciona.
   - **Contagem de tipos — `src/lib/dashboard-shape.ts` (`sumCallTypeBucket`/`computeBreakdown`) é a fonte única:** `recebidas = INCOMING + INTERNALIN + ANSWEREDINQUEUE`, `originadas = OUTGOING + INTERNALOUT`. **`ANSWEREDINQUEUE` (atendida em fila) conta como recebida** do depto/projeto de quem atendeu (decisão de produto 2026-06-11) → PBX/CC ficam consistentes com o Home (que recebe a fila já dobrada em `INCOMING` pelos métodos de volume do backend, então a chave `ANSWEREDINQUEUE` lá é 0 — sem dupla contagem). `EXTENSIONQUEUE` = nome legado da mesma categoria, hoje não emitido.
   - **Registros (`record` → `CallRecords.tsx`/`lib/api/call-records.ts`):** funil consolidado (projetos+deptos+filas+URA). A fila é contada **1×** via `queues_volume` (os volumes dimensionais a excluem no backend, `$includeQueueAnswered=false`), então a chave `ANSWEREDINQUEUE` não aparece aqui. **URA (`ABANDONEDINIVR`)** entra via `ivr_volume` (re-aninhada sob `INCOMING`, `answered=0`) e **soma silenciosamente** em Recebidas/Não-atendidas — **sem card próprio** (removido 2026-06-11 por ser redundante). Memória `project-api-dashboards-from-call-processed`.
   - **Apresentação (2026-06-11) — memória `reference-dashboard-frontend-presentation`:** `TemporalCallChart` **agrupa por hora** (prop opt-in `groupByHour`) — agrega os baldes de 10min do backend em HORA e devolve série **contínua** da 1ª hora com dado até **agora** (zera buracos; evita ponto solto). **Filtro de período `[12h][24h][7d]` foi REMOVIDO** (props + tipo `TemporalChartPeriod` apagados). `groupByHour` é opt-in: SLA evolution / Resumo do operador / dialer-hourly **não** usam (trabalham por dia). `MetricCardWithSparkline` mostra **✓ atendidas / ✗ não-atendidas** na linha do total (ícones `Check`/`X`, `opacity-50`, lado a lado; dado via `RankedItem.answered/noAnswered`). **Variáveis em inglês** (`received`/`made`, convenção `feedback-english-variable-names`). Timestamps do gráfico = hora local real (sem quirk +3h na exibição).

**Adapters remanescentes (intencionais):**
- `adminAuthApi.check` / `agentAuthApi.check` — desembrulham envelope `{status, success, data}` específico das rotas `/auth/check/` e `/painel-agentes/check/`.

**Sempre** que descobrir novo mismatch, documente em `docs/BACKEND_ALIGNMENT_TODO.md` E **prefira** migrar o backend (não criar novo adapter). Não criar adapter sem antes alinhar contrato.

### ⚠️ Cache do nginx — fonte de bugs invisíveis

O nginx **não cacheia** `/ezcall/api/` (regra explícita `proxy_no_cache 1` em `ez-call-nginx/nginx.conf`). **Não reativar** sem implementar `proxy_cache_key` incluindo `$http_authorization` — caso contrário, respostas autenticadas vazam entre usuários e PUTs aparentam não persistir.

Quando aparecer "salvou mas não atualizou", a ordem de suspeitas é **nginx > sessão Redis > User:active > SWR**. Não comece pelo cliente. Diagnóstico: bater na API via curl/fetch direto e comparar com banco — se divergir, é cache de servidor.

### CRUD de membros de fila (2026-05-25)

A view [`/queues/filas`](src/app/(protected)/queues/filas/page.tsx) agora gerencia membros via UI completa em vez de só listar. Vale como referência para CRUD de coleções aninhadas dentro de Dialog:

**Endpoints consumidos** (ver `src/lib/api/queues.ts`):
- `PUT /queues/{ext}/members/` — bulk replace, atômico no backend. Preferido para adicionar N de uma vez (1 round-trip + 1 AMI QueueReload).
- `POST /queues/{ext}/members/` — adiciona 1 (idempotente; `already_member: true` se duplicado).
- `DELETE /queues/{ext}/members/{ext}` — remove 1.

**Padrões reutilizáveis aplicados aqui:**

1. **SWR mutate granular**: `useQueueMemberActions(queueExtension)` invalida só a chave `queues-members-${ext}` via `mutate()`. Não usa `invalidateAllForPrefix` porque a lista não é `useGenericData` (SWR direto, não paginado backend).

2. **Hook condicional por módulo de tenant**: `useEligibleQueueMembers(members, open, { callcenter, pbx })` só busca `/callcenter/agents/` se módulo `callcenter` habilitado; idem `/pbx/extensions/` para `pbx`. SWR key inclui as flags. Use `useAdminAuth().hasModule("callcenter" | "pbx")` para resolver — **nomes lowercase**, espelham `Setting::getModules()` no backend.

3. **Tabs condicionais**: `AddQueueMembersDialog` renderiza `Tabs` apenas se **ambos** módulos ativos; senão, mostra `MultiSelect` direto sem aba. Se nenhum ativo, mensagem informativa.

4. **MultiSelect dentro de Dialog**: sempre passar `modal={false}` no `MultiSelect` standalone para o popover detectar outside-click (vide regra geral em "Componentes Radix em modais").

5. **Search/sort/paginação client-side** para listas pequenas (≤ centenas): `useMemo` filtra+ordena, slice manual para paginar, `PaginationState` inline (não usar `usePagination` hook que assume API server). Aplicado em `QueueMembersDialog` (PAGE_SIZE=10). Header com `sortable/sortKey/currentSort/onSort` do `DataTable.HeaderCell`.

6. **InputSearch precisa de `onChange` E `onSearch`**: o botão "X" (limpar) só dispara `onSearch?.("")`, não `onChange`. Para filtros em tempo real, ouvir **os dois** callbacks com handler equivalente. Sem `onSearch`, o X parece quebrado.

7. **1 ação destrutiva única**: quando a linha tem só "Remover", trocar `RowActionsMenu` (ellipsis dropdown) por `Button` ghost + `Trash2` + `Tooltip`. Menos cliques, mesma camada de catálogo.

8. **`ConfirmWithAwareness` com message JSX**: aceita `ReactNode`, então `<>Remover <strong>{ext}</strong> ({name}) da fila <strong>{queue.descr}</strong>?</>` deixa o ramal/nome em bold sem invenção visual.

**Status derivado de membro AMI**: o payload de `QueueMember` traz `status` (device state), `incall`, `paused`, `pausedreason`. Sozinhos não bastam — combine via `deriveMemberStatus()` em `queue-members-dialog.tsx`. Regra do EzCall: **disponível ⇔ `!paused && !incall && status==1`**. `paused=1` com `pausedreason` começando com `LOGOUT` → "Deslogado"; outros reasons → "Pausado — {reason}". **Cuidado:** AMI devolve `incall`/`paused` ora como `"0"`/`"1"` string, ora number — sempre normalizar com `Number(x) === 1`, nunca `Boolean(x)`.

### Token JWT Bearer

- `setEzcallToken(token)` / `getEzcallToken()` / `clearEzcallToken()` em `src/lib/api/base.ts`
- `ApiService.request()` injeta `Authorization: Bearer ${token}` automaticamente
- `swrFetcher` também injeta (admin OR agent token)
- `credentials: "include"` é mantido para WebSocket continuar funcionando com cookie

### Proxy CORS via Next.js rewrites

Em dev, o backend não devolve `Access-Control-Allow-Origin` em GETs. **Solução**: `BASE_URL = "/ezcall/api"` (relativo) + rewrite em `next.config.mjs` que proxia server-side para `localhost:88`. Em prod, definir `NEXT_PUBLIC_BACKEND_URL` absoluto.

### Download de relatório (XLSX) — `window.open` + cookie

Os relatórios exportam XLSX batendo no **mesmo endpoint** da tabela com `?download=true` (não há rota dedicada — convenção do analítico/sintético e dos call-records). O backend detecta o param e streama a planilha.

Padrão (espelha `CallCenterRelatorioAnalitico`): um `handleDownload` monta `URLSearchParams` a partir dos mesmos `filters` da tela + `download=true` e chama **`window.open(url, "_blank")`**. Botão `<Button variant="outline">Baixar</Button>` no `ActionBar` (ordem canônica: DateRangePicker → Baixar → Filtros).

> ⚠️ **`window.open` NÃO envia o header `Authorization: Bearer`** (é navegação GET do browser, não `fetch`). O download autentica via **cookie `EZCALL`** (same-origin, enviado automático) — o mesmo motivo do `credentials: "include"`. Por isso funciona sem token explícito. Se algum dia o backend deixar de aceitar sessão por cookie nessas rotas, os downloads quebram silenciosamente.

Para os 3 relatórios de chamada (Recebidas/Realizadas/Internas) o helper `callRecordsDownloadUrl(variant, filters)` em [`src/lib/api/call-records.ts`](src/lib/api/call-records.ts) centraliza a montagem da URL (`?download=true`) — evita hardcode de path nas views.

---

## Rotas e prefixo da app (`basePath`)

**Todas as URLs de rota são em inglês** (padronizado 2026-06-03), espelhando o vocabulário do backend: `/pbx/{departments,extensions}`, `/pbx/reports/{analytic,synthetic}`, `/call-center/{agents,pauses,projects}`, `/call-center/agents/[id]/summary`, `/call-center/reports/{analytic,synthetic,operational,pauses,unlocks}`, `/dialer/campaigns`, `/monitoring/{agents,queues,extensions}`, `/queues/manage`, `/queues/sla/evolution`, `/operator/{login,dashboard}`. **Labels do sidebar continuam em PT** (são display, não URL — `nav.ts`). **Não reintroduzir segmento PT em rota nova.**

**Prefixo `/ezcall` por ambiente via `basePath`** (`next.config.mjs`):

- A app roda **na raiz em dev** (`localhost:88/...`) e **sob `/ezcall/` em prod** (não roda na raiz). Controlado por **`NEXT_PUBLIC_BASE_PATH`** (vazio em dev → `basePath:""`; `/ezcall` em prod). É **build-time** (assado no bundle do cliente) → dev e prod são builds com env diferente.
- **Escreva sempre paths root-relative** (`<Link href="/pbx/extensions">`, `router.push("/operator/login")`). O Next prepende o `basePath` automaticamente em `<Link>`, router, `redirect`, assets (`/_next`) e nos `source`/`destination` dos `redirects`. **Nunca** hardcode `/ezcall` em link de página.
- **API e WS NÃO dependem do `basePath`**: o prefixo `/ezcall/api` e `/ezcall/ws/*` vem dos próprios envs (`NEXT_PUBLIC_BACKEND_URL`, `NEXT_PUBLIC_*_WS_URL`). Por isso o rewrite da API tem **`basePath: false`** (senão em prod viraria `/ezcall/ezcall/api`).
- **`redirects()`** só guarda o painel do operador (`/operador*`→`/operator*`) — único link distribuído direto a humanos. Rotas admin são navegadas pelo sidebar; sem prod, não há URL antiga "no mundo" a preservar.
- **Ativar prod:** build com `NEXT_PUBLIC_BASE_PATH=/ezcall`; nginx serve o front sob `/ezcall/` **sem stripar** o prefixo; `ez-call-agent-ws` recebe `FRONTEND_BASE_PATH=/ezcall` (monta o redirect do operador). Detalhe inline no `next.config.mjs`.
- ⚠️ **Renomear rota pública varre a regex `isPublicRoute`** (handlers de 401 em [`src/lib/api/base.ts`](src/lib/api/base.ts) `request()`+`uploadFormData()` e [`src/lib/swr.ts`](src/lib/swr.ts)). Ela autoriza o redirect-em-401 só fora de páginas públicas; se ficar stale, a tela de login entra em **reload-loop** (401 do check → `window.location.href` pra própria página → re-check). Foi o que aconteceu quando `/operador/login`→`/operator/login` (2026-06-03) e a regex ficou em PT — só o **operador** travou (admin `/login` ainda casava). Regex atual cobre EN+legado+basePath: `/(?:^|\/)(login|setup|operator\/login|operador\/login)\/?$/`. Complemento: os 2 auth contexts (`agent`/`admin`) apagam o token **só em `status===401`** (rede/500 preservam). Memória `feedback-redirect-only-internal`.

---

## Layout shell em views protected

Toda view dentro de `(protected)` precisa envolver o conteúdo com `<Layout title="..." actions={...}>`:

```tsx
import { Layout } from "@/components";

export default function MyView() {
  return (
    <Layout
      title="PABX"
      actions={<Button variant="primary" size="md">Novo</Button>}
    >
      <PbxSubNav />
      {/* conteúdo */}
    </Layout>
  );
}
```

Views de **autenticação** (`Login`, `AgentLogin`, `Setup`) NÃO usam `Layout` — são full-screen com split visual próprio.

`SubNav` quando existir vai dentro de `<Layout>` (como primeiro filho), não em `actions`.

---

## Documentação obrigatória em arquivos

Toda view e todo módulo de feature começa com JSDoc:

```tsx
/**
 * <Nome> Page
 *
 * <descrição em 1-3 linhas, em PT-BR>
 *
 * Funcionalidades:
 * - <feature 1>
 * - <feature 2>
 *
 * @module views/<Nome>
 */
```

Para sub-módulos (`src/modules/<feature>/<arquivo>.tsx`):

```tsx
/**
 * <Nome do componente>
 *
 * <descrição 1-2 linhas em PT-BR>
 *
 * @module modules/<feature>/<arquivo>
 */
```

Para hooks (`src/hooks/use-*.ts`) e API services (`src/lib/api/*.ts`): mesmo padrão, `@module hooks/use-X` ou `@module lib/api/X`.

---

## Hooks genéricos

- `useGenericData<T>({ fetcher, cacheKeyPrefix, defaultSortBy, ... })` — listagens paginadas com SWR + URL sync + cache invalidation. Já lida com Laravel pagination e envelope.
- `useUrlFilters` — sincroniza filtros/sort/page com query params.
- `useGenericCache` — utilitários `invalidateAllForPrefix`, `invalidateItemForPrefix`, `updateItemForPrefix`, `refetchKey`.

Padrão para tabelas: cada feature exporta um hook `useX()` que combina `useXList()` (via `useGenericData`) com `useXActions()` (create/update/delete que chamam `invalidateAllForPrefix`).

---

## Auth contexts

**Dois auth providers independentes**, cada um com seu `localStorage`:

- `AdminAuthProvider` (`src/contexts/admin-auth-context.tsx`) — token `ezcall_token`, hook `useAdminAuth()`. Wrappa rotas `(protected)/*` via `<AdminRequireAuth>`.
- `AgentAuthProvider` (`src/contexts/agent-auth-context.tsx`) — token `ezcall_agent_token`, hook `useAgentAuth()`. Wrappa rotas `(agent)/*` via `<AgentRequireAuth>`.

Ambos usam o **pattern single-check on mount** (sem polling), com flag `isHydrated` para evitar redirect prematuro durante SSR→client.

⚠️ O root layout (`app/layout.tsx`) ainda envolve com `AuthProvider` (base CRM, lê `app_token`) por compatibilidade com componentes do base que chamam `useAuth()`. **Não confunda:**
- `useAuth()` (base CRM) ← compat, raramente usar em código novo
- `useAdminAuth()` ← EzCall admin (use este em features admin/PBX/CC/etc.)
- `useAgentAuth()` ← EzCall agent (use este no painel do operador)

### Telas de login admin vs operador

Mesma estrutura visual (split-screen com hero à esquerda + form à direita), diferenciadas por linguagem visual:

| Aspecto | Admin (`/login`) | Operador (`/operador/login`) |
|---|---|---|
| Hero gradient | `from-indigo-900 via-indigo-800 to-indigo-900` | `from-slate-900 via-slate-800 to-slate-900` |
| Headline | "Plataforma de atendimento inteligente." | "Atenda com mais foco e controle." |
| Bullets | Monitoramento, Call Center, Gestão | Atendimento na fila, Pausas, Status, Supervisão |
| Badge no form | — | "PAINEL DO OPERADOR" (slate-100/slate-700) |
| Botão Entrar | `variant=primary` (roxo) | `!bg-slate-800` (escuro, sem competir com primary) |
| Logo | `<EzCallLogo>` mesmo da área autenticada | Idem |

`/operador` (sem sufixo) faz redirect server-side para `/operador/login` (vide `src/app/operador/page.tsx`).

### Acesso em dev — porta 88, não 3000

O painel do agente faz handshake WS com cookie `EZCALL`. Cookie tem `SameSite=Lax`, que **bloqueia** cross-port no Chrome (Firefox é permissivo). Logo:

- **Em dev: acesse SEMPRE via `http://localhost:88`** (nginx faz proxy para o Next dev rodando no host via `host.docker.internal:3000`).
- **NÃO use `localhost:3000` direto** — o WS do agente entra em loop de reconnect no Chrome.
- O WS de monitoring (admin, `/monitoring/*`) também depende disso, mas o impacto é menor porque o handshake autentica DEPOIS do upgrade (rejeita via mensagem, não 401).

Vide [v2/CLAUDE.md](../CLAUDE.md) e [docker-compose-dev.yaml](../docker-compose-dev.yaml).

---

## Padrão de execução para refatorações grandes

Quando o trabalho for amplo (>10 arquivos) e mecânico, use **Subagent-Driven Development** com agentes em paralelo (cada um em diretórios não-sobrepostos). Cada agente recebe:

1. **Reading list** — quais arquivos `docs/*.md` e referências do base ler antes
2. **Lista exata de arquivos** + ação por arquivo (com decisões já tomadas — ícone, título, etc.)
3. **Regras** explícitas (preserve business logic, etc.)
4. **Verificação obrigatória** — `npx tsc --noEmit` deve sair sem erro

Para decisões arquiteturais novas (criar componente, renomear API, mudar shape), **alinhe primeiro** com o user antes de codar.

---

## Diretrizes de comunicação com o user

- Antes de execução em massa, **proponha o plano** (não execute decisões grandes sem confirmação).
- Em refatorações, mostre o **inventário antes/depois** (números concretos).
- Use Playwright para validação visual em cada milestone importante.
- TypeScript limpo é gate **obrigatório** após qualquer mudança.

---

## Docs vivos

- [`docs/COMPONENT_GUIDELINES.md`](docs/COMPONENT_GUIDELINES.md) — catálogo de componentes + regra de ouro do barrel
- **Central de Ajuda Contextual (`src/help/`, 2026-06-18, IMPLEMENTADA não-commitada):** o botão `?` do header abre um SlideOver com a ajuda da TELA/MODAL atual, a partir de um **registro tipado central** (`src/help/content/*.ts` 1-por-módulo → `index.ts`). Chaveamento por rota em `resolve.ts` (PURO; normaliza `[id]`/`[extension]` + aba `?tab=`); `HelpProvider` (montado no root `app/layout.tsx`, cobre admin+operador): `activeKey = overrideKey ?? routeKey`. **Modelo de modal:** NÃO há `?` dentro de modais — `Dialog`/`SlideOver` estão no estado original. A ajuda de modal é acessada pela ajuda da PÁGINA, na seção "Formulários e modais desta tela" (`relatedModals`); clicar navega (override) e o `HelpSlideOver` mostra **"← Voltar para {página}"**. (Houve uma tentativa de `?` automático em Dialog/SlideOver — revertida a pedido.) Conteúdo = texto plano PT-BR tipado (`HelpEntry`, só `overview` obrigatório). Verificação sem test runner: `npx tsx src/help/{resolve,registry}.check.ts`. **Conteúdo completo: 47 entradas** (todas as telas admin + operador + 8 modais; `relatedModals` religados nas páginas e os 7 forms CRUD instrumentados com `useHelpContext`). O renderer agrupa cada seção num card com ícone (visual centralizado — autores só editam dados tipados). Spec/plano em `docs/superpowers/{specs,plans}/2026-06-18-help-center*`.
- **Relatórios (analítico/sintético) — UI compartilhada (2026-06-10):** badges de status/tipo em [`src/modules/common/status-badge.tsx`](src/modules/common/status-badge.tsx) (`StatusBadge`=disposition, `CallTypeBadge`=tipo) com a **cor centralizada** em [`src/lib/call-labels.ts`](src/lib/call-labels.ts) (`dispositionTone`/`callTypeTone` → `BadgeTone`). Player/download de gravação (`AudioPlayer`/`AudioPlayButton`/`AudioDownloadButton`) foram movidos p/ **`@/modules/common`** (reusáveis — Registros + analíticos; `AudioPlayButton`/`AudioDownloadButton` têm prop `disabled` p/ chamadas sem gravação). Os 4 relatórios usam **super-header de 2 faixas** (faixa-grupo com `colSpan` + `DataTable.HeaderCell aria-hidden` vazia sobre colunas avulsas; faixa de baixo = todas as colunas, alinhadas — NÃO usa rowSpan). Analíticos (CC+PBX) têm coluna **Áudio** (`fileId=uniqueid|linkedid`). Detalhes na memória `reference-report-tables-ui`.
  - **Filtro de tipo + modo do sintético (2026-06-10, homologado):** as opções de tipo (analítico + sintético, CC+PBX) são geradas por **`callTypeLabel()`** (fonte única — MESMA label da coluna Tipo; ex.: `ANSWEREDINQUEUE`="Entrada (Fila)"). Removido o fantasma **"Abandonada em fila"** (abandono não tem agente/ramal → nunca entra; relatório é sempre por agente/ramal, tipo=ORIGEM). **INCOMING** fica nos filtros (entra quando há DID direto → ramal receptor). O **sintético** trocou o switch "apenas total" por um **Select "Modo de exibição"**: `total` (só TOTAL) · `full` (todos os tipos + TOTAL, reconcilia) · `type` (MultiSelect de tipos, **sem** TOTAL) → param **`mode`** (backend com fallback `only_total`). E o backend do sintético CC passou a mandar `type` **cru** (front colore via `CallTypeBadge`); a tradução `CASE` ficou só no `?download`. Memórias: `reference-report-type-semantics-filters`, `reference-tick-synthetic-tx-visibility`.
  - **Relatório Operacional do CC (2026-06-10):** `/call-center/reports/operational` — centrado em **jornada** (Logado/Livre/Pausas/Ocupação/TMA/TMO), espelho invertido do Sintético; **inclui o agente logado-ocioso** (que o Sintético omite). View `views/CallCenterRelatorioOperacional` + `modules/call-center/reports/cc-operational-table` + hook `useCcOperationalReport` + `getOperationalReport` + tipo `CcOperationalRow`. **Seletor de modo** (pill `Tabs variant="pill"` no ActionBar): **Consolidado** (1 linha/agente) | **Por período** (linha/agente/dia + subtotal por agente, coluna Data) → param `grain` (persistido via `usePreference`, em `preservedOnClearKeys`). Backend `ReportOperationalController` lê `report_agent_journey`; índices (% Produtivo/TMO/TMA/Tempo Livre/% Logado) podem vir NULL em dia login-only → tabela renderiza **"—"** (`pct`/`dash`; tipo tem `number|null`). Specs: `docs/superpowers/specs/2026-06-10-operational-report-design.md`. Memória `project-agent-journey-report-table`.
- **Relatório de Desbloqueios — métricas de tempo de bloqueio + filtro LOGIN (2026-06-11, NÃO commitado):** `/call-center/reports/unlocks` agora mostra **Tempo total** e **Tempo excedido** (colunas) + modal **"Detalhes do desbloqueio"** (`cc-unlocks-table.tsx`) com Limite/Tolerância/Tempo permitido/**Momento do bloqueio**/Desbloqueado em + Motivo. As métricas são computadas no **backend** (`ReportUnlockController::computeUnlockMetrics`, reusado por JSON+XLSX — corrige bug de unidade ×60 do download). Fórmula por tipo: **pausa improdutiva** = `events.duration` (via `unlocks.event_id`); **login** = atraso na entrada (`pause_start − agents.entry_time`, rótulo "Atraso no login"). Front reusa `sec2time` + **`formatDateTimeOnlyPtBR`** (datetimes vêm local `Y-m-d H:i:s`). **Filtro:** opção LOGIN no dropdown "Pausa" via `usePauseOptions(true)` → `/callcenter/pauses/list?blockable=1` (só pausas bloqueáveis = IMPRODUTIVO + LOGIN; produtiva nunca bloqueia, exceto login). Modo apresentação (`factories/reports.ts`) gera linhas de login. **Gotcha:** login-block NÃO está ligado em prod (`AgentPanelController` força `validated=true //TODO`) → 0 desbloqueios de login reais; há fixture dev p/ validar. Memória `project-unlock-report-block-metrics`; specs `../docs/superpowers/{specs,plans}/2026-06-11-unlock-report-time-metrics*`.
- [`docs/MONITORING_RULES.md`](docs/MONITORING_RULES.md) — regras canônicas do módulo de monitoramento (Dashboard, Agentes, Filas, Ramais). Inclui a seção **"Motivos de DND"** (catálogo `BASE-QUALIFICADOR`) e **"Pausa ⟹ DND"** (DND efetivo derivado).
- [`docs/OPTIMISTIC_EVENTS.md`](docs/OPTIMISTIC_EVENTS.md) — padrão de **eventos otimistas** do monitoramento: ação do `AgentProfileSheet` (DND/unpause/logout/hangup/unlock) aplica o 200 no estado do hook na hora (canal `onActionApplied`/`applyActionPatch`), WS reconcilia. Inclui catálogo de patches por ação, gotchas (tipo puro, nomes painel×filas) e como adicionar ação nova. **Leia antes de mexer em ações do sheet ou no estado dos painéis.**
- [`docs/AGENT_PANEL_EVENTS.md`](docs/AGENT_PANEL_EVENTS.md) — **catálogo dos eventos WebSocket do painel do operador** (`/operator/dashboard`): os ~16 subjects que o `use-agent-socket.ts` consome, mapeados publicador (serviço → canal Redis) → relay `ez-call-agent-ws` → reação no painel. Cobre conexão/auth (cookie EZCALL, PING 15s + `disableStaleTimer`), `AgentEventStatus` (mapeamento `eventLate→pauseLimit`/`eventLimit→totalLimit` + flags derivadas `pageLocked`/`eventLocked`/`eventLate`), a máquina de 3 fases do `dialer-call` e a supressão do `notification-call`. **Leia antes de adicionar/alterar qualquer mensagem ao painel do agente.**
- **"Resumo do dia" do operador — gráfico unificado (2026-06-13, NÃO commitado):** `src/modules/operator/daily-summary.tsx` trocou as 2 abas mutuamente exclusivas (Recebidas/Originadas, abria sempre em Recebidas → agente de origem via aba vazia) por um **seletor de 3 vias `Tudo · Recebidas · Originadas`** (`role="radiogroup"`, contagem inline em cada botão), **default "Tudo"**. `AreaChart` → **`BarChart` empilhado** (`<Bar stackId="calls">` answered base + abandoned topo, `radius` só no topo, `<Legend align="center">`). **Cor codifica DESFECHO, não direção** (pois "Tudo" soma): Atendidas = `CHART_COLORS.answered_strong`, Não atendidas = `CHART_COLORS.attention` (token canônico do [`docs/CHART_COLORS.md`](docs/CHART_COLORS.md) p/ barras "atendeu × abandonou"). KPI "Abandonadas" → **"Não atendidas"**. Dado: `useLastCalls`/`OperatorCallSummary` ganharam `combinedSeries` (soma das séries inbound+outbound via `sumSeries`); **GOTCHA: o TMA do "Tudo" vem do `stats` agregado, NÃO da série**. Frontend-only. Spec/plano em `docs/superpowers/{specs,plans}/2026-06-13-daily-summary-unified-chart*`. Memória `project_operator_daily_summary_unified_chart`.
- [`src/lib/monitoring/dnd-reasons.ts`](src/lib/monitoring/dnd-reasons.ts) — espelho TS do catálogo de motivos de DND (`normalizeDndReason`, `dndReasonLabel`, `dndReasonQualifier`). Canônico em [`../ez-call-api/docs/DND_REASONS.md`](../ez-call-api/docs/DND_REASONS.md). Usado nas 4 superfícies de monitoramento (tooltip/label do DND).
- [`docs/AGENT_SUMMARY.md`](docs/AGENT_SUMMARY.md) — spec do painel `/call-center/operadores/{id}/resumo`: 16 KPIs em 4 seções (Chamadas/Tempos/Jornada/Índices), histórico 7d/30d/60d/90d com 3 painéis (Volume/Jornada/Produtividade) + bloqueios. Leia antes de tocar em `AgentSummaryController.php` ou `views/CallCenterOperadoresResumo.tsx`.
- [`docs/EXTENSION_SUMMARY.md`](docs/EXTENSION_SUMMARY.md) — **Resumo do Ramal (PBX)** `/pbx/extensions/{extension}/summary`: espelho enxuto do resumo do operador (depto + device state, sem jornada/bloqueios). **Desde F6/2026-06-12 o "hoje" sai de `call_processed` via `EntitySummaryService`** (era `cdr_recents`/`CallSummaryQuery`) → fonte ÚNICA com resumos agregados + dashboards; trade-off: "hoje" com lag ~10 min do tick (tempo-real fica no Monitoramento). Leia antes de tocar em `ExtensionSummaryController.php` ou `views/PbxRamaisResumo.tsx`.
- **Notificação de chamada do discador no painel do operador (2026-06-12, NÃO commitado):** quando o discador toca o ramal do agente, abre um **card de chamada entrante** (`src/modules/operator/dialer-incoming-card.tsx`, canto **superior** direito, `fixed top-20 right-4`) com os dados do lead; ao **atender**, abre a `TabulationModal` automaticamente. Tudo via canal Redis **`dialer-call`** (3 fases `ringing`/`answered`/`cancelled`) consumido no `use-agent-socket.ts` (case `dialer-call` → retornos `dialerRingingCall`/`dialerAnsweredCall`/`clearDialerAnsweredCall`; dashboard usa `call={tabulating ?? socket.dialerAnsweredCall}`). Card é **FIXO** até atender/encerrar; o toast genérico homologado `notification-call` (marcador `DISC_`) é **suprimido** enquanto há toque do discador ativo (`dialerRingActiveRef`) — sem afetar chamadas inbound reais. Spec/plano em `ez-call-dialer/docs/superpowers/`. Memória `project_dialer_incoming_call_notification`.
- **Painel do operador — layout 2 colunas + rail + lista unificada (2026-06-15, NÃO commitado):** o corpo do `/operator/dashboard` virou grid `xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]` (`max-w-[1600px]`): esquerda = dashboard atual intacto (jornada/KPIs/resumo/eventos), **rail sticky** (`operator-calls-rail.tsx`) = **Agendadas** (badge vermelho de atrasadas) + **Chamadas de hoje** (card estilo call-log: `hora · ↘/↗ direção colorida · nome · desfecho ✓atendida/✕perdida` via `disposition`; pendente do discador = âmbar "Tabular" clicável) + "Ver todas" (`operator-calls-dialog.tsx`, filtro pill `Todas·Discador·Manuais`). Botão "Minhas chamadas" + `OperatorCallsSlideOver` **APOSENTADOS** (slideover deletado); rows em `operator-call-rows.tsx`. Fonte = `GET /painel-agentes/calls/today` (`useMyCallsToday`, tipo `OperatorTodayCall` com `id`=uniqueid **string**). Specs/planos `docs/superpowers/{specs,plans}/2026-06-15-operator-dashboard-two-column-calls-rail*`. Memória `project_operator_two_column_calls_rail`.
- **Painel do operador FRESCO via cdr_recents (2026-06-15, NÃO commitado):** `useLastCalls` (resumo/KPIs/Jornada via `getLastCalls`) + a lista de hoje passaram a sair de **`cdr_recents`** (sem o lag ~10 min do `call_processed`) — mudança no backend `ez-call-api` (`CallSummaryQuery`); **o shape `[ts][type]` do `last-calls` foi PRESERVADO → frontend NÃO mudou** (única mudança FE = `OperatorTodayCall.id` number→string). Admin segue `call_processed` (consolidado). Memória `project_operator_panel_fresh_cdr_recents`.
- **Tabulação pendente do discador bloqueia despausar/remover-DND (2026-06-15, NÃO commitado):** o conserto é backend (chokepoint `agentCallAvailable` no `ez-call-api`); no FE, `pause-selector.tsx` `handleStopPause` lê `held_for_tabulation` da resposta do `stopPause` → **toast** "tabule em Chamadas de hoje para voltar a receber"; `operator-dashboard.tsx` `handleDisableDnd` exibe a mensagem do **422** do `removeDND`. **GOTCHA: `ApiService.post` devolve `{data?,error?,message?,status?}` e `error` é STRING plana** (não objeto `.message`). A pendência fica visível/clicável na rail. Memória `project_pending_tabulation_blocks_release`.
- [`docs/AGGREGATE_SUMMARIES.md`](docs/AGGREGATE_SUMMARIES.md) — **Resumos AGREGADOS Departamento/Projeto/Fila (2026-06-12, NÃO commitado)**: espelham o resumo de operador/ramal para entidades. Rotas `/pbx/departments/{id}/summary` · `/call-center/projects/{id}/summary` · `/queues/{extension}/summary`. **Backend:** `EntitySummaryService` (motor único, `call_processed`) + 3 controllers (SLA da fila reusa `report_sla`+`ReportQueueController::sla`; ao vivo via AMI no depto/fila e via `ezcall.events` no projeto). **Frontend:** 3 views + compartilhados em `src/modules/common/` (`MembersRankingTable` ranking clicável key=`id ?? extension`, `LiveStatusBadge` via `TonePill`, `StatCard` bullet inline + contagem alinhada ao LABEL via `pl-4`) + ação "Resumo" (`BarChart3`) nas 3 listagens. **Títulos dos cards de dashboard viraram links** (`MetricCardWithSparkline.titleHref` + `TopNGrid`/`AllItemsDialog.linkFor`). **Modo apresentação:** factories+handlers dedicados (registrados antes de `queue-members`). Leia antes de tocar nas views/controllers de resumo agregado. Memória `project-aggregate-summaries-dept-project-queue`.
- [`docs/PREFERENCES.md`](docs/PREFERENCES.md) — sistema de preferências de UI por usuário (`usePreference`, namespace por `uid` do JWT, padrão filters/pending)
- [`docs/BACKEND_ALIGNMENT_TODO.md`](docs/BACKEND_ALIGNMENT_TODO.md) — débito técnico backend↔frontend, plano de migração para Opção B futura
- [`docs/UI_CONSISTENCY_BRIEF.md`](docs/UI_CONSISTENCY_BRIEF.md) — brief original de UI consistency (histórico — premissas migradas para este CLAUDE.md)
- [`src/views/StyleGuide.tsx`](src/views/StyleGuide.tsx) — catálogo visual interativo de todos os componentes
- [`src/views/FormGuide.tsx`](src/views/FormGuide.tsx) — catálogo visual de campos de formulário
- [`../docs/superpowers/specs/2026-05-25-queue-members-crud-design.md`](../docs/superpowers/specs/2026-05-25-queue-members-crud-design.md) — spec do CRUD de membros de fila (backend + frontend); referência para CRUD de coleções aninhadas em Dialog
- [`docs/superpowers/specs/2026-06-08-lead-detail-sheet-design.md`](docs/superpowers/specs/2026-06-08-lead-detail-sheet-design.md) — **Lead 360**: clicar no lead (aba Leads do detalhe da campanha) abre SlideOver com abas **Dados** (identificação + campos da campanha com origem importado×agente + última tabulação) e **Histórico** (timeline de tentativas, newest-first). Componentes em `src/modules/dialer/campaign-detail/{lead-detail-sheet,lead-data-tab,lead-history-tab}.tsx`.
- [`docs/superpowers/specs/2026-06-08-lead-audit-timeline-design.md`](docs/superpowers/specs/2026-06-08-lead-audit-timeline-design.md) — spec original da timeline de auditoria do lead (virou a aba Histórico do Lead 360).
- [`../docs/superpowers/specs/2026-06-09-processing-health-dashboard-design.md`](../docs/superpowers/specs/2026-06-09-processing-health-dashboard-design.md) — **Saúde do Processamento** (dashboard admin, Fase 2 da observabilidade): seção em `views/Settings.tsx` (abaixo de Pausas, `<Can perm="admin">`) + `ProcessingLogsModal` (`Dialog 5xl`: gráfico 30d stacked + tabela `call_processed_log` + Reprocessar). Backend `/system/processing/*` no api. Módulos em `src/modules/settings/processing-*`. **Estado final (2026-06-10):** gráfico tem série **URA** (6 séries stacked) + **highlight ao clicar na linha** (`<Cell>` por dia com `fillOpacity`, casa por `rawDate`); tabela = **Chamadas** (total dos 7 tipos) + **toggle pill PBX|Call Center no header** (2 `HeaderRow` rowSpan/colSpan; `source` default `pbx`) sobre Analítico/Sintético + SLA; reprocessar usa data pt-BR. **Gotcha z-index** (dropdown em Dialog) em "Componentes Radix em modais"; **data-only TZ-safe** via `formatDateOnlyPtBR` (`formatters.ts`, split de string — `new Date("YYYY-MM-DD")` é UTC). **Mini-cards (2026-06-11):** card Noturno mostra a data em `dd/mm/yyyy` (`formatDateOnlyPtBR(last_success_at.slice(0,10))`); card Tick ganhou linha "última execução" = `formatDateTimeShortPtBR(tick.last_run_at)` — **novo formatter TZ-aware** (instante UTC com `Z` → relógio local; ≠ `formatDateTimeOnlyPtBR` que é split sem fuso, mostraria UTC). **Erros resolvidos (2026-06-11):** card "Erros 24h" → **"Erros ativos"** (conta só `recentErrors` com `!resolved`) + linha esmaecida "N resolvidos" (rastro); `ProcessingLogsModal` ganhou seção **"Erros recentes"** (reusa `useProcessingStatus`, `recentErrors[]` com badge **Ativo/Resolvido**, linhas resolvidas `opacity-50`). `resolved` é derivado no backend (`/status`), ver memória `project-pipeline-observability-phase1`. Memória: `project-processing-health-dashboard` (+ 2026-06-10/11).
- **Aba Leads — features sem spec dedicada (2026-06-08):** filtro **"Reciclagem"** (dropdown no FilterDrawer + deep-link clicável da tabela de Reciclagens → `?tab=leads&recycle_id=N`) e botão **"Exportar"** (XLSX via `window.open(dialerLeadsDownloadUrl(...))`, streaming cursor no backend; colunas base + ramal atendido + campos dinâmicos + 1 coluna por telefone). + switch **"Ocultar mailings arquivados"** (`hide_archived`, off por default; view-toggle, hidden de chip/contador).
- **Detalhe da campanha — outras features (2026-06-08, sem spec dedicada; detalhe nas memórias):**
  - **Aba Visão geral — 2 gráficos** sob header "Desempenho da campanha" (acumulado, ≠ "Em tempo real"): **Volume por horário** (reusa `DialerHourlyChart`, dialed×answered por hora-do-dia) + **Resultado por desfecho** (`dialer-disposition-chart.tsx`→`dialer-outcome-chart.tsx`: 6 DESFECHOS FIXOS, não labels; cor por flag; precedência do TabulationService). Backend = `overview` += `hourly[]`/`outcomes[]`. Ver [[reference-chart-styles-canonical]] + memória `project-operator-dialer-calls-panel`.
  - **Aba Agentes — métricas por ramal:** colunas Atendidas/TMA/Conversão (mescladas no roster via 2º SWR em `/calls/agent-stats`) + clique → modal **`AgentCallsModal`** (registros de chamadas atendidas, paginado). Dado de chamada vem de controller PRÓPRIO (`DialerCampaignCallController`), não do de vínculo.
  - **Aba Mailing — métricas por lista:** colunas ordenáveis (Contatos/Discados/Contato/Concl./Esgot./TMA) no `mailing-table` (client-side sort).
  - **`dialer_type` semântico** (Preditivo/Automático/URA via `Record<DialerType,string>`) + botão **Restaurar** (status ARCHIVED) no padrão pill, em `DiscadorCampanhaDetalhe`.
  - **Pacing read-only (tab-overview):** tudo em PT; removidas 3 settings mortas ([[reference-dialer-dead-settings]]) + a linha `is_enabled` (removido de vez — [[reference-dialer-status-single-gate]]).
- **Modo apresentação do dialer (2026-06-08):** handler dedicado `src/lib/presentation/handlers/dialer.ts` (seed coerente de 4 campanhas) cobre TODOS os GETs de navegação do dialer com dados fake quando o toggle está ligado. Ver [[reference-dialer-presentation-mode]].
- **Modo apresentação do PAINEL DO OPERADOR (2026-06-16, NÃO commitado):** o modo demo agora cobre `/operator/dashboard`, não só o admin. **Estático** (sem simular WebSocket — `use-agent-socket.ts` faz early-return com estado sintético fixo e NÃO conecta). **Login mock**: `/operator/login` aceita qualquer credencial → operador demo (Ana Silva/1001) via `agent-auth.ts` envolto em `withPresentation`. Dados via novo `handlers/operator.ts` (todos os GETs `/painel-agentes/*` + login POST) alimentado por `factories/operator.ts` (`demoAttempts()` memoizado = fonte única → `calls/today`/`my-calls`/`pending-tabulations`/tabulação coerentes; reusa `_canonical.ts` + as 4 campanhas do dialer). **Mutações bloqueadas** por `blockMutationInDemo` (promovido de `monitoring.ts` p/ `src/lib/presentation/mutations.ts`) em `operator.ts` (7 métodos) + `tabulation-modal.tsx`. **GOTCHA datas:** componentes split-based (`tabulation-history`/`last-events`) querem `YYYY-MM-DD HH:mm:ss` LOCAL (sem `new Date`) → factory usa helper `localDateTime` nesses campos, `.toISOString()` só nos fuso-aware (rail). É a "Fase 2" do spec `docs/superpowers/specs/2026-06-12-presentation-mode-standalone-container-design.md` no Cenário 1 (toggle); container/`isDemoBuild()` (Fase 1) e WS vivo (Fase 3) ficam fora. Spec/plano `docs/superpowers/{specs,plans}/2026-06-15-operator-presentation-mode*`. Memória `project_operator_presentation_mode`.
- **Dialer — `trunk_prefix`/`did` viraram config GLOBAL + URA `max_parallel_calls` obrigatório (2026-06-12, NÃO commitado):** os 2 campos técnicos "Prefixo do tronco"/"DID de saída" SAÍRAM do modal da campanha (`campaign-form.tsx` aba URA + `uraSettings.type_config` no `campaign-validation.ts`) e viraram uma config única do sistema, editável em **Configurações → seção "Discador"** (prefixo `dialer` em `src/modules/settings/prefix-metadata.ts` `PREFIX_METADATA`+`PREFIX_ORDER`; render genérico via `SettingsSectionCard`, sem componente novo). O backend (`ez-call-api`) lê o setting global na ativação da URA (422 se vazio); o discador (`ez-call-dialer`) lê via `SettingsRepository` 1×/tick. **Hardening junto:** `max_parallel_calls` (pacing da URA) agora é **obrigatório** — Zod required + `required` no NumberInput + default 1 pré-preenchido (`handleTypeChange` ao trocar p/ URA **e** `mergedDefaults` ao editar campanha antiga com null) + **guard no `handleSubmit` do `campaign-dialog.tsx`** (o `<Form>` compartilhado não roda zodResolver no submit → reforço manual; toast + abort se URA sem pacing). Motivo: sem ele a URA ficava ACTIVE mas `toDial=0` e não discava silenciosamente. Memória `project-dialer-trunk-did-global-setting`; spec/plano `../docs/superpowers/{specs,plans}/2026-06-12-dialer-trunk-did-global-setting*`.

- **Cadastro de usuário — select de Grupo em 2 linhas + política de senha (2026-06-16, NÃO commitado):** o select **Grupo** ([`src/modules/users/user-form.tsx`](src/modules/users/user-form.tsx)) passou a mostrar uma **descrição na 2ª linha** por grupo (Administrador/Gerente/Coordenador), reaproveitando o `description` do `Select` (sem componente novo — ver `DescriptionItem` em `Form/Fields/Select.tsx`); copy + tabela em [`docs/PERMISSIONS.md`](docs/PERMISSIONS.md) §"Descrições dos grupos na UI" (validado Playwright que o gating respeita a descrição). **Senha:** mínimo subiu **5 → 6** caracteres (sem composição), centralizado: frontend em [`src/lib/password-policy.ts`](src/lib/password-policy.ts) (`PASSWORD_MIN_LENGTH`/`PASSWORD_MIN_MESSAGE`/`PASSWORD_HINT`), consumido por `user-validation.ts` + `profile-validation.ts` + `helpTip` nos campos de senha (user-form + profile-dialog); backend em `App\Util\Password::MIN_LENGTH`/`tooShort()` (UserController create/update + AuthController::profile — fechou o furo do `/auth/profile` que gravava sem validar). Agente/operador fora de escopo. Memória `project_user_form_group_select_password_policy`.

Quando uma premissa nova for descoberta, atualize **este arquivo** primeiro.
