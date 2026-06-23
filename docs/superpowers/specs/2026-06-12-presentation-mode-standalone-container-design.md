# Modo Apresentação — Build Estático 100% Desacoplado (sem container/Node) + visão de evolução

> **Data:** 2026-06-12
> **Status:** Design aprovado — Fase 1 pronta para plano de implementação
> **Base:** evolui o modo apresentação existente, especificado em
> [`2026-05-15-modo-apresentacao-design.md`](2026-05-15-modo-apresentacao-design.md)
> e [`2026-06-09-queues-presentation-mode-calls-design.md`](2026-06-09-queues-presentation-mode-calls-design.md).

> **Revisão 2026-06-12 (reavaliação contra o código atual).** Entre a escrita e a
> retomada deste spec, o modo apresentação evoluiu: **o painel do operador passou
> a ser coberto** (novos `handlers/operator.ts` + `factories/operator.ts`, com
> todos os GETs `/painel-agentes/*` e o login fake; `agent-auth.ts` envelopado; o
> WS do agente ganhou um branch de apresentação em `use-agent-socket.ts:466`).
> **Conclusão da reavaliação:** **todas as premissas da Fase 1 continuam válidas**
> (admin auth `/auth/*` ainda descoberto, sem flag de build, sem `handleSpecialPut`,
> lacuna `/pbx/departments/list`, sem fresh-por-sessão, sem build de distribuição).
> **Decisão de deploy revisada (mesmo dia, após nova diretriz):** o alvo passou de
> container Docker → **export estático** (`output: "export"`), por requisito de não
> depender de container nem de servidor Node — ver §2 e §5.6. O que mudou é
> **a favor**: a Fase 2 (operador) está majoritariamente feita e existe agora um
> **template comprovado** para o seam de auth (o handler do operador). Seções
> abaixo já refletem este estado. Detalhe por seção: §3, §5.2, §6, §7.

## 1. Contexto

O frontend EzCall já tem um **modo apresentação maduro** (~9.000 linhas em
`src/lib/presentation/`): interceptação no seam de dados (`swrFetcher` +
`withPresentation()` em `lib/api/base.ts`), roteamento para *handlers* dedicados
ou CRUD genérico sobre IndexedDB, WS de monitoramento mockado
(`mock-panel.ts` / `mock-queues.ts`), fixtures canônicas determinísticas
(`factories/_canonical.ts`: 40 pessoas, 8 departamentos, 12 projetos), *query
engine*, schemas Zod e versionamento de factories com reseed.

Hoje esse modo é **um toggle em tempo de execução, admin-only**: o usuário loga
como admin (auth real no backend), e então liga o modo apresentação pelo
`PresentationToggle`. A partir daí, todas as chamadas envelopadas passam a
devolver dados sintéticos.

### O que falta para "100% desacoplado"

O **único** acoplamento que impede o app de subir sem backend é o **seam de
auth**: `adminAuthApi.check()` (`lib/api/auth.ts`) **não** passa por
`withPresentation`, então o app sempre tenta `/auth/check/` no backend real e
exige um JWT válido antes mesmo do toggle aparecer.

## 2. Objetivo

Evoluir o modo apresentação para suportar **dois cenários como cidadãos de
primeira classe**, sendo o segundo **puramente aditivo** sobre o primeiro:

- **Cenário 1 — Toggle runtime (admin logado), como hoje.** Mantido idêntico.
  Uso: dev validando layout/regressão dentro do app real, admin demonstrando
  pontualmente. **Risco de regressão deve ser ~zero.**
- **Cenário 2 — Build 100% apresentação (NOVO).** O app com modo apresentação
  **forçado desde o boot**, **sem nenhuma dependência de backend, Redis, MySQL,
  WebSocket — nem de container ou servidor Node** (revisado em 2026-06-12, ver
  §5.6). Distribuído como **export estático** (`output: "export"`): um conjunto de
  arquivos servível por qualquer host estático (S3/CDN/Netlify/GitHub Pages),
  laptop ou offline. Uso: time comercial apresentando o produto; dev abrindo o app
  offline.

### Decisões tomadas no brainstorming

| Decisão | Escolha |
|---|---|
| Escopo (visão completa) | Admin + painel do operador + simulação de chamada ao vivo ponta-a-ponta |
| Entrada/Auth | **Telas de login reais com auth mockado** (modo ativo desde o boot) |
| Alvo de deploy | **Export estático** (`output: "export"`) — sem container, sem Node em runtime (revisado 2026-06-12; era Docker/Next server) |
| Controle da chamada (Fase 3) | **Híbrido** — fundo automático + painel de controle do apresentador |
| Estado entre sessões (build estático) | **Fresco a cada sessão** (reset manual continua existindo) |
| Restrição-mãe | Os 2 cenários coexistem; Cenário 2 é aditivo e não pode quebrar o Cenário 1 |

### Não-objetivos

- **Não** reescrever a UI nem as views — o valor é demonstrar a UI **real**.
- **Não** duplicar o app (sem fork / sem app paralelo).
- **Não** criar um backend fake separado (descarta a camada de mock já existente).
- **Não** reescrever rotas para query-param só para facilitar o export — as rotas
  dinâmicas seguem path-based e são enumeradas via `generateStaticParams` (§5.6).

### Garantias de isolamento (confirmadas 2026-06-12)

Três contratos que o trabalho desta rodada **não** pode violar:

1. **Nenhum arquivo Docker/compose é tocado.** A distribuição é export estático
   (`out/`); não há `Dockerfile` nem `docker-compose-*` no escopo.
2. **O modo apresentação admin existente (Cenário 1) não muda de comportamento.**
   As edições em arquivos compartilhados (`gate.ts`, `auth.ts`, `layout.tsx`,
   `PresentationToggle`/`Banner`) são **aditivas e gated pela flag**; com
   `NEXT_PUBLIC_DEMO_MODE` OFF o comportamento é **byte-idêntico**. Em especial, o
   **mock de auth é build-only** (`withDemoBuild`/`isDemoBuild()`), então o toggle
   admin **nunca** mocka auth — a identidade real do admin é preservada (§5.2).
   Non-regressão é **gate de verificação** (§5.9 item 4).
3. **Comando de build separado.** Um script dedicado (ex.: `build:demo`) gera o
   estático; `dev`/`build`/`start` atuais permanecem intactos. A demo é um
   **artefato à parte**, não um modo do uso principal do frontend.

## 3. Princípio de arquitetura: reuso máximo, delta mínimo

A divisão do trabalho por **quem beneficia** guia o faseamento:

| Trabalho | Cenário 1 (toggle) | Cenário 2 (export estático) |
|---|---|---|
| Flag de build + boot sem login | — (não usa) | habilita |
| Mock do auth admin (`auth.ts`) | — (auth é real) | habilita |
| Fresh-por-sessão no boot | — (não dispara) | sim |
| `output: "export"` + `generateStaticParams` (7 rotas) + seed `force-static` | — | habilita |
| `/pbx/departments/list` (lacuna) | corrige | corrige |
| Cobertura do operador (Fase 2) | enriquece | enriquece |
| Call bus + painel apresentador (Fase 3) | enriquece | enriquece |

As 4 primeiras linhas são **"só build estático"** (o admin logado nunca passa por
elas). As 3 últimas são **compartilhadas** — melhoram os dois cenários. Logo, a
Fase 1 entrega o build estático **sem tocar em nada que o admin logado usa hoje**.

### Assimetria de cobertura (o achado central da análise)

- **Área admin/supervisor ≈ 95% pronta** — dashboards, monitoramento (lista +
  WS de painel/filas mockado), relatórios (analítico/sintético/operacional/
  pausas/desbloqueios/SLA), resumos (operador/ramal/depto/projeto/fila),
  discador, CRUD genérico. **Só falta o seam de auth.**
- **Painel do operador — agora majoritariamente coberto** (atualizado na revisão
  2026-06-12). `handlers/operator.ts` + `factories/operator.ts` cobrem **todos os
  GETs `/painel-agentes/*`** (check, profile, last-calls, last-events, phone-list,
  pause-list, calls/today, discador, tabulação, history) e o **login fake**
  (`handleOperatorPost` → `demo-agent-token`). `agent-auth.ts` está envelopado e o
  **WS do agente tem branch de apresentação** (`use-agent-socket.ts:466`, estado
  sintético estático). Resíduos: mutations do operador, PUT de perfil/logout e
  tornar o WS **reativo** — ver §6.

Por isso, após a reavaliação: **Fase 1** segue "ligar o que já existe" + fechar o
seam de auth admin (agora **espelho** do handler do operador). **Fase 2** colapsou
para resíduos (§6). **Fase 3** concentra a *orquestração* (chamada ao vivo) e seus
três mocks-alvo **já existem** (§7).

## 4. Faseamento (visão completa)

- **Fase 1 — Build estático admin standalone.** Flag de build + seam de auth +
  fresh-por-sessão + fechamento de lacunas do admin + `output: "export"`
  (`generateStaticParams` nas rotas dinâmicas + `force-static` no seed). **Esta é a
  entrega independente desta rodada.**
- **Fase 2 — Painel do operador.** **Majoritariamente FEITO** (revisão
  2026-06-12): GETs `/painel-agentes/*`, login fake e WS do agente (stub estático)
  já cobertos. Restam resíduos — mutations do operador, PUT de perfil/logout e
  tornar o WS reativo (este último na prática pertence à Fase 3). Ver §6.
- **Fase 3 — Chamada ao vivo + painel do apresentador.** Um *call bus*
  in-memory compartilhado que alimenta `mock-panel` + `mock-queues` +
  `mock-agent-socket` de forma coerente; ambiente automático + botões de roteiro;
  religar mutations de monitoramento (DND/hangup/unpause) ao bus.

> O *call bus* da Fase 3 é antecipado já aqui para que o mock do WS do agente
> (Fase 2) seja desenhado para plugar nele depois (ver §7).

---

## 5. FASE 1 — Design detalhado (entregável desta rodada)

### 5.1 Flag de build

**Arquivo:** `src/lib/presentation/gate.ts`

- Nova env **`NEXT_PUBLIC_DEMO_MODE`** (build-time, inlined no bundle do cliente).
- `isPresentationActive()` passa a ser:
  ```
  isDemoBuild() || (typeof window !== "undefined" && localStorage[KEY] === "1")
  ```
  onde `isDemoBuild() === (process.env.NEXT_PUBLIC_DEMO_MODE === "1")`.
- Como `NEXT_PUBLIC_DEMO_MODE` é **constante de build**, o valor é o mesmo em SSR
  e no cliente → **sem hydration mismatch** (diferente do `localStorage`, que
  exige o `useState(false)` + sync em `useEffect`).
- `usePresentationMode()` inicializa `enabled` a partir de `isDemoBuild()` (a
  parte `localStorage` continua via `useEffect`).
- Novo export `isDemoBuild()` para os consumidores que precisam diferenciar
  "build estático" de "toggle runtime" (UI da §5.7, boot da §5.4).

**Invariante:** no build normal (`NEXT_PUBLIC_DEMO_MODE` ausente), o
comportamento é **byte-idêntico** ao de hoje — Cenário 1 intocado.

### 5.2 Seam de auth (admin)

**Problema:** `auth.ts` (admin) não passa por `withPresentation` e `/auth/*` não
tem handler de apresentação (confirmado na reavaliação). Com o modo ativo desde o
boot, essas chamadas precisam ser interceptadas.

**Template já existe:** o painel do operador resolveu o problema equivalente —
`handlers/operator.ts` cobre `GET /painel-agentes/check` (→ user sintético) e
`handleOperatorPost` faz `POST /painel-agentes/login` (→ token fake). **O handler
de auth admin é um espelho quase literal disso**, trocando o namespace
`/painel-agentes/*` por `/auth/*` e o agente sintético por um admin sintético.
Isto rebaixa o item de maior risco da Fase 1 a "copiar um padrão que já roda".

**Mudanças:**

1. **`src/lib/api/auth.ts`** — envelopar com uma variante **build-only** do wrapper
   (ver abaixo), **não** o `withPresentation` geral:
   - `check()` → `GET /auth/check/`
   - `login(creds)` → `POST /auth/login/`
   - `getProfile()` → `GET /auth/profile/`
   - `updateProfile(data)` → `PUT /auth/profile/`
   - `logout()` → `PUT /auth/logout/` (e mantém `clearEzcallToken()` local)
   - Preservar o desembrulho de envelope que o `check`/`login` já fazem
     (`result.data?.data ?? result.data`); o mock devolve o **mesmo shape** que o
     backend Slim, então o desembrulho continua válido.

   > **⚠️ Gate build-only (preserva o Cenário 1).** O mock de auth admin dispara
   > **somente no build estático** (`isDemoBuild()`), **nunca** no toggle runtime.
   > Motivo: no Cenário 1 o admin está logado de verdade — se a auth fosse mockada
   > ao ligar o toggle, o próximo `check()` trocaria a identidade real pelo admin
   > sintético, **alterando o modo apresentação existente**. Implementação: um
   > helper `withDemoBuild(realCall, mockPath, method, body)` que checa
   > `isDemoBuild()` (e não `isPresentationActive()`). Com a flag OFF, `auth.ts`
   > chama sempre o backend real — **byte-idêntico ao de hoje**.

2. **`src/lib/presentation/handlers/auth.ts`** (novo):
   - `handleAuthGet` cobre `GET /auth/check/` e `GET /auth/profile/`;
   - `handleAuthPost` cobre `POST /auth/login/` (qualquer credencial → sucesso);
   - `handleAuthPut` cobre `PUT /auth/profile/` (merge/echo do body sobre o admin
     sintético) e `PUT /auth/logout/` (no-op 200).
   - Registrar no `handlers/index.ts`: `handleAuthGet` **primeiro** no
     `handleSpecialGet` (namespace `/auth/*` é exclusivo); login no
     `handleSpecialPost` (hoje retorna `null`); o PUT no novo `handleSpecialPut`.

3. **`src/lib/presentation/client.ts`** — **adicionar dispatch de
   `handleSpecialPut`** no `presentationClient.put`. **Hoje `get`/`post`/`delete`
   chamam o handler especial, mas `put` vai direto para `datasetForPath`**
   (`client.ts:189`) → um `PUT /auth/profile/` cairia em 404. Esse dispatch é
   **pré-requisito** do echo de perfil e do logout (e fica disponível para futuros
   handlers de PUT, ex.: ações do operador na Fase 2).

4. **`src/lib/presentation/factories/auth.ts`** (novo) — `buildDemoAdminUser()`
   devolve um `AdminUser` (ver tipo em `types/auth.ts`) sintético:
   - `role: "ADMIN"`, `active: true`, nome ex.: `"Apresentação"`,
     `username: "demo"`, `email: "demo@ezcall.com.br"`, `id: "demo-admin"`.
   - **`modules`**: todos os módulos do tenant (PBX + Call Center + …) para que
     a navegação inteira apareça.
   - **`permissions`**: **todas** as chaves do catálogo `lib/permissions.ts`
     (`Object.values(PERMISSIONS)`), para `<Can>` / `hasPermission()` liberarem
     tudo na demo.
   - `departments` / `projects`: das fixtures canônicas (`_canonical.ts`).
   - **Token sintético constante** (ex.: `"demo-token"`), gravado pelo mock de
     login via `setEzcallToken` — o `ApiService.request` segue anexando
     `Authorization: Bearer demo-token` (ignorado pelo presentationClient).
   - **Login aceita qualquer credencial** (inclusive vazia) e sempre devolve
     sucesso + token + envelope do admin.

### 5.3 Fluxo de entrada (sem código novo no provider)

O `AdminAuthProvider` (`contexts/admin-auth-context.tsx:48-52`) já faz
early-return quando **não há token** → renderiza a tela de login. Logo, o fluxo
no build estático é natural:

```
boot (sem token, modo ativo via build flag)
  → tela de login REAL aparece (admin-auth-context não chama check sem token)
  → usuário digita qualquer credencial
  → login() → withPresentation → mock → grava token sintético + AdminUser
  → check() → withPresentation → mock → AdminUser ADMIN completo
  → entra no app; todas as chamadas seguintes já caem no mock
```

- **Opcional (nice-to-have):** quando `isDemoBuild()`, exibir uma dica discreta
  na tela de login ("Ambiente de demonstração — qualquer credencial entra").
- O redirect-em-401 (`base.ts`) não é acionado (auth é mockada); e a tela de
  login é rota pública na regex `isPublicRoute` → sem risco de loop.

### 5.4 Fresco por sessão (só no build estático)

**Arquivo novo:** `src/components/DemoBoot.tsx` (client) montado no layout raiz.

- **Gated por `isDemoBuild()`** — **não** dispara no toggle runtime (Cenário 1
  permanece persistente + reset manual via banner, como hoje).
- Na montagem: se faltar marcador em `sessionStorage["ezcall_demo_session"]`:
  1. `clearAllDatasets()` (reusa `storage.ts`) — zera IndexedDB.
  2. `clearEzcallToken()` — garante que a tela de login fake apareça a cada nova
     sessão/aba.
  3. grava o marcador.
- Resultado: **toda nova sessão/aba começa limpa com a mesma seed** (ideal para o
  comercial); recarregar a mesma aba mantém o estado da sessão corrente.

### 5.5 Fechar lacunas da superfície admin

1. **`/pbx/departments/list`** — única lacuna admin já anotada no código
   (`lib/api/pbx.ts:52`: "Endpoint /list não é interceptado…"). Cobrir via
   `handlers/list-flat.ts` (derivando de `pbx-departments`) ou handler dedicado.
2. **Auditar GETs não-envelopados na superfície admin** — `settings.ts` e
   `system.ts` já tratam **mutations** em demo com toast "não simulado"
   (`system.ts:17`, `settings.ts:28`) e `getReloadStatus` já devolve
   `{need_reload:false}` (`system.ts:28`). Verificar se há **GET de leitura** na
   tela de Configurações que escape do mock; se houver, envelopar ou stub.
3. **Downloads (`files.ts` + relatórios)** — exportações usam
   `window.open(url, "_blank")` + cookie `EZCALL` (não passam por `fetch`/mock).
   Em demo: **desabilitar/ocultar** o botão "Baixar" quando `isPresentationActive()`
   ou mostrar toast "Exportação indisponível na demonstração". (Geração de XLSX
   client-side fica fora de escopo da Fase 1.)

### 5.6 Export estático (sem container, sem Node em runtime)

> **Decisão revisada 2026-06-12.** O alvo deixou de ser "container Docker + Next
> server" e passou a ser **export estático** (`output: "export"`), por requisito
> explícito: **não depender de container nem de servidor Node**. Viável porque o
> app já é um SPA client-rendered e há **um único** route handler server-side (o
> seed `/demo-data/[dataset]`).

**Build da demo** — variante separada do build de prod (que segue `standalone`):

- **`output: "export"`** ativado **somente** no build da demo (via env, ex.:
  `NEXT_PUBLIC_DEMO_MODE=1` selecionando `output` no `next.config.mjs`). Prod e dev
  permanecem `standalone`/server.
- **`images: { unoptimized: true }`** no build de export (sem otimizador de
  imagem em runtime).
- **rewrites/redirects são ignorados no export** — não há proxy de API (sem
  backend) e o redirect `/operador→/operator` passa a ser tratado client-side (ou
  enumerado). Sem `middleware` (não existe hoje — confirmado).
- Resultado: `next build` gera a pasta **`out/`** — HTML/CSS/JS estáticos. Servida
  por **qualquer** host estático, laptop (`npx serve out`) ou offline. Deploy =
  subir a pasta.

**Rotas dinâmicas — `generateStaticParams` (7 segmentos):**

- No `export`, todo `[param]` precisa enumerar seus valores no build. Os ids são
  **finitos e determinísticos** (vêm de `factories/_canonical.ts` + factories), o
  que torna a enumeração completa e barata:
  - `/call-center/agents/[id]`, `/call-center/projects/[id]`,
    `/pbx/departments/[id]`, `/pbx/extensions/[extension]`,
    `/queues/[extension]`, `/dialer/campaigns/[id]` → ids canônicos;
  - `/demo-data/[dataset]` → o **route handler do seed** ganha
    `generateStaticParams` (lista de datasets) + `export const dynamic =
    "force-static"`; as factories rodam **no build** e o seed vira arquivo
    estático (continuam fora do bundle do cliente). Perde-se a variação `?seed=`
    — aceitável (demo usa seed canônico fixo).

**Gate crítico de prerender-safety:** no `export`, **toda** página é
pré-renderizada no build e **não** se pode marcar página como dinâmica. Qualquer
acesso a `window`/`localStorage`/`document`/IndexedDB **durante o render** (fora de
`useEffect`/evento) **quebra o build**. Necessária uma **passada de auditoria**
(o `usePresentationMode`/`gate.ts` já se protegem; verificar os demais). Este é o
maior custo/risco da migração — ver §9.

**Hospedagem:** `trailingSlash: true` (recomendado p/ host estático gerar
`rota/index.html`); 404 amigável que volta para a home cobre deep-link a id não
enumerado (mundo fechado — ver §9).

### 5.7 UI no demo build

- **`PresentationToggle`** — quando `isDemoBuild()`, renderiza "travado em ON"
  (sem ação de desligar; opcionalmente vira um selo informativo). No build normal,
  continua o toggle admin-only de hoje.
- **`PresentationBanner`** — cópia adaptada para "ambiente de demonstração" no
  build estático; "Resetar" continua chamando `clearAllDatasets()`.

### 5.8 Tratamento de erros / fail-closed

- Chamada não coberta (sem handler nem dataset) → `presentationClient` devolve
  **404** (`client.ts:128`) — **não vaza para o backend**. Isso torna lacunas
  visíveis (tela vazia/erro controlado) em vez de "vazar" rede.
- Flag de build é constante → sem hydration mismatch.
- Login é rota pública → sem loop de redirect mesmo em erro.

### 5.9 Verificação (gate obrigatório)

1. **TypeScript:** `npx tsc --noEmit` sem erro.
2. **Build estático da demo:** `NEXT_PUBLIC_DEMO_MODE=1 npm run build` **conclui
   sem erro de prerender** (gate de prerender-safety, §5.6/§9) e gera `out/`.
   Servir com `npx serve out` (sem Node da app, sem container).
3. **Playwright (sobre o `out/` servido estaticamente):**
   - tela de login aparece no boot; login com credencial arbitrária entra;
   - dashboards, monitoramento (com filas/agentes ao vivo via mock WS),
     relatórios, resumos e discador renderizam com dados sintéticos;
   - **aba Network: zero requisições a `/ezcall/api`** e zero conexões WS reais
     (só assets estáticos e os seeds `/demo-data/*` já estáticos);
   - deep-link direto a uma entidade canônica (ex.: `/pbx/extensions/1001/summary`)
     abre; id não enumerado → 404 amigável → home;
   - reset pelo banner re-semeia; nova aba começa limpa.
4. **Não-regressão do Cenário 1:** build **normal** (`standalone`, sem a flag) — o
   toggle runtime liga/desliga o modo exatamente como hoje; auth real funciona;
   persiste estado e reset manual funciona.

### 5.10 Arquivos da Fase 1 (resumo)

| Arquivo | Ação |
|---|---|
| `src/lib/presentation/gate.ts` | flag de build + `isDemoBuild()` (aditivo: `\|\| localStorage`) + init de `usePresentationMode` |
| `src/lib/api/base.ts` | **novo helper `withDemoBuild`** (gate `isDemoBuild()`, irmão do `withPresentation`) |
| `src/lib/api/auth.ts` | envelopar métodos com `withDemoBuild` (**build-only** — não afeta o toggle) |
| `src/lib/presentation/handlers/auth.ts` | **novo** — `handleAuthGet`/`Post`/`Put` para `/auth/check\|profile\|login\|logout` |
| `src/lib/presentation/handlers/index.ts` | registrar auth: GET 1º; login no `handleSpecialPost`; novo `handleSpecialPut` |
| `src/lib/presentation/client.ts` | **adicionar dispatch de `handleSpecialPut`** no `presentationClient.put` (hoje ausente) |
| `src/lib/presentation/factories/auth.ts` | **novo** — `buildDemoAdminUser()` (ADMIN, todos módulos/permissões) |
| `src/lib/presentation/handlers/list-flat.ts` | cobrir `/pbx/departments/list` |
| `src/components/DemoBoot.tsx` | **novo** — fresh-por-sessão (gated `isDemoBuild`) |
| `src/app/layout.tsx` (layout **raiz** — roda antes do login) | montar `DemoBoot` |
| `src/components/PresentationToggle.tsx` | "travado em ON" no demo build |
| `src/components/PresentationBanner.tsx` | cópia de ambiente de demonstração |
| views de relatórios / `files.ts` consumers | ocultar/desabilitar "Baixar" em demo |
| `next.config.mjs` | `output: "export"` + `images.unoptimized` + `trailingSlash` **só** no build demo (env-driven); prod segue `standalone` |
| `src/app/demo-data/[dataset]/route.ts` | `generateStaticParams` + `dynamic = "force-static"` (seed baked no build) |
| 6 rotas dinâmicas (`agents/[id]`, `projects/[id]`, `departments/[id]`, `extensions/[extension]`, `queues/[extension]`, `campaigns/[id]`) | `generateStaticParams` enumerando ids canônicos |
| `src/app/not-found.tsx` (ou equivalente) | 404 amigável → home (mundo fechado do export) |
| auditoria prerender-safety | varrer acessos a `window`/`localStorage`/`document` em render; mover p/ `useEffect` |
| `npm` scripts / doc de deploy | script de build estático + instrução "subir a pasta `out/`" |

---

## 6. FASE 2 — Painel do operador (majoritariamente FEITO)

**Estado atual (revisão 2026-06-12):**

- ✅ **GETs `/painel-agentes/*`** — `handlers/operator.ts` cobre check, profile,
  last-calls, last-events, phone-list, pause-list, calls/today, discador
  (`my-calls`/`my-scheduled`/`pending-tabulations`), forms e history de tabulação.
- ✅ **Login fake do operador** — `handleOperatorPost` → `demo-agent-token` +
  `buildDemoAgentUser()`. `agent-auth.ts` envelopado (`check`/`login`/`getProfile`).
- ✅ **WS do agente** — `use-agent-socket.ts:466` desliga o WS real
  (`enabled: !presentation`) e devolve estado sintético **estático** (`connected`,
  `NOT_INUSE`, sem chamada).
- ✅ **Factory do operador** — `factories/operator.ts`, coerente com as fixtures.

**Resíduos da Fase 2 (pequenos):**

1. **Mutations do operador** — `lib/api/operator.ts` **não** é envelopado e o
   `handleOperatorPost` só trata o login; logo `pause`/`unpause`/`unlock`/
   `unlock-request`/`remove-dnd` num build sem backend **falhariam** (chamada
   real). Decidir: envelopar + handler que aplica no estado sintético, **ou**
   bloquear graciosamente com toast (como o monitoramento já faz). No-backend → a
   primeira opção é necessária para o operador "funcionar" na demo.
2. **PUT de perfil / logout** (`PUT /painel-agentes/profile/`, `/logout/`) —
   dependem do `handleSpecialPut` (mesmo pré-requisito do admin, §5.2). Hoje
   cairiam em 404.
3. **WS do agente reativo** — tornar o branch sintético (`use-agent-socket.ts:466`)
   reativo a uma fonte comum em vez de estático. Isto é, na prática, **parte da
   Fase 3** (o *call bus* é quem fará a chamada "tocar" no operador).

## 7. FASE 3 — Chamada ao vivo + painel do apresentador (sketch)

- **`src/lib/presentation/call-bus.ts`** (novo) — pub/sub in-memory singleton com
  o ciclo de vida da chamada (`RING → ANSWER → TALK → HANGUP → WRAP`) e estado
  compartilhado. **Fonte única** que os 3 mocks consomem — e **os três já existem**
  (a Fase 3 os torna reativos a essa fonte, não os cria):
  - `monitoring-ws/mock-queues.ts` → chamada aguardando/atendida na fila;
  - `monitoring-ws/mock-panel.ts` → status do agente / chamada no monitoramento;
  - o branch de apresentação de `use-agent-socket.ts:466` → chamada tocando/
    atendida no operador (hoje estático; passa a ler `dialerRingingCall`/
    `dialerAnsweredCall`/`deviceState` do call bus).
- **Ambiente automático** (ritmo de fundo, reusa a ideia do tick atual de
  `mock-queues`) **+ painel de controle do apresentador** (UI demo-only, gated por
  `isDemoBuild()` ou pelo modo ativo): botões "nova chamada na fila", "operador
  atende", "encerra", "pausar agente", etc.
- Religar mutations de monitoramento (DND/hangup/unpause/unlock) ao call bus, em
  vez do toast "não simulado" atual (`monitoring.ts:35` `blockMutationInDemo`).

## 8. Evolução futura (fora de escopo agora)

- **CI de publicação** — pipeline que builda o `out/` e publica num host estático
  (CDN/Netlify/GitHub Pages) a cada release, gerando uma URL de demo sempre
  atualizada para o comercial.
- **Variação de seed** — se o `?seed=` fizer falta no estático (hoje removido pelo
  `force-static`), gerar múltiplos snapshots no build (um por "cenário de demo").

## 9. Riscos e pontos de atenção

- **Gate de prerender-safety (maior risco da migração para `export`).** No
  `output: "export"` toda página é pré-renderizada no build e **não** se pode
  marcar página como dinâmica. Acesso a `window`/`localStorage`/`document`/
  IndexedDB **durante o render** quebra o build. Mitigação: passada de auditoria
  (§5.6) + o próprio build de export como gate de CI. Pode revelar código
  prerender-unsafe que o `standalone` tolerava.
- **Mundo fechado das rotas dinâmicas.** Só ids enumerados em `generateStaticParams`
  existem; deep-link/refresh a id fora do conjunto → 404 sem servidor pra socorrer.
  Mitigação: enumerar a partir dos dados canônicos (cobre tudo navegável) + 404
  amigável → home; manter o `generateStaticParams` **em sincronia** com as
  factories (se a seed canônica mudar, a enumeração tem que acompanhar).
- **`NEXT_PUBLIC_DEMO_MODE` é build-time.** Tem que estar presente no `npm run
  build` da demo — seleciona `output: "export"` e força o modo desde o boot. Prod
  segue `standalone`.
- **Cobertura é o que garante o fail-closed.** Qualquer GET admin não envelopado
  vira 404 na demo (tela vazia). A auditoria de `settings.ts`/`system.ts`/`files.ts`
  (§5.5) é o que fecha isso.
- **Não-regressão do Cenário 1 é gate.** Toda mudança em `gate.ts`,
  `PresentationToggle`, `auth.ts` precisa ser validada também **sem** a flag.
- **Downloads via `window.open`** não passam pelo mock por natureza (navegação do
  browser, não `fetch`) — por isso a decisão de ocultar/bloquear na demo.
- **Mutations não-envelopadas chamam o backend real.** Vale para o operador
  (`operator.ts`, §6 resíduo 1) e para qualquer mutation admin fora do mock. Num
  build **sem** backend, viram erro de rede. Onde a ação precisa "funcionar" na
  demo → envelopar + handler; onde não → bloqueio gracioso com toast. Decidir caso
  a caso ao fechar a cobertura.

## 10. Convenções do projeto a respeitar

- Variáveis/identificadores em **inglês**; texto visível em **PT-BR**
  (convenção do projeto).
- Imports de componentes sempre pelo barrel `@/components`.
- JSDoc `@module` em todo arquivo novo.
- `npx tsc --noEmit` limpo após cada mudança.
