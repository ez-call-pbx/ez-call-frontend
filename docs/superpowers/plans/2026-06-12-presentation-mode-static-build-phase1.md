# Modo Apresentação — Build Estático Standalone (Fase 1) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar um build 100% estático (`output: "export"`, sem container/Node em runtime) do frontend EzCall que sobe o **modo apresentação forçado desde o boot**, com login fake e navegação completa da área admin **sem nenhum backend** — sem alterar o comportamento do modo apresentação admin já existente nem nenhum arquivo Docker.

**Architecture:** Reusa toda a camada de mock existente (`src/lib/presentation/*`). Adiciona uma **flag de build** (`NEXT_PUBLIC_DEMO_MODE`) que força `isPresentationActive()` desde o boot e seleciona `output: "export"`. Fecha o único acoplamento que impede subir sem backend — o **seam de auth admin** (`/auth/*`) — espelhando o handler do operador que já existe. Habilita o export estático adicionando `generateStaticParams` às 7 rotas dinâmicas (ids derivados das factories) e tornando o único route handler (o seed `/demo-data/[dataset]`) estático.

**Tech Stack:** Next.js 16.2.7 (App Router, Turbopack), TypeScript, SWR, IndexedDB. **Sem runner de teste unitário** no projeto — os gates de verificação são `npx tsc --noEmit`, `npm run lint` (eslint), o **próprio build de export** (gate de prerender) e **Playwright via MCP** para verificação de runtime. (Esta adaptação do TDD-padrão segue o `CLAUDE.md` do projeto, que define tsc+Playwright como validação — instruções do usuário têm precedência sobre o default de TDD.)

**Spec:** [`../specs/2026-06-12-presentation-mode-standalone-container-design.md`](../specs/2026-06-12-presentation-mode-standalone-container-design.md)

## Global Constraints

- **Garantia de isolamento 1 — Docker intocado:** nenhum `Dockerfile`/`docker-compose-*` é criado ou alterado. Distribuição = pasta `out/`.
- **Garantia de isolamento 2 — Cenário 1 (toggle admin) byte-idêntico com a flag OFF:** toda mudança em arquivo compartilhado (`gate.ts`, `auth.ts`, `layout.tsx`, `PresentationToggle`, `PresentationBanner`, `next.config.mjs`, páginas dinâmicas) é **aditiva e gated** por `isDemoBuild()`/`NEXT_PUBLIC_DEMO_MODE`. O **mock de auth é build-only** (`withDemoBuild`) — o toggle runtime **nunca** mocka auth.
- **Garantia de isolamento 3 — comando separado:** o build estático sai por um script novo (`build:demo`); `dev`/`build`/`start` permanecem intactos.
- **Convenções:** identificadores em inglês, texto visível em PT-BR; imports de componentes sempre pelo barrel `@/components`; JSDoc `@module` em todo arquivo novo.
- **Gate por task:** `npx tsc --noEmit` **e** `npm run lint` saem sem erro antes do commit de cada task.
- **Commits:** o frontend é repo git. Faça **1 commit por task** ao final. Push/PR só com aval humana (norma do time — nada é commitado/empurrado sem pedido explícito).
- **`isDemoBuild()`** = `process.env.NEXT_PUBLIC_DEMO_MODE === "1"` (constante de build, igual em SSR e cliente → sem hydration mismatch).

---

### Task 1: Flag de build + helper `withDemoBuild`

**Files:**
- Modify: `src/lib/presentation/gate.ts`
- Modify: `src/lib/api/base.ts`

**Interfaces:**
- Produces: `isDemoBuild(): boolean` (de `gate.ts`); `withDemoBuild<T>(realCall, mockPath, mockMethod?, mockBodyOrParams?): Promise<ApiResponse<T>>` (de `base.ts`).
- Consumes: `isPresentationActive`, `presentationClient`, `ApiResponse` (já existentes).

- [ ] **Step 1: Adicionar `isDemoBuild()` e OR em `isPresentationActive()` no `gate.ts`**

Substituir a função `isPresentationActive` atual por:

```ts
export function isDemoBuild(): boolean {
  // Constante de build (NEXT_PUBLIC_*): inlined no bundle, igual em SSR e cliente.
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1";
}

export function isPresentationActive(): boolean {
  if (isDemoBuild()) return true;
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}
```

- [ ] **Step 2: Inicializar `usePresentationMode` a partir da flag**

Em `gate.ts`, no hook `usePresentationMode`, trocar o estado inicial:

```ts
const [enabled, setEnabled] = useState<boolean>(isDemoBuild());
```

(O `useEffect` que faz `setEnabled(isPresentationActive())` permanece — sincroniza o `localStorage` no Cenário 1.)

- [ ] **Step 3: Adicionar o helper `withDemoBuild` no `base.ts`**

No fim de `src/lib/api/base.ts` (logo após `withPresentation`), adicionar — e incluir `isDemoBuild` no import de `@/lib/presentation/gate`:

```ts
// Variante BUILD-ONLY do withPresentation: só intercepta no build estático
// (isDemoBuild()), nunca no toggle runtime. Usada no seam de auth admin para
// não alterar o Cenário 1 (admin logado mantém identidade real).
export async function withDemoBuild<T>(
  realCall: () => Promise<ApiResponse<T>>,
  mockPath: string,
  mockMethod: "get" | "post" | "put" | "delete" = "get",
  mockBodyOrParams?: unknown,
): Promise<ApiResponse<T>> {
  if (!isDemoBuild()) return realCall();
  switch (mockMethod) {
    case "get":
      return presentationClient.get<T>(
        mockPath,
        mockBodyOrParams as Record<string, unknown> | undefined,
      );
    case "post":
      return presentationClient.post<T>(mockPath, mockBodyOrParams);
    case "put":
      return presentationClient.put<T>(mockPath, mockBodyOrParams);
    case "delete":
      return presentationClient.delete<T>(mockPath);
  }
}
```

- [ ] **Step 4: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/presentation/gate.ts src/lib/api/base.ts
git commit -m "feat(demo): build flag isDemoBuild + withDemoBuild helper"
```

---

### Task 2: Factory do admin sintético

**Files:**
- Create: `src/lib/presentation/factories/auth.ts`

**Interfaces:**
- Produces: `buildDemoAdminUser(): AdminUser`; `DEMO_ADMIN_TOKEN: string`.
- Consumes: `AdminUser` (`@/types/auth`), `PERMISSIONS` (`@/lib/permissions`), `CANONICAL_DEPARTMENTS`/`CANONICAL_PROJECTS` (`./_canonical`).

- [ ] **Step 1: Criar a factory**

```ts
/**
 * Factory — admin sintético do modo apresentação (build estático).
 *
 * Devolve um AdminUser ADMIN com TODOS os módulos e permissões, para que a
 * navegação inteira apareça e os gates (<Can>/hasPermission) liberem tudo.
 *
 * @module lib/presentation/factories/auth
 */
import type { AdminUser } from "@/types/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { CANONICAL_DEPARTMENTS, CANONICAL_PROJECTS } from "./_canonical";

export const DEMO_ADMIN_TOKEN = "demo-admin-token";

export function buildDemoAdminUser(): AdminUser {
  return {
    id: "demo-admin",
    name: "Apresentação",
    email: "demo@ezcall.com.br",
    username: "demo",
    role: "ADMIN",
    // Módulos do tenant que o sidebar gateia (lowercase, espelham getModules()).
    modules: ["pbx", "callcenter", "queues", "dialer"],
    // Todas as 12 chaves do catálogo → libera <Can>/hasPermission.
    permissions: Object.values(PERMISSIONS),
    active: true,
    departments: CANONICAL_DEPARTMENTS.map((d) => ({ id: d.id, name: d.name })),
    projects: CANONICAL_PROJECTS.map((p) => ({ id: p.id, name: p.name })),
  };
}
```

- [ ] **Step 2: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros (em especial, o objeto satisfaz o tipo `AdminUser`).

- [ ] **Step 3: Commit**

```bash
git add src/lib/presentation/factories/auth.ts
git commit -m "feat(demo): synthetic admin user factory"
```

---

### Task 3: Handler de auth admin + dispatch de `handleSpecialPut`

**Files:**
- Create: `src/lib/presentation/handlers/auth.ts`
- Modify: `src/lib/presentation/handlers/index.ts`
- Modify: `src/lib/presentation/client.ts`

**Interfaces:**
- Consumes: `buildDemoAdminUser`, `DEMO_ADMIN_TOKEN` (Task 2).
- Produces: `handleAuthGet`, `handleAuthPost`, `handleAuthPut`; novo `handleSpecialPut(path, body)` em `handlers/index.ts`, despachado por `presentationClient.put`.

> **Contrato de shape (espelha o backend Slim, que `auth.ts` desembrulha):** `check()`/`login()` fazem `result.data?.data ?? result.data`. Logo o mock de `/auth/check/` retorna `ApiResponse.data = { data: AdminUser }` e o de `/auth/login/` retorna `ApiResponse.data = { token, data: AdminUser }`.

- [ ] **Step 1: Criar `handlers/auth.ts`**

```ts
/**
 * Special handler — Auth admin (`/auth/*`) no modo apresentação (build estático).
 *
 * Namespace exclusivo do admin. check/profile (GET), login (POST), profile/logout
 * (PUT). Disparado só via withDemoBuild (build-only) — ver lib/api/auth.ts.
 *
 * @module lib/presentation/handlers/auth
 */
import type { ApiResponse } from "@/lib/api/base";
import { buildDemoAdminUser, DEMO_ADMIN_TOKEN } from "../factories/auth";

const ok = <T>(data: T): ApiResponse<T> => ({ data, status: 200 });

function strip(path: string): string {
  const q = path.indexOf("?");
  return (q >= 0 ? path.slice(0, q) : path).replace(/\/$/, "");
}

export async function handleAuthGet<T>(path: string): Promise<ApiResponse<T> | null> {
  const base = strip(path);
  // check desembrulha {data: AdminUser}; profile usa o objeto direto.
  if (base === "/auth/check") return ok({ data: buildDemoAdminUser() }) as ApiResponse<T>;
  if (base === "/auth/profile") return ok(buildDemoAdminUser()) as ApiResponse<T>;
  return null;
}

export async function handleAuthPost<T>(path: string, _body: unknown): Promise<ApiResponse<T> | null> {
  if (strip(path) === "/auth/login") {
    return ok({ token: DEMO_ADMIN_TOKEN, data: buildDemoAdminUser() }) as ApiResponse<T>;
  }
  return null;
}

export async function handleAuthPut<T>(path: string, body: unknown): Promise<ApiResponse<T> | null> {
  const base = strip(path);
  if (base === "/auth/profile") {
    return ok({ ...buildDemoAdminUser(), ...(body as object) }) as ApiResponse<T>;
  }
  if (base === "/auth/logout") return ok(undefined as unknown as T);
  return null;
}
```

- [ ] **Step 2: Registrar no `handlers/index.ts`**

Adicionar o import e os despachos. (a) No topo: `import { handleAuthGet, handleAuthPost, handleAuthPut } from "./auth";`. (b) Em `handleSpecialGet`, como **primeiro** check (namespace exclusivo):

```ts
  const auth = await handleAuthGet<T>(path);
  if (auth) return auth;
```

(c) Em `handleSpecialPost`, antes do operator:

```ts
  const auth = await handleAuthPost<T>(path, body);
  if (auth) return auth;
```

(d) Adicionar a nova função exportada `handleSpecialPut` (irmã de `handleSpecialDelete`):

```ts
export async function handleSpecialPut<T>(
  path: string,
  body: unknown,
): Promise<ApiResponse<T> | null> {
  const auth = await handleAuthPut<T>(path, body);
  if (auth) return auth;
  return null;
}
```

- [ ] **Step 3: Despachar `handleSpecialPut` no `presentationClient.put`**

Em `src/lib/presentation/client.ts`, no método `put`, adicionar o dispatch **antes** da lógica de dataset (hoje `put` vai direto para `datasetForPath`):

```ts
  async put<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
    const { handleSpecialPut } = await import("./handlers");
    const special = await handleSpecialPut<T>(path, body);
    if (special !== null) return special;

    const spec = datasetForPath(path);
    // ... resto do método inalterado
```

- [ ] **Step 4: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/presentation/handlers/auth.ts src/lib/presentation/handlers/index.ts src/lib/presentation/client.ts
git commit -m "feat(demo): admin auth handler + handleSpecialPut dispatch"
```

---

### Task 4: Envelopar o auth admin com `withDemoBuild`

**Files:**
- Modify: `src/lib/api/auth.ts`

**Interfaces:**
- Consumes: `withDemoBuild` (Task 1), handlers de auth (Task 3).

> **Gate build-only (Garantia 2):** usar `withDemoBuild` — **não** `withPresentation`. Com a flag OFF, `auth.ts` chama sempre o backend real → Cenário 1 intocado.

- [ ] **Step 1: Importar `withDemoBuild`**

Em `src/lib/api/auth.ts`, atualizar o import:

```ts
import { ApiService, setEzcallToken, clearEzcallToken, withDemoBuild } from "./base";
```

- [ ] **Step 2: Envelopar `check`, `login`, `getProfile`, `updateProfile`, `logout`**

Reescrever os métodos da classe (mantendo o desembrulho de envelope existente):

```ts
  async check() {
    const result = await withDemoBuild<BackendEnvelope<AdminUser>>(
      () => this.get<BackendEnvelope<AdminUser>>("/auth/check/"),
      "/auth/check/",
      "get",
    );
    const user = (result.data?.data ?? result.data) as AdminUser | undefined;
    return { ...result, data: user };
  }

  async login(credentials: AdminLoginRequest) {
    const result = await withDemoBuild<BackendEnvelope<AdminUser> & { token?: string }>(
      () => this.post<BackendEnvelope<AdminUser> & { token?: string }>("/auth/login/", credentials),
      "/auth/login/",
      "post",
      credentials,
    );
    if (result.data?.token) {
      setEzcallToken(result.data.token as string);
    }
    return result;
  }

  async logout() {
    clearEzcallToken();
    return withDemoBuild<void>(
      () => this.put<void>("/auth/logout/", {}),
      "/auth/logout/",
      "put",
      {},
    );
  }

  async getProfile() {
    return withDemoBuild<AdminUser>(
      () => this.get<AdminUser>("/auth/profile/"),
      "/auth/profile/",
      "get",
    );
  }

  async updateProfile(data: Partial<AdminUser>) {
    return withDemoBuild<AdminUser>(
      () => this.put<AdminUser>("/auth/profile/", data),
      "/auth/profile/",
      "put",
      data,
    );
  }
```

(`resetPassword` permanece como está — não é necessário no fluxo de demo.)

- [ ] **Step 3: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/auth.ts
git commit -m "feat(demo): wire admin auth seam via withDemoBuild (build-only)"
```

---

### Task 5: Reset fresco por sessão (`DemoBoot`)

**Files:**
- Create: `src/components/DemoBoot.tsx`
- Modify: `src/app/layout.tsx`

**Interfaces:**
- Consumes: `isDemoBuild` (`@/lib/presentation/gate`), `clearEzcallToken` (`@/lib/api/base`), `clearAllDatasets` (`@/lib/presentation/storage`).
- Produces: componente `<DemoBoot/>` (renderiza `null`).

> **Ordem importa:** `DemoBoot` é montado como **primeiro filho do `<body>`**, antes dos providers. O `clearEzcallToken()` é **síncrono** no efeito; o `AdminAuthProvider` só chama `check()` após `isHydrated` virar `true` (um ciclo depois), então o token já estará limpo → a tela de login aparece a cada nova sessão. O `clearAllDatasets()` é assíncrono (IndexedDB) e completa durante a tela de login.

- [ ] **Step 1: Criar `DemoBoot.tsx`**

```tsx
/**
 * DemoBoot — reset "fresco por sessão" do build estático de apresentação.
 *
 * Só atua quando isDemoBuild(). A cada nova sessão do navegador (sessionStorage
 * zerado), limpa o token (síncrono → força a tela de login) e os datasets
 * IndexedDB (assíncrono → ensureSeeded re-semeia on demand). No build normal é
 * no-op (retorna null sem efeito).
 *
 * @module components/DemoBoot
 */
"use client";
import { useEffect } from "react";
import { isDemoBuild } from "@/lib/presentation/gate";
import { clearEzcallToken } from "@/lib/api/base";

const SESSION_KEY = "ezcall_demo_session";

export function DemoBoot() {
  useEffect(() => {
    if (!isDemoBuild()) return;
    if (sessionStorage.getItem(SESSION_KEY) === "1") return;
    // Síncrono: garante login a cada nova sessão.
    clearEzcallToken();
    sessionStorage.setItem(SESSION_KEY, "1");
    // Assíncrono: zera edits da sessão anterior.
    import("@/lib/presentation/storage")
      .then((m) => m.clearAllDatasets())
      .catch(() => {});
  }, []);
  return null;
}
```

- [ ] **Step 2: Montar no layout raiz**

Em `src/app/layout.tsx`, importar `DemoBoot` e renderizá-lo como **primeiro filho** dentro do `<body>` (antes de qualquer provider). Ex.:

```tsx
import { DemoBoot } from "@/components/DemoBoot";
// ...
      <body className={/* ...existente... */}>
        <DemoBoot />
        {/* ...providers e children existentes, inalterados... */}
      </body>
```

- [ ] **Step 3: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add src/components/DemoBoot.tsx src/app/layout.tsx
git commit -m "feat(demo): fresh-per-session reset (DemoBoot, build-only)"
```

---

### Task 6: Fechar a lacuna `/pbx/departments/list`

**Files:**
- Modify: `src/lib/api/pbx.ts:50-56`

> O `handleListFlatGet` já cobre o padrão `/{recurso}/list` derivando do dataset `pbx-departments` (apiPath `/pbx/departments`). A lacuna é só que `listDepartmentsFlat` **não** passa por `withPresentation` (comentário em `pbx.ts:52`). Envelopar resolve.

- [ ] **Step 1: Envelopar `listDepartmentsFlat`**

Substituir o método em `src/lib/api/pbx.ts`:

```ts
  async listDepartmentsFlat() {
    // Backend devolve já no formato de option (`{value, label}`), não Department.
    return withPresentation<Array<{ value: number; label: string }>>(
      () => this.get<Array<{ value: number; label: string }>>("/pbx/departments/list"),
      "/pbx/departments/list",
      "get",
    );
  }
```

- [ ] **Step 2: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/pbx.ts
git commit -m "fix(demo): intercept /pbx/departments/list via withPresentation"
```

---

### Task 7: Bloquear downloads no modo apresentação

**Files:**
- Create: `src/lib/presentation/demo-guards.ts`
- Modify: call sites de download (descobertos pelo grep abaixo)

> Downloads usam `window.open(url)` + cookie `EZCALL` — não passam pelo mock (navegação do browser). Num build sem backend abririam aba com erro. Solução: um guard que mostra toast e cancela quando `isPresentationActive()`.

- [ ] **Step 1: Criar o helper**

```ts
/**
 * Guards de modo apresentação para ações que não passam pelo mock
 * (ex.: downloads via window.open). Mostra toast e cancela.
 *
 * @module lib/presentation/demo-guards
 */
import { isPresentationActive } from "./gate";
import { toast } from "sonner";

/** @returns true se a ação foi bloqueada (caller deve abortar). */
export function blockDownloadInDemo(): boolean {
  if (!isPresentationActive()) return false;
  toast.info("Exportação indisponível no modo apresentação.");
  return true;
}
```

> Confirmar o import de toast com o padrão do projeto (provável `sonner`); se divergir, usar o helper de toast catalogado.

- [ ] **Step 2: Localizar os call sites de download**

Run: `grep -rn "window.open" src/views src/modules | grep -i "download\|baixar\|Url("`
Esperado: as views de relatório (analítico/sintético CC+PBX), registros (`callRecordsDownloadUrl`) e export de leads do discador (`dialerLeadsDownloadUrl`).

- [ ] **Step 3: Guardar cada `handleDownload`**

Em cada `handleDownload` encontrado, inserir como **primeira linha**:

```ts
    if (blockDownloadInDemo()) return;
```

(importar `blockDownloadInDemo` de `@/lib/presentation/demo-guards` em cada arquivo).

- [ ] **Step 4: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/presentation/demo-guards.ts src/views src/modules
git commit -m "feat(demo): block window.open downloads in presentation mode"
```

---

### Task 8: Fonte de params estáticos (derivada das factories)

**Files:**
- Create: `src/lib/presentation/static-params.ts`

**Interfaces:**
- Consumes: `datasets` (`./datasets`), `factoryFor` (`./factories`).
- Produces: `demoAgentParams`, `demoProjectParams`, `demoDepartmentParams`, `demoExtensionParams`, `demoQueueParams`, `demoCampaignParams` — cada um retorna `Array<{ id }>` ou `Array<{ extension }>`.

> Derivar os ids das **próprias factories** (via `factoryFor` + `idField` do dataset) evita drift: se a seed canônica mudar, a enumeração acompanha. Roda **no build** (server-side) — `generateStaticParams` é server-only.

- [ ] **Step 1: Criar `static-params.ts`**

```ts
/**
 * Params estáticos para generateStaticParams das rotas dinâmicas no build de
 * export. Ids derivados das factories (auto-sincroniza com a seed canônica).
 *
 * @module lib/presentation/static-params
 */
import { datasets } from "./datasets";
import { factoryFor } from "./factories";

function rows(key: string): Record<string, unknown>[] {
  const f = factoryFor(key);
  return f ? (f() as Record<string, unknown>[]) : [];
}
function idField(key: string): string {
  const ds = Object.values(datasets).find((d) => d.key === key);
  return ds ? String(ds.idField) : "id";
}

export const demoAgentParams = () =>
  rows("call-center-agents").map((r) => ({ id: String(r[idField("call-center-agents")]) }));
export const demoProjectParams = () =>
  rows("call-center-projects").map((r) => ({ id: String(r[idField("call-center-projects")]) }));
export const demoDepartmentParams = () =>
  rows("pbx-departments").map((r) => ({ id: String(r[idField("pbx-departments")]) }));
export const demoExtensionParams = () =>
  rows("pbx-extensions").map((r) => ({ extension: String(r[idField("pbx-extensions")]) }));
export const demoQueueParams = () =>
  rows("queues").map((r) => ({ extension: String(r[idField("queues")]) }));
// Campanhas: o handler do dialer semeia 4 campanhas (ids 1..4).
// Confirmar a lista em src/lib/presentation/handlers/dialer.ts antes de finalizar.
export const demoCampaignParams = () => ["1", "2", "3", "4"].map((id) => ({ id }));
```

- [ ] **Step 2: Confirmar os ids de campanha**

Run: `grep -n "id:" src/lib/presentation/handlers/dialer.ts | head`
Ajustar `demoCampaignParams` se os ids divergirem de `1..4`.

- [ ] **Step 3: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add src/lib/presentation/static-params.ts
git commit -m "feat(demo): static-params source derived from factories"
```

---

### Task 9: Converter as 7 páginas dinâmicas para Server Component + `generateStaticParams`

**Files (todas Modify):**
- `src/app/(protected)/pbx/extensions/[extension]/summary/page.tsx`
- `src/app/(protected)/call-center/agents/[id]/summary/page.tsx`
- `src/app/(protected)/dialer/campaigns/[id]/page.tsx`
- `src/app/(protected)/queues/[extension]/summary/page.tsx`
- `src/app/(protected)/pbx/departments/[id]/summary/page.tsx`
- `src/app/(protected)/call-center/projects/[id]/summary/page.tsx`
- `src/app/(protected)/dialer/campaigns/[id]/leads/page.tsx`

**Interfaces:**
- Consumes: funções de `@/lib/presentation/static-params` (Task 8).

> **Por quê:** no `output: "export"`, todo `[param]` precisa de `generateStaticParams`, e ele é **server-only** (não pode sair de `"use client"`). Além disso, `export const dynamic = "force-dynamic"` é **incompatível com export**. As páginas hoje são wrappers finos (`useParams()` → `<View prop={id}/>`); convertê-las para Server Component que faz `await params` resolve ambos. A view continua client (lê o resto via SWR). **`generateStaticParams` retorna `[]` no build normal** → Cenário/prod inalterado (rotas seguem dinâmicas on-demand).

- [ ] **Step 1: Aplicar a transformação a cada página**

Padrão (exemplo com `pbx/extensions/[extension]/summary/page.tsx`):

```tsx
import PbxRamaisResumo from "@/views/PbxRamaisResumo";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoExtensionParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoExtensionParams() : [];
}

export default async function Page({ params }: { params: Promise<{ extension: string }> }) {
  const { extension } = await params;
  if (!extension) return null;
  return (
    <RequirePermission perm={PERMISSIONS.PBX}>
      <PbxRamaisResumo extension={extension} />
    </RequirePermission>
  );
}
```

Em cada arquivo: **remover** `"use client"` e `export const dynamic = "force-dynamic"` e o `import { useParams }`; **preservar** o import da view e o corpo do `return` exatamente como está. Valores por arquivo:

| Página | View / prop preservados | Param | Perm | `generateStaticParams` retorna (quando demo) |
|---|---|---|---|---|
| pbx/extensions/[extension]/summary | `<PbxRamaisResumo extension={extension} />` | `extension` | `PBX` | `demoExtensionParams()` |
| call-center/agents/[id]/summary | `<CallCenterOperadoresResumo agentId={id} />` | `id` | `CALLCENTER` | `demoAgentParams()` |
| dialer/campaigns/[id] | `<DiscadorCampanhaDetalhe campaignId={id} />` | `id` | `DIALER` | `demoCampaignParams()` |
| queues/[extension]/summary | `<QueuesResumo queueExtension={extension} />` | `extension` | `QUEUES` | `demoQueueParams()` |
| pbx/departments/[id]/summary | `<PbxDepartamentosResumo departmentId={id} />` | `id` | `PBX` | `demoDepartmentParams()` |
| call-center/projects/[id]/summary | `<CallCenterProjetosResumo projectId={id} />` | `id` | `CALLCENTER` | `demoProjectParams()` |
| dialer/campaigns/[id]/leads | (preservar a view e props atuais do arquivo) | `id` | (preservar) | `demoCampaignParams()` |

> Para `dialer/campaigns/[id]/leads/page.tsx`: manter o corpo `return` existente intacto; só trocar a obtenção do param (`useParams` → `await params`), remover `"use client"`/`force-dynamic` e adicionar `generateStaticParams`.

- [ ] **Step 2: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros (em especial, `params: Promise<...>` + `await` — assinatura do Next 16).

- [ ] **Step 3: Commit**

```bash
git add "src/app/(protected)"
git commit -m "refactor(demo): dynamic pages as server components with generateStaticParams"
```

---

### Task 10: Tornar o seed `/demo-data/[dataset]` estático

**Files:**
- Modify: `src/app/demo-data/[dataset]/route.ts`

> Único route handler server-side do app. No export, ele vira estático com `force-static` + `generateStaticParams` — as factories rodam **no build** e o seed vira arquivo estático (segue fora do bundle do cliente). O `?seed=` deixa de variar (em force-static não há query) — aceitável (demo usa seed canônico fixo).

- [ ] **Step 1: Adicionar `generateStaticParams` + `dynamic`**

No topo de `src/app/demo-data/[dataset]/route.ts` (após os imports), adicionar:

```ts
export const dynamic = "force-static";

export function generateStaticParams() {
  return Object.keys(FACTORY_VERSIONS).map((dataset) => ({ dataset }));
}
```

(`FACTORY_VERSIONS` já é importado no arquivo.) O `GET` permanece; em force-static, `searchParams.get("seed")` retorna `null` → cai no seed default, sem mudança de código no corpo.

- [ ] **Step 2: Verificar que os datasets enumerados batem com os `factoryEndpoint`**

Run: `grep -n "factoryEndpoint" src/lib/presentation/datasets/index.ts`
Conferir que cada `/demo-data/<x>` tem `<x>` em `Object.keys(FACTORY_VERSIONS)`. Se algum endpoint usar um nome ausente em `FACTORY_VERSIONS`, incluí-lo na lista do `generateStaticParams`.

- [ ] **Step 3: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add "src/app/demo-data/[dataset]/route.ts"
git commit -m "feat(demo): static seed route (force-static + generateStaticParams)"
```

---

### Task 11: `next.config.mjs` env-driven (export) + 404 amigável

**Files:**
- Modify: `src/next.config.mjs` (raiz do frontend: `next.config.mjs`)
- Create (se não existir): `src/app/not-found.tsx`

> `redirects()`/`rewrites()` são **incompatíveis com `output: "export"`** — omiti-los quando demo. Prod/dev seguem `standalone` + redirects/rewrites atuais.

- [ ] **Step 1: Tornar o config condicional à flag**

Reescrever `next.config.mjs` mantendo o `basePath`/`turbopack`/imagens atuais para o caminho normal:

```js
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath,
  reactStrictMode: false,
  images: isDemo
    ? { unoptimized: true }
    : { remotePatterns: [{ protocol: "https", hostname: "**" }] },
  output: isDemo ? "export" : "standalone",
  ...(isDemo ? { trailingSlash: true } : {}),
  turbopack: { root: __dirname },
  // redirects/rewrites NÃO são suportados em output:"export" → só no build normal.
  ...(isDemo
    ? {}
    : {
        async redirects() {
          return [
            { source: "/operador", destination: "/operator", permanent: true },
            { source: "/operador/:path*", destination: "/operator/:path*", permanent: true },
          ];
        },
        async rewrites() {
          const backendOrigin =
            process.env.NEXT_PUBLIC_BACKEND_ORIGIN || "http://localhost:88";
          return [
            {
              source: "/ezcall/api/:path*",
              destination: `${backendOrigin}/ezcall/api/:path*`,
              basePath: false,
            },
          ];
        },
      }),
};

export default nextConfig;
```

- [ ] **Step 2: 404 amigável (mundo fechado do export)**

Se `src/app/not-found.tsx` **não** existir, criar (server component, neutro para os dois builds):

```tsx
/**
 * Página 404 — no build de export, ids fora da enumeração caem aqui.
 *
 * @module app/not-found
 */
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <p className="text-muted-foreground">O recurso acessado não existe nesta demonstração.</p>
      <Link href="/" className="underline">Voltar ao início</Link>
    </div>
  );
}
```

Se já existir, **não** sobrescrever — deixar como está.

- [ ] **Step 3: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add next.config.mjs src/app/not-found.tsx
git commit -m "feat(demo): env-driven export config + friendly 404"
```

---

### Task 12: Script de build da demo

**Files:**
- Modify: `package.json` (bloco `scripts`)

- [ ] **Step 1: Adicionar scripts**

Adicionar ao `scripts`:

```json
    "build:demo": "NEXT_PUBLIC_DEMO_MODE=1 next build",
    "serve:demo": "npx serve out"
```

> Ambiente do projeto é macOS/Linux (inline env funciona). Se algum dia precisar de Windows, trocar por `cross-env`.

- [ ] **Step 2: Commit**

```bash
git add package.json
git commit -m "chore(demo): build:demo and serve:demo scripts"
```

---

### Task 13: Afordâncias de UI no build de demo

**Files:**
- Modify: `src/components/PresentationToggle.tsx`
- Modify: `src/components/PresentationBanner.tsx`

> No build estático o toggle não deve poder ser desligado (modo é permanente). Mostrar estado "travado em ON". Banner com cópia de demonstração.

- [ ] **Step 1: `PresentationToggle` travado quando `isDemoBuild()`**

No topo do componente (após os hooks, respeitando a Regra dos Hooks), adicionar um early-return quando `isDemoBuild()` que renderiza um selo estático em vez do controle de ligar/desligar:

```tsx
  if (isDemoBuild()) {
    return (
      <span className="text-xs font-medium text-muted-foreground" title="Ambiente de demonstração">
        🎭 Modo apresentação
      </span>
    );
  }
```

(importar `isDemoBuild` de `@/lib/presentation/gate`.)

- [ ] **Step 2: `PresentationBanner` com cópia de demonstração**

Quando `isDemoBuild()`, ajustar o texto do banner para indicar ambiente de demonstração (ex.: "Ambiente de demonstração · dados sintéticos"). Manter o botão "Resetar" (chama `clearAllDatasets()`); o botão de desativar pode ser ocultado quando `isDemoBuild()`.

- [ ] **Step 3: Verificar tipos e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add src/components/PresentationToggle.tsx src/components/PresentationBanner.tsx
git commit -m "feat(demo): locked-on toggle + demo banner copy in static build"
```

---

### Task 14: Verificação ponta-a-ponta + não-regressão

**Files:** nenhuma alteração de código — gates de aceitação.

- [ ] **Step 1: Gate de prerender (build de export conclui)**

Run: `npm run build:demo`
Expected: build **conclui sem erro**; pasta `out/` gerada. Se falhar com `window is not defined` / `localStorage is not defined` durante prerender → **corrigir o acesso** (mover para `useEffect`/guard `typeof window`) no componente apontado e rodar de novo. Registrar cada correção como fix separado.

- [ ] **Step 2: Conferir páginas estáticas das entidades canônicas**

Run: `ls out/pbx/extensions out/call-center/agents out/dialer/campaigns 2>/dev/null`
Expected: diretórios/arquivos por id canônico (ex.: `out/pbx/extensions/1001/...`). Se vazio → revisar `generateStaticParams` (Task 8/9).

- [ ] **Step 3: Servir e validar runtime (Playwright via MCP)**

Run: `npm run serve:demo` (servir `out/` localmente, ex.: porta 3000).
Validar pelo Playwright MCP:
- a tela de **login aparece** no boot;
- login com **credencial arbitrária** entra no app;
- **dashboards, monitoramento** (filas/agentes ao vivo via mock WS), **relatórios, resumos e discador** renderizam com dados sintéticos;
- **Network: zero requisições a `/ezcall/api`** e **zero conexões WS reais** (apenas assets estáticos e seeds `/demo-data/*`);
- deep-link direto a entidade canônica (`/pbx/extensions/1001/summary/`) abre; id inexistente → 404 amigável;
- **nova aba** começa limpa (login fresco); "Resetar" no banner re-semeia.

- [ ] **Step 4: Não-regressão do Cenário 1 (build normal)**

Run: `npm run build`
Expected: build `standalone` conclui sem erro (sem a flag, `generateStaticParams` retorna `[]`, redirects/rewrites presentes). Validar pelo Playwright MCP no app normal (porta 88) que:
- login admin **real** funciona (auth NÃO mockada);
- o **toggle runtime** liga/desliga o modo apresentação como hoje;
- com o toggle ligado, a **identidade do admin permanece real** (nome/permissões) — o mock de auth **não** dispara.

- [ ] **Step 5: Commit (se houve correções de prerender no Step 1)**

```bash
git add -A
git commit -m "fix(demo): prerender-safety fixes for static export"
```

---

## Self-Review (executada na escrita do plano)

**Cobertura do spec (§5):** flag de build (T1) ✓; seam de auth admin = factory (T2) + handler/handleSpecialPut (T3) + wiring build-only (T4) ✓; fresh-por-sessão (T5) ✓; lacuna `/departments/list` (T6) ✓; downloads (T7) ✓; export estático = static-params (T8) + páginas dinâmicas (T9) + seed estático (T10) + config/404 (T11) + script (T12) ✓; UI demo (T13) ✓; verificação incl. prerender-safety e não-regressão (T14) ✓. Auditoria de GETs de `settings.ts`/`system.ts` (§5.5 item 2): coberta pelo Step 3 da T14 (Network zero `/ezcall/api`) — qualquer GET que escape vira requisição visível e é tratado então.

**Garantias de isolamento:** nenhuma task toca Docker/compose ✓; mudanças compartilhadas são gated por `isDemoBuild()`/flag e validadas pelo gate de não-regressão (T14 Step 4) ✓; build separado (T12) ✓.

**Placeholders:** sem TBD/TODO. Os dois pontos "confirmar em arquivo" (ids de campanha T8; datasets do seed T10) têm comando de verificação concreto, não são lacunas.

**Consistência de tipos/nomes:** `isDemoBuild` (T1) usado em T2/T5/T9/T11/T13; `withDemoBuild` (T1) usado em T4; `buildDemoAdminUser`/`DEMO_ADMIN_TOKEN` (T2) usados em T3; `handleSpecialPut` (T3) despachado no `client.ts` (T3) e definido em `handlers/index.ts` (T3); funções de `static-params` (T8) consumidas em T9. Coerente.
