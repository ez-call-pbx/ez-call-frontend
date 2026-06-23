# Modo Apresentação EzCall — Design

> Status: **aprovado para implementação** (a partir de 2026-05-15)
> Autor: Carlos + Claude (brainstorming colaborativo)
> Próximo passo: gerar plano de implementação via writing-plans

---

## 1. Resumo executivo

Adicionar um **modo apresentação** ativável pelo admin via dropdown do avatar que faz o frontend EzCall consumir dados sintéticos em vez do backend Slim real. Objetivo: permitir demonstrações comerciais convincentes em qualquer ambiente (inclusive produção) sem depender de um tenant com dados reais e sem risco de mutar o banco de produção.

A feature reproduz o comportamento do backend de um cliente em uso pleno da plataforma: listagens populadas, dashboards com gráficos críveis, e CRUDs interativos (criar/editar/excluir) que parecem reais para o cliente que está assistindo a demo.

---

## 2. Princípios de design

1. **Paridade comportamental com o backend.** O frontend não sabe se está em modo demo. Mesmo envelope (`{status, success, message, data}`), mesma paginação (shape do front após adapter do `useGenericData`), mesmo conjunto de erros, mesmas regras de filtro/sort/page.
2. **Transparência para o desenvolvedor.** Views, hooks e componentes ficam **inalterados**. A única mudança em `*Api.ts` é envolver cada chamada com o helper `withPresentation()`.
3. **Sandbox por admin.** Cada admin tem seu IndexedDB isolado. Mutations não vazam entre usuários nem entre tenants.
4. **Banner permanente.** O admin nunca esquece que está em modo demo — o risco de fechar um deal achando que o cliente viu dados reais é o pior bug possível dessa feature.
5. **Migração incremental.** Cada fase deixa o sistema funcional. Nada de big-bang.
6. **Reaproveitamento da infra de mock existente.** Os fixtures de dashboard que já rodam via `?mock=1` migram para a nova arquitetura sem regressão visual.

---

## 3. Escopo

### 3.1 Domínios em escopo (interceptação completa: GET/POST/PUT/DELETE)

| Domínio | `*Api.ts` | Views afetadas | Observação |
|---|---|---|---|
| Home dashboards | `home.ts` | `Dashboard.tsx` | Já mockado hoje; migrar para nova infra |
| PBX | `pbx.ts` | `Pbx`, `PbxDepartamentos`, `PbxRamais`, `PbxRelatorio*` | Dashboard já mockado |
| Call Center | `call-center.ts` | `CallCenter*`, `CallCenterRelatorio*` | Dashboard já mockado |
| Queues | `queues.ts` | `Queues`, `QueuesFilas`, `QueuesSla` | Dashboard já mockado |
| Call Records | `call-records.ts` | `CallRecords*`, `MonitoringDashboard` | Dashboard já mockado |
| Monitoring | `monitoring.ts` | `Monitoring*` | Snapshot **determinístico** por dataset (mesmo retorno entre refetches; sem polling animado) |
| Phone List | `phone-list.ts` | `PhoneList.tsx` | |
| Team | `users.ts` (lado team) | `Team.tsx` | |
| Users (sistema) | `organization-users.ts` | `Users.tsx` | |

### 3.2 Domínios em modo especial

| Domínio | `*Api.ts` | Modo |
|---|---|---|
| Config / System | `config.ts`, `system.ts` | **Read-only** — GETs mockados, mutations bloqueadas com toast "Modo apresentação ativo" |
| Files (upload) | `files.ts` | **Stub** — aceita upload, devolve `{id, url:"data:image/svg+xml;..."}` placeholder, não armazena |

### 3.3 Fora de escopo

- `auth.ts`, `agent-auth.ts` — login real continua necessário; toggle só existe pós-autenticação.
- `operator.ts` — painel do agente depende de WebSocket. Demo viva pede infra que não cabe nesta entrega.
- `super-admin.ts`, `admin-audit.ts`, `admin-grants.ts` — features de super-admin (rotas `(protected)/super-admin/*`), não fazem sentido em demo de cliente final.
- `customers.ts` — herdado do CRM base, não é EzCall em uso.
- WebSocket (`ez-call-server-ws`, `ez-call-agent-ws`) — sem mock; monitoring mostra último snapshot REST e congela.
- Geração de PDF/CSV (reports exports) — botão mostra toast "Indisponível em modo apresentação".

### 3.4 Volumes alvo dos datasets

Suficientes para demo crível, leves para IndexedDB (~250-400 KB total serializado).

| Dataset | Volume |
|---|---|
| Team / colaboradores | 25 |
| Users (sistema) | 10 |
| Phone List | 3 listas × 200 contatos |
| PBX Departamentos | 8 |
| PBX Ramais | 40 |
| Call Center Projetos | 12 |
| Call Center Operadores | 20 |
| Call Center Pausas configuradas | 6 |
| Filas | 10 com SLA |
| Call Records (últimas 24h) | ~500 (mix incoming/outgoing/internal) |
| Monitoring snapshot | 8 agentes em estados variados |
| Dashboards (todos) | 12 buckets de timestamp (padrão atual) |

---

## 4. Arquitetura

Três camadas com responsabilidades isoladas.

```
┌─────────────────────────────────────────────────────────────┐
│ CAMADA 1 — Gate                                             │
│ src/lib/presentation/gate.ts                                │
│ - isPresentationActive(): boolean (síncrono)                │
│ - usePresentationMode(): { enabled, toggle, reset }         │
│ Lê localStorage("ezcall_presentation_mode") com precedência │
│ para query params (?demo=1 ou ?mock=1).                     │
└─────────────────────────────────────────────────────────────┘
                            │
              ┌─────────────┴─────────────┐
              ▼                           ▼
    ┌──────────────────┐        ┌──────────────────────────┐
    │  *Api.ts real    │        │ CAMADA 2 — Mock Client   │
    │  (ApiService)    │        │ src/lib/presentation/    │
    │                  │        │   client.ts              │
    └──────────────────┘        │ - get/post/put/delete    │
                                │   espelhando ApiService  │
                                │ - IndexedDB para persist │
                                │ - seed lazy via /api/mock│
                                │ - registry de handlers   │
                                │   especiais              │
                                └────────┬─────────────────┘
                                         ▼
                                ┌──────────────────────────┐
                                │ CAMADA 3 — Seed (Next API)│
                                │ src/app/api/mock/        │
                                │   [dataset]/route.ts     │
                                │ - rota única paramétrica │
                                │ - factories em           │
                                │   _factories/*.ts        │
                                │ - shape Laravel bruto?   │
                                │   Não — shape do front   │
                                │   já adaptado            │
                                └──────────────────────────┘
```

### 4.1 Camada 1 — Gate

`src/lib/presentation/gate.ts`:

```ts
const STORAGE_KEY = "ezcall_presentation_mode";

export function isPresentationActive(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

export function usePresentationMode(): {
  enabled: boolean;
  toggle: () => void;
  reset: () => Promise<void>;
};
```

Decisões:
- **Síncrono** porque é chamado dentro de `*Api.ts` (não-hook).
- **Única fonte de verdade**: `localStorage["ezcall_presentation_mode"]`. Sem fallback por query string — toggle pelo UI é o único caminho de ativação.
- Hook usa `storage` event para sincronizar `enabled` entre tabs.
- `reset` limpa **todos** os datasets do IndexedDB e força reseed na próxima leitura.

### 4.2 Camada 2 — Mock Client

`src/lib/presentation/client.ts`:

```ts
export const presentationClient = {
  get<T>(path: string, params?: Record<string, unknown>): Promise<ApiResponse<T>>,
  post<T>(path: string, body: unknown): Promise<ApiResponse<T>>,
  put<T>(path: string, body: unknown): Promise<ApiResponse<T>>,
  delete<T>(path: string): Promise<ApiResponse<T>>,
};
```

Roteamento por `path`:
1. **Registry de handlers especiais** consultado primeiro (regex/prefix match):
   - `/pbx/dashboard`, `/call-center/dashboard`, `/queues/overview`, `/home/overview`, `/call-records/overview` → `dashboardHandlers`
   - `*/list` → `listFlatHandler` (devolve `{value, label}[]`)
   - `/monitoring/agents`, `/monitoring/queues`, `/monitoring/extensions` → `monitoringHandlers`
   - `*/bulk-delete` → `bulkDeleteHandler`
   - `*/files` (upload) → `fileStubHandler`
2. **Fallback: CRUD genérico** consulta `datasets[key]` (ver 4.4) e delega para `query.ts`.

Operações CRUD genéricas:
- `GET /entity` → lê dataset do IndexedDB, aplica `query.ts` (filter/sort/page), envelopa.
- `GET /entity/{id}` → busca por id; 404 envelope se ausente.
- `POST /entity` → gera id (`Date.now()`-based + counter), define `created_at = updated_at = now`, persiste, devolve envelope com o registro criado.
- `PUT /entity/{id}` → merge no item, atualiza `updated_at`, persiste.
- `DELETE /entity/{id}` → remove do dataset, devolve `{status:"success", data:{deleted:1}}`.

**Validação de input:** mutations passam por um Zod schema declarado por entidade em `presentation/schemas/*.ts`. Schema falha → devolve envelope de erro `{status:"error", success:false, message:"<zod issues>", data:null}`. Espelha o que o backend Slim devolveria em 422.

**Seed lazy:** primeira leitura de dataset ausente no IndexedDB → fetch `GET /api/mock/{dataset}` → grava resposta no IndexedDB → responde a chamada original. Leituras subsequentes pulam o fetch.

**Persistência:** IndexedDB via wrapper interno minimal (~50 linhas em `presentation/storage.ts`). Sem dependência nova. Chave por dataset: `ezcall_demo:{dataset}`. Em ambiente de teste, usar `fake-indexeddb`.

### 4.3 Camada 3 — Seed (Next API Routes)

`src/app/api/mock/[dataset]/route.ts` — rota única paramétrica:

```ts
export async function GET(
  req: Request,
  { params }: { params: { dataset: string } }
) {
  const factory = factoryFor(params.dataset);
  if (!factory) {
    return Response.json(
      { error: "unknown dataset", dataset: params.dataset },
      { status: 404 }
    );
  }
  const seed = new URL(req.url).searchParams.get("seed");
  return Response.json({
    data: factory({ seed: seed ? Number(seed) : undefined }),
    generatedAt: new Date().toISOString(),
    factoryVersion: FACTORY_VERSIONS[params.dataset],
  });
}
```

`src/app/api/mock/_factories/`:
```
_factories/
├── index.ts              # registry { datasetKey → factory fn, FACTORY_VERSIONS }
├── common.ts             # helpers: nomes BR, telefones, datas, RNG seedável
├── team.ts
├── users.ts
├── phone-list.ts
├── pbx.ts                # dashboard + departamentos + ramais
├── call-center.ts        # dashboard + projetos + operadores + pausas
├── queues.ts             # dashboard + filas + sla
├── call-records.ts       # dashboard + 500 registros 24h
├── monitoring.ts         # snapshot agentes/filas/ramais
└── home.ts               # overview agregado (deriva dos outros)
```

Decisões:
- **Rota única** em vez de uma por entidade — menos boilerplate, registry centraliza datasets suportados.
- **Factories rodam no server Next** — não vão para o bundle do cliente; podem usar `fs`, `Math.random()`, etc.
- **Seed opcional** via `?seed=N` para determinismo em screenshot-tests / Playwright.
- **Factories devolvem shape já adaptado** (shape do front, não Laravel bruto). Razão: `useGenericData` espera shape adaptado após seu adapter; emitir adaptado desde a factory reduz superfície de bug.
- **`FACTORY_VERSION` por dataset** — se versão no IndexedDB diverge da do bundle, reseed automático silencioso (toast: "Dataset de demo atualizado"). Evita demo travada em fixture obsoleto.

### 4.4 Registry de datasets

`src/lib/presentation/datasets/index.ts` é o contrato central entre client e factories:

```ts
export type DatasetSpec<T> = {
  key: string;
  factoryEndpoint: string;
  searchable: (keyof T | string)[];
  filterable: Record<string, "eq" | "in" | "range" | "null">;
  defaultSort: { by: keyof T | string; dir: "asc" | "desc" };
  idField: keyof T;
};

export const datasets: Record<string, DatasetSpec<any>> = {
  team: { ... },
  users: { ... },
  "phone-list": { ... },
  // ...
};
```

Adicionar uma entidade nova = (1) entrada aqui + (2) factory em `_factories/` + (3) `withPresentation` no `*Api.ts`.

### 4.5 Camada de query (filter/sort/page)

`src/lib/presentation/query.ts` — função pura `(items, params) => PagedResult`. Operadores suportados:

| Operador | Exemplo na URL | Comportamento |
|---|---|---|
| `eq` (default) | `filters[status]=active` | `item.status === "active"` |
| `in` | `filters[id][]=1&filters[id][]=2` | `[1,2].includes(item.id)` |
| `gte` / `lte` | `filters[created_at][gte]=2026-01-01` | comparação data/número |
| `like` (search global) | `search=joão` | match case-insensitive nos campos `searchable` |
| `null` | `filters[deleted_at]=null` | `item.deleted_at == null` |

Sort: `sort_by` + `sort_dir`; suporta dot-path raso (`user.name`); tipo detectado pelo primeiro valor não-nulo (numérico / string com `localeCompare` pt-BR / data ISO).

Paginação: `slice((page-1)*limit, page*limit)`; resposta `{total, page, limit, totalPages, hasNext, hasPrev}` no shape do front.

Filtros não declarados em `filterable` são **silenciosamente ignorados** (paridade com Slim).

### 4.6 Helper de integração nos `*Api.ts`

`src/lib/api/base.ts` ganha:

```ts
export async function withPresentation<T>(
  realCall: () => Promise<T>,
  mockPath: string,
  mockMethod: "get" | "post" | "put" | "delete" = "get",
  mockBodyOrParams?: unknown
): Promise<T> {
  if (isPresentationActive()) {
    return presentationClient[mockMethod](mockPath, mockBodyOrParams) as Promise<T>;
  }
  return realCall();
}
```

Uso em `*Api.ts`:

```ts
async list(params: TeamListParams) {
  return withPresentation(
    () => ApiService.get<TeamPage>("/team", params),
    "/team",
    "get",
    params
  );
}
```

Padrão **idêntico** ao atual `if (isDashboardMockActive()) return mockX()` — só que centralizado.

### 4.7 Compatibilidade com infra atual

- `useDashboardMock` e `isDashboardMockActive` permanecem temporariamente como **aliases** de `usePresentationMode().enabled` e `isPresentationActive`.
- A query string `?mock=1` deixa de ser suportada — quem precisar testar mock liga pelo toggle do UI (admin) ou seta `localStorage["ezcall_presentation_mode"]="1"` no DevTools.
- Após Fase 5 (limpeza), os aliases podem ser removidos.

---

## 5. UI

### 5.1 Toggle no dropdown do avatar

Localização: `Dropdown` do avatar (canto sup. dir.), item **antes** de "Sair":

```
┌──────────────────────────┐
│  Carlos                  │
│  carlos@ezsoft.com.br    │
├──────────────────────────┤
│  Meu perfil              │
│  Preferências            │
├──────────────────────────┤
│  ◐ Modo apresentação  ⏻  │   ← visível só se role.alias === "admin"
├──────────────────────────┤
│  Sair                    │
└──────────────────────────┘
```

- `Switch` do design system embutido no `Dropdown.Item`.
- Gate por `useAdminAuth().user?.role.alias === "admin"`.
- Ao ligar: `localStorage["ezcall_presentation_mode"]="1"`, `mutate(() => true, undefined, {revalidate:true})` global do SWR, toast "Modo apresentação ativado".
- Ao desligar: remove a chave, mesmo mutate global, toast "Modo apresentação desativado". **IndexedDB não é apagado** (permite continuidade entre sessões de demo).

### 5.2 Banner permanente

Quando modo está ativo, renderizar banner top-fixed no `app/layout.tsx` (root, fora do `Layout` admin para cobrir todas as rotas):

```
┌────────────────────────────────────────────────────────────────┐
│  ◐ Modo apresentação ativo · Dados sintéticos    [Resetar]  ×  │
└────────────────────────────────────────────────────────────────┘
```

- Estilo: fundo `amber-50`, borda `amber-200`, texto `amber-900`. Altura ~36px, fixed top, `z-50` (abaixo de Dialog `z-60`).
- **Resetar**: confirmação via `Confirm` → limpa IndexedDB → reseed na próxima leitura.
- **×**: oculta o banner para a sessão atual (sessionStorage `ezcall_demo_banner_dismissed=1`), **não desliga o modo**. Útil para prints limpos. Reset ao recarregar.

### 5.3 Logging em DevTools

- Ao ativar: `console.info("[EzCall] 🎭 Modo apresentação ativado.")`
- Cada chamada interceptada: `console.debug("[demo] GET /team → 25 items (3 after filter)")` (filtrável; silencioso por padrão no log level info).

---

## 6. Ciclo de vida

```
admin liga toggle
  → localStorage = "1"
  → SWR mutate global revalida todas as queries
  → próxima leitura GET /team:
      → dataset ausente em IndexedDB
      → fetch /api/mock/team
      → grava IndexedDB
      → responde envelope adaptado
  → leituras seguintes: IndexedDB direto

admin cria colaborador
  → withPresentation roteia para presentationClient.post("/team", body)
  → Zod valida
  → push no IndexedDB com id/timestamps
  → envelope success
  → hook invalida cache → SWR refaz GET /team → renderiza com novo item

admin clica "Resetar"
  → Confirm
  → limpa todos os datasets do IndexedDB
  → SWR mutate global revalida
  → próximas leituras reseed automático

admin desliga toggle
  → remove localStorage
  → SWR mutate global revalida (agora chamadas vão pro backend real)
  → IndexedDB permanece

admin desloga (logout)
  → clearEzcallToken() também limpa ezcall_presentation_mode
  → IndexedDB permanece (datasets sintéticos são públicos, não são PII)

versão de factory diverge
  → próxima leitura detecta divergência
  → reseed silencioso do dataset afetado
  → toast informativo "Dataset de demo atualizado"
```

---

## 7. Persistência e isolamento

- **IndexedDB per-origin**, compartilhado entre tabs naturalmente.
- Sem `BroadcastChannel` para sincronizar mutations entre tabs nesta versão. Tab B vê tab A após SWR revalidar.
- **Sandbox por máquina**, não por admin — dois admins na mesma máquina compartilham IndexedDB. Aceitável (dados são sintéticos públicos).

---

## 8. Testes e validação

**Realidade do projeto:** o ez-call-frontend **não tem suite de testes unitários** configurada (sem vitest/jest no package.json; Playwright presente como dep mas sem config/specs ainda). Validação segue o padrão atual do projeto:

| Tipo | Como | Quando |
|---|---|---|
| **TypeScript clean** | `npx tsc --noEmit` | Após cada task (gate obrigatório do CLAUDE.md) |
| **Smoke visual em browser** | Roteiro manual descrito em cada task do plano | Após cada task que toca UI ou comportamento visível |
| **Smoke de regressão (Fase 1)** | Comparação visual antes/depois — `?mock=1` antigo vs novo modo | Fim da Fase 1 |
| **Playwright smoke** (futuro) | `e2e/presentation-mode.spec.ts` quando infra Playwright estiver configurada | Pós-Fase 5 (opcional) |

**Roteiro de smoke por entidade** (executado em cada task de Fase 3): ligar demo via toggle → navegar para a view → validar lista, busca, filtros, paginação, create, edit, delete, reset via banner.

**Determinismo:** factories aceitam `?seed=N` opcional para reproduzir o mesmo dataset (útil quando o time configurar Playwright). Sem seed, RNG é fresh a cada seed.

---

## 9. Plano de migração

Cada fase deixa o sistema funcional. Cada sub-fase de Fase 3 é um PR independente.

### Fase 0 — Fundação (não afeta usuário)

- `src/lib/presentation/gate.ts`
- `src/lib/presentation/client.ts`
- `src/lib/presentation/query.ts`
- `src/lib/presentation/storage.ts` (wrapper IndexedDB)
- `src/lib/presentation/datasets/index.ts` (registry vazio)
- `src/app/api/mock/[dataset]/route.ts` (registry vazio)
- `withPresentation` helper em `src/lib/api/base.ts`
- Tests unit das primeiras três

**Saída:** infra pronta, nenhum `*Api.ts` ainda integrado.

### Fase 1 — Migrar mocks existentes

- Mover `src/lib/api/mocks/dashboards.ts` → `src/app/api/mock/_factories/{pbx,call-center,queues,call-records,home}.ts`
- Reescrever `home.ts`, `pbx.ts`, `call-center.ts`, `queues.ts`, `call-records.ts` para usar `withPresentation`
- Manter `isDashboardMockActive` como alias de `isPresentationActive` (compat de código; o gate em si passa a ser `localStorage`-only)
- Validar visualmente: setar `localStorage["ezcall_presentation_mode"]="1"` produz as mesmas telas que `?mock=1` produzia antes

**Saída:** zero regressão visual; mocks atuais rodam pela nova infra.

### Fase 2 — Toggle UI

- Item no avatar dropdown (gate por role admin)
- Banner top-fixed com Resetar/×
- Tests component + Playwright smoke

**Saída:** admin liga/desliga pelo UI; dashboards da Fase 1 já funcionam pelo toggle.

### Fase 3 — Listagens CRUD (sub-fases independentes)

Cada sub-fase é um PR independente e auto-contido. A ordem abaixo é a **sugerida por prioridade comercial** (entidades mais visíveis primeiro), mas sub-fases podem ser reordenadas ou puladas sem quebrar as demais — cada uma só depende da Fase 0 (infra) e Fase 2 (toggle UI).

1. Team
2. Users
3. Phone List
4. PBX Departamentos
5. PBX Ramais
6. Call Center Operadores
7. Call Center Projetos
8. Call Center Pausas
9. Queues / Filas (config, não dashboard)

Cada sub-fase: factory + dataset spec + `withPresentation` no `*Api.ts` + smoke manual + screenshot Playwright.

### Fase 4 — Monitoring + Relatórios + Stubs

- Snapshots estáticos de monitoring (agentes/filas/ramais)
- Relatórios analíticos/sintéticos: factory deriva dos datasets criados (consistência cruzada)
- Stub upload em `files.ts`
- Bloqueio de mutations em config/system com toast

### Fase 5 — Polish

- Versionamento `FACTORY_VERSION` + auto-reseed
- Documentação em `AGENTS.md` (nova seção "Modo apresentação")
- Limpeza: remover `isDashboardMockActive`/`useDashboardMock`, unificar em `isPresentationActive`/`usePresentationMode`

---

## 10. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Admin esquece modo ligado e confia em decisão errada | Banner permanente + console log + nome explícito "Modo apresentação" |
| Dataset corrompido no IndexedDB quebra demo | Botão Resetar; versionamento força reseed silencioso |
| Mutation no mock diverge do real (validação que o front não tem) | Zod schema por entidade nos handlers de POST/PUT |
| `*Api.ts` esquecido de migrar quebra demo silenciosamente | Lista de migrados versionada em `datasets/index.ts`; Fase 5 considera lint rule custom |
| Listagens grandes (relatórios) travam IndexedDB | Volumes do spec são tetos; profilar antes de aumentar |

---

## 11. Fora de escopo (futuro)

- WebSocket mockado (monitoring em tempo real animado)
- Painel do agente (`(agent)/*`) em modo demo
- Geração de PDF/CSV fake
- Telemetria de uso do modo demo
- Multi-cenário ("demo cliente pequeno" vs "demo enterprise")
- Customers e Super Admin

Cada um pode virar seu próprio spec.

---

## 12. Glossário

- **Modo apresentação**: nome canônico voltado ao usuário final (admin).
- **Mock / demo / presentation**: termos internos equivalentes; preferir **presentation** em código novo.
- **Dataset**: coleção persistida em IndexedDB com chave canônica (`team`, `phone-list`, etc.).
- **Factory**: função em `_factories/` que produz o estado inicial de um dataset.
- **Handler especial**: lógica de mock para endpoints que não se encaixam no CRUD genérico.
- **Envelope**: shape `{status, success, message, data}` que o backend Slim devolve.
- **Adaptado vs bruto**: shape do front (após adapter do `useGenericData`) vs shape Laravel bruto. Factories devolvem **adaptado**.
