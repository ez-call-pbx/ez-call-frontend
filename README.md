# EZCRM Frontend

Interface web do EZCRM em **Next.js 14** (App Router) — login, clientes (CRUD), edição de perfil, Design System e estrutura padronizada para novos módulos. Segue **padrões de componentes**, **rotas**, **serviços**, **hooks** e **separação de responsabilidades**.

## Referência para componentes e IA

- **[AGENTS.md](./AGENTS.md)** — Instruções centralizadas para IA e desenvolvedores: não alterar `src/components/ui/`, usar sempre componentes pai (Button, Dialog, Form, Form/Fields, Alert, etc.), referência Style Guide e Form Guide, estrutura de novos módulos.
- **[src/components/README.md](./src/components/README.md)** — Hierarquia de componentes (base vs. componentes pai) e onde importar cada um.
- **Regra Cursor:** `.cursor/rules/frontend-components.mdc` (na raiz do repositório) — aplicada automaticamente ao editar arquivos no frontend.

## Comandos

### Instalação

```bash
npm install
```

### Desenvolvimento

```bash
npm run dev
```

Abre em `http://localhost:3000`.

### Build e produção

```bash
npm run build
npm run start
```

### Lint

```bash
npm run lint
```

## Variáveis de ambiente

| Variável              | Descrição       | Padrão (dev)                |
| --------------------- | --------------- | --------------------------- |
| `NEXT_PUBLIC_API_URL` | URL base da API | `http://localhost:3001/api` |

Crie `.env.local` se precisar sobrescrever (ex.: API em outra porta).

## Estrutura de pastas

```
frontend/
├── src/
│   ├── app/                    # App Router (Next.js 14)
│   │   ├── layout.tsx          # Layout raiz (Theme, SWR, Toaster)
│   │   ├── globals.css
│   │   ├── not-found.tsx
│   │   ├── (auth)/             # Rotas públicas (grupo)
│   │   │   └── login/page.tsx
│   │   ├── (protected)/        # Rotas protegidas (requer login)
│   │   │   ├── layout.tsx      # Layout com sidebar + RequireAuth
│   │   │   ├── page.tsx        # Dashboard
│   │   │   ├── customers/      # Listagem e detalhe
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── settings/page.tsx
│   │   │   ├── style-guide/page.tsx
│   │   │   └── form-guide/page.tsx
│   │   └── api/                # API Routes (proxy/backend)
│   │       └── customers/      # GET, POST, PUT, DELETE clientes
│   │
│   ├── components/             # Componentes reutilizáveis
│   │   ├── Button.tsx, Card.tsx, Dialog.tsx, Layout.tsx, Sidebar.tsx
│   │   ├── Form/               # Formulários (Fields, hooks)
│   │   ├── ui/                 # Componentes base (Radix, shadcn-style)
│   │   └── modules/            # Módulos por domínio
│   │       ├── auth/           # Forgot password, request access
│   │       ├── common/         # Empty state, page header, page loading
│   │       ├── customers/      # customer-dialog, customer-form, customer-table
│   │       ├── profile/        # profile-dialog (Meu Perfil)
│   │       └── users/          # role-switcher-dialog
│   │
│   ├── hooks/                  # Hooks globais
│   │   ├── use-auth.ts         # Autenticação, currentUser, updateProfile
│   │   ├── use-customers.ts    # CRUD clientes (SWR + API)
│   │   ├── use-pagination.ts
│   │   ├── use-filters.ts
│   │   ├── use-toast.ts
│   │   └── usePermission.ts
│   │
│   ├── lib/                    # Utilitários e serviços de API
│   │   ├── api/
│   │   │   ├── base.ts         # ApiService, fetch com token
│   │   │   ├── config.ts       # API_CONFIG (BASE_URL, etc.)
│   │   │   ├── auth.ts         # login, logout, checkAuth, updateProfile
│   │   │   └── customers.ts    # CRUD clientes
│   │   ├── formatters.ts, masks.ts, toast.ts
│   │   └── utils/
│   │
│   ├── providers/              # Context providers
│   │   └── ThemeProvider.tsx   # Tema (light/dark/nexus)
│   │
│   ├── config/                 # Configurações da aplicação
│   │   ├── permissions.ts
│   │   └── onboardingSteps.ts
│   │
│   ├── views/                  # Páginas (um por rota principal)
│   │   ├── Login.tsx, Dashboard.tsx, Settings.tsx
│   │   ├── Customers.tsx, CustomerDetail.tsx
│   │   ├── StyleGuide.tsx, FormGuide.tsx
│   │   └── NotFound.tsx
│   │
│   ├── services/               # Serviços auxiliares (mock, analytics, etc.)
│   ├── types.ts
│   └── ...
│
├── .storybook/                 # Configuração do Storybook
│   ├── main.ts
│   ├── preview.ts
│   └── preview-head.html
├── mcp-server/                 # MCP Server (design system para IA)
│   ├── index.ts                # Entry point (4 tools via stdio)
│   ├── tools/                  # list-components, get-component, get-design-tokens, get-screenshot
│   └── data/                   # Gerado por build:mcp-data (gitignored)
├── scripts/                    # Scripts de build
│   ├── build-mcp-data.ts       # Extrai tokens + metadata
│   └── capture-screenshots.ts  # Captura screenshots via Playwright
├── components.json             # Config (ex.: shadcn)
├── package.json
├── tailwind.config.ts
└── README.md
```

## Rotas

| Rota              | Descrição            | Autenticação |
| ----------------- | -------------------- | ------------ |
| `/login`          | Login                | Pública      |
| `/`               | Dashboard            | Protegida    |
| `/customers`      | Listagem de clientes | Protegida    |
| `/customers/[id]` | Detalhe do cliente   | Protegida    |
| `/settings`       | Configurações        | Protegida    |
| `/style-guide`    | Design System        | Protegida    |
| `/form-guide`     | Guia de formulários  | Protegida    |

As rotas em `(protected)` usam o layout com sidebar e o componente `RequireAuth` para redirecionar ao login quando não houver token.

## Módulos (src/modules)

Cada domínio tem sua pasta em `src/modules/` com componentes e validações:

| Módulo        | Conteúdo                                                    |
| ------------- | ----------------------------------------------------------- |
| **auth**      | Diálogos de esqueci senha, solicitar acesso, validações     |
| **common**    | Empty state, page header, page loading                      |
| **customers** | Dialog de criar/editar, formulário, tabela, validação (Zod) |
| **profile**   | Dialog "Meu Perfil" (nome, tema, alterar senha), validação  |
| **users**     | Dialog de troca de role (admin)                             |

Padrão: um `*-dialog.tsx`, `*-form.tsx` ou `*-table.tsx` quando fizer sentido, mais `*-validation.ts` (schemas Zod) e `index.ts` para exports.

## Hooks

| Hook            | Uso                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `useAuth`       | `currentUser`, `login`, `logout`, `updateProfile`, `switchCompany`, `currentTenant`, `hasRole`, `isAdmin` |
| `useCustomers`  | Listagem, criar, editar, excluir clientes (SWR + API routes)                                              |
| `usePagination` | Controle de página e tamanho                                                                              |
| `useFilters`    | Filtros genéricos                                                                                         |
| `useToast`      | Notificações (toast)                                                                                      |
| `usePermission` | Verificação de permissões por rota/ação                                                                   |

## Serviços de API (lib/api)

- **base.ts** — Classe `ApiService` com `get`, `post`, `put`, `patch`, `delete`, token no header e tratamento de 401.
- **auth.ts** — `AuthApiService`: `login`, `logout`, `checkAuth`, `getProfile`, `updateProfile`, `switchCompany`.
- **customers.ts** — CRUD de clientes (chamadas ao backend ou às API routes do Next).

As páginas e hooks usam esses serviços (ou as API routes em `app/api/`) para não chamar o backend diretamente do cliente quando há proxy.

## Autenticação no frontend

1. **Login:** formulário em `/login` chama `useAuth().login(email, password)` → token salvo em `localStorage` (`nexus_token`).
2. **Rotas protegidas:** `RequireAuth` verifica token e `checkAuth`; se falhar, redireciona para `/login`.
3. **Perfil:** modal "Meu Perfil" usa `useAuth().updateProfile({ name, newPassword })` e sincroniza o formulário com `currentUser` ao abrir.

## Design System

### Storybook (catálogo interativo)

```bash
npm run storybook           # abre em http://localhost:6006
```

Documenta todos os 59 componentes do projeto com 254 stories interativas, controles de props, documentação automática e verificação de acessibilidade. Stories ficam em `src/stories/` (separadas dos componentes):

| Categoria | Stories | Conteúdo |
|---|---|---|
| UI Base | 29 | Componentes shadcn (primitivos Radix) |
| Components | 14 | Wrappers do app (Button, Card, Dialog, etc.) |
| Form Fields | 16 | Campos de formulário (Input, Select, Combobox, etc.) |
| Design Tokens | 2 | Cores, tipografia, spacing |

### MCP Server (design system para agentes IA)

Servidor MCP que expõe o catálogo de componentes, design tokens e screenshots para o Claude Code. Configurado em `.claude/settings.json`.

```bash
npm run build:mcp-data          # extrai tokens + metadata dos componentes
npm run build:mcp-screenshots   # captura screenshots de cada story via Playwright
```

Tools disponíveis: `list_components`, `get_component`, `get_design_tokens`, `get_screenshot`.

### Verificação de cobertura

```bash
npm run check:stories           # verifica quais componentes possuem story
```

Lê `design-system.config.json` para saber quais paths de componentes devem ter stories. Ao adicionar um novo path de componentes ao projeto, adicione-o neste arquivo.

Arquitetura:

```
src/app/globals.css (tokens CSS)
     ↓
scripts/build-mcp-data.ts → mcp-server/data/tokens.json + components.json
scripts/capture-screenshots.ts → mcp-server/data/screenshots/*.png
     ↓
mcp-server/index.ts (4 tools via stdio) → Claude Code
```

### Style Guide e Form Guide (rotas do app)

- **Style Guide:** rota `/style-guide` — cores, tipografia, botões, cards, etc.
- **Form Guide:** rota `/form-guide` — exemplos de campos e formulários.

## Padrões adotados

- **Componentes:** organização por domínio em `src/modules/`; componentes genéricos em `components/` e `components/ui/`.
- **Rotas:** grupos `(auth)` e `(protected)`; API routes em `app/api/` para proxy ou lógica server-side.
- **Serviços:** camada em `lib/api/` com classes por domínio (auth, customers).
- **Hooks:** lógica reutilizável (auth, listagens, paginação, filtros) em `hooks/`.
- **Comentários e estrutura:** nomes claros, pastas por responsabilidade, exports via `index.ts` nos módulos.

---

Backend deve estar rodando em `http://localhost:3001` (ou valor de `NEXT_PUBLIC_API_URL`). Para banco e Redis, use o `docker-compose` em `../services`. Ver [README geral](../README.md).
