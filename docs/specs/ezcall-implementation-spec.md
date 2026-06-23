# EzCall Frontend — Especificação de Implementação
# Bridging: Projeto Base (ezcrm) → Novo EzCall Frontend

> Gerado em 2026-05-07.
> **Fonte de verdade visual:** `ez-call-frontend` (cópia do projeto base ezcrm)
> **Fonte de verdade lógica:** `ez-call-front` (projeto atual em produção)
> **Objetivo:** novo frontend com visual/estrutura do base + lógica/campos/fluxos do atual

---

## 1. Premissa e Regra de Ouro

O novo `ez-call-frontend` é o projeto base (`ezcrm/versions/base/frontend`) copiado integralmente,
com as seguintes substituições cirúrgicas:

| O que vem do **projeto base** (fonte de verdade visual) | O que vem do **projeto atual** (fonte de verdade lógica) |
|---|---|
| Stack completa (Next.js 14, TypeScript, Tailwind, shadcn, Zod, SWR) | Todos os endpoints de API |
| Componentes UI: DataTable, Form, Dialog, Pagination, FilterDrawer | Todos os campos de formulário e suas validações |
| Layout, Sidebar, ActionBar, BulkActionsToolbar | Todas as colunas de tabela e seus renders |
| Sistema de toast (Sonner) | Todos os filtros e seus comportamentos |
| Hook genérico (useGenericData) | Regras de negócio (pausa LOGIN imutável, delete com checkbox, etc.) |
| Padrão de módulo: dialog + form + table + filters + validation | Módulos e menus (PABX, Call Center, Filas, Registros, Monitoramento, Operador) |
| Sistema de autenticação do base **substituído** | Sistema de autenticação do EzCall (cookie-based, dois perfis) |
| Storybook + MCP Server (mantidos) | WebSocket (Monitoramento + Painel Operador) |

**Regra absoluta:** Quando houver dúvida sobre _como_ exibir algo → projeto base.
Quando houver dúvida sobre _o quê_ exibir → projeto atual.

---

## 2. Stack do Novo Frontend

```
Framework:      Next.js 14 (App Router) — copiado do base
Linguagem:      TypeScript — copiado do base
UI:             Tailwind CSS + shadcn/ui + Radix UI — copiado do base
Formulários:    react-hook-form + Zod — copiado do base
Data fetching:  SWR — copiado do base (fetcher adaptado para cookie)
Toasts:         Sonner — copiado do base
WebSocket:      socket.io-client — mantido do base (usado no Monitoramento)
Gráficos:       recharts — copiado do base (substituir ApexCharts do atual)
Máscaras:       @maskito/react — copiado do base (substituir react-input-mask)
```

---

## 3. Autenticação — Substituição Completa

### 3.1 O que muda vs projeto base

O projeto base usa JWT em `localStorage` com `Authorization: Bearer <token>`.
O EzCall usa **cookie `EZCALL` HttpOnly** com `credentials: 'include'`.

A substituição acontece em **3 arquivos apenas**. Todo o resto do projeto base é mantido.

### 3.2 `src/lib/api/base.ts` — substituir

```typescript
// SUBSTITUIR a lógica de token por credentials: 'include'
// Remover: localStorage.getItem('app_token'), Authorization header
// Adicionar: credentials: 'include' em todas as requisições

class ApiService {
  protected async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${BASE_URL}${endpoint}`;
    const response = await fetch(url, {
      ...options,
      credentials: 'include',                    // ← substitui Bearer token
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',    // ← mantido do atual
        ...options.headers,
      },
    });

    if (response.status === 401) {
      // Redirect para login correto baseado no perfil ativo
      // (ver seção 3.4 sobre dois perfis)
      window.location.href = '/login';
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  }

  get<T>(endpoint: string) { return this.request<T>(endpoint); }
  post<T>(endpoint: string, body: unknown) { ... }
  put<T>(endpoint: string, body: unknown) { ... }
  delete<T>(endpoint: string) { ... }
}
```

### 3.3 `src/lib/swr.ts` — substituir fetcher

```typescript
// SUBSTITUIR o fetcher que adiciona Bearer token
// O SWR passa credentials via fetch nativo

export const swrFetcher = async (url: string) => {
  const res = await fetch(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });

  if (res.status === 401) {
    // detectar perfil ativo e redirecionar
    window.location.href = '/login';
    return;
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || `HTTP ${res.status}`);
  }

  return res.json();
};
```

### 3.4 `src/hooks/use-auth.ts` — substituir completamente

O hook de auth do base gerencia JWT + organizações + impersonation.
No EzCall, substituir por dois contextos de autenticação: **Admin** e **Agente**.

#### Auth Admin (`useAdminAuth`)

```typescript
// Endpoints:
// GET  /auth/check/        → verificar sessão (SWR polling)
// POST /auth/login/        → { username, password, remember }
// PUT  /auth/logout/       → encerrar sessão
// GET  /auth/profile/      → dados do usuário logado

interface AdminUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: 'ADMIN' | 'USER';
  modules: string[];        // ['pbx', 'callcenter'] — controla sidebar
  active: boolean;
}

interface AdminAuthContext {
  user: AdminUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: { username: string; password: string; remember: boolean }) => Promise<void>;
  logout: () => Promise<void>;
  mutate: () => void;
  // helpers
  hasModule: (module: string) => boolean;  // user.modules.includes(module)
  isAdmin: () => boolean;                  // role === 'ADMIN'
}
```

**SWR config:**
```typescript
// Verificação de sessão: polling 60s, revalidate on focus
useSWR('/auth/check/', swrFetcher, {
  refreshInterval: 60_000,
  revalidateOnFocus: true,
  dedupingInterval: 10_000,
});
```

**Logout:**
```typescript
// PUT /auth/logout/ → remove cookie server-side
// Client: nenhuma remoção de localStorage (não existe)
// Redirect: /login
```

#### Auth Agente (`useAgentAuth`)

```typescript
// Endpoints:
// GET  /painel-agentes/check/      → verificar sessão
// POST /painel-agentes/login/      → { username, password }
// PUT  /painel-agentes/logout/     → encerrar sessão
// GET  /painel-agentes/profile/    → dados do agente
// POST /painel-agentes/remove-dnd/ → remover DND

interface AgentUser {
  id: string;
  name: string;
  extension: string;
  project: { id: string; name: string };
  shift: 'INTEGRAL' | 'MANHA' | 'TARDE';
  entry_time: string;
  break1_time: string;
  lunch_time: string;
  break2_time: string;
  exit_time: string;
}

interface AgentAuthContext {
  user: AgentUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: { username: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  removeDND: () => Promise<void>;
  mutate: () => void;
}
```

### 3.5 `src/components/RequireAuth.tsx` — adaptar

```typescript
// Admin RequireAuth:
// - Se não autenticado → redirect /login
// - Se autenticado → renderiza children

// Agent RequireAuth:
// - Se não autenticado → redirect /operador/login
// - Se autenticado → renderiza children + verifica Page Lock / Event Lock

// Remover do base:
// - Lógica de must_change_password
// - Lógica de SA em / → /super-admin
// - Lógica de impersonation
```

---

## 4. Estrutura de Rotas

### 4.1 Mapeamento de rotas

```
src/app/
├── layout.tsx                          # Root: providers globais (Theme, SWR, Toaster)
├── not-found.tsx
│
├── (auth)/                             # Rotas públicas — sem RequireAuth
│   ├── login/page.tsx                  # Login admin
│   └── password-reset/[token]/page.tsx # Reset de senha
│
├── (protected)/                        # Rotas admin — RequireAuth (admin cookie)
│   ├── layout.tsx                      # Layout com AdminRequireAuth + AppLayout
│   ├── page.tsx                        # /dashboard → Dashboard Home
│   ├── users/page.tsx                  # /users → Listagem de usuários
│   ├── phone-list/page.tsx             # /phone-list → Lista telefônica
│   │
│   ├── pbx/
│   │   ├── page.tsx                    # /pbx → Dashboard PABX
│   │   ├── departamentos/page.tsx      # /pbx/departamentos
│   │   ├── ramais/page.tsx             # /pbx/ramais
│   │   └── relatorios/
│   │       ├── page.tsx                # /pbx/relatorios (home placeholder)
│   │       ├── analitico/page.tsx
│   │       └── sintetico/page.tsx
│   │
│   ├── call-center/
│   │   ├── page.tsx                    # /call-center → Dashboard CC
│   │   ├── projetos/page.tsx
│   │   ├── pausas/page.tsx
│   │   ├── operadores/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx           # Resumo do operador
│   │   └── relatorios/
│   │       ├── page.tsx
│   │       ├── analitico/page.tsx
│   │       ├── sintetico/page.tsx
│   │       ├── pausas/page.tsx
│   │       └── desbloqueios/page.tsx
│   │
│   ├── queues/
│   │   ├── page.tsx                    # /queues → Dashboard Filas
│   │   ├── filas/page.tsx
│   │   └── sla/page.tsx
│   │
│   ├── call-records/
│   │   ├── page.tsx                    # /call-records → Dashboard Registros
│   │   ├── incoming/page.tsx
│   │   ├── outgoing/page.tsx
│   │   └── internal/page.tsx
│   │
│   └── monitoring/
│       ├── page.tsx                    # /monitoring → Dashboard Monitoramento
│       ├── agents/page.tsx
│       ├── queues/page.tsx
│       ├── extensions/page.tsx
│       └── overview/page.tsx           # Apenas ADMIN
│
├── (agent)/                            # Rotas agente — RequireAuth (agente cookie)
│   ├── layout.tsx                      # Layout com AgentRequireAuth + AgentLayout
│   ├── operador/
│   │   ├── login/page.tsx              # Login agente
│   │   └── dashboard/page.tsx          # Painel do operador
│   └── logout/page.tsx
```

### 4.2 Grupos de layout

**`(auth)/layout.tsx`** — sem sidebar, sem auth check, visual simples (tela de login)

**`(protected)/layout.tsx`** — AdminRequireAuth + Layout completo com sidebar dos módulos admin

**`(agent)/layout.tsx`** — AgentRequireAuth + AgentLayout (navegação do agente, PauseSelector, PageLock/EventLock)

---

## 5. Adaptação dos Componentes Base

### 5.1 O que manter intacto do projeto base

Todos os componentes em `src/components/ui/` — **não tocar**.

Todos os componentes pai — manter com eventuais adições mínimas:
- `Button`, `Dialog`, `Card`, `Alert`
- `Form/` e todos os `Form/Fields/`
- `DataTable`, `Pagination`, `ActionBar`
- `BulkActionsToolbar`, `FilterDrawer`
- `Layout`, `Sidebar`, `RequireAuth`
- `Badge`, `Avatar`, `Tooltip`, `InputSearch`

### 5.2 `Layout.tsx` e `Sidebar.tsx` — adaptar navegação

A Sidebar do base renderiza um menu configurável via props/config.
No EzCall, a Sidebar Admin tem dois níveis:

**Nível 1 — Módulos** (LeftMenu atual):
```typescript
// Condicional por user.modules
const adminNavItems = [
  { label: 'Home', icon: Home, href: '/dashboard', always: true },
  { label: 'PABX', icon: Phone, href: '/pbx', subtitle: 'Gerenciamento', module: 'pbx' },
  { label: 'Call Center', icon: Headphones, href: '/call-center', subtitle: 'Gerenciamento', module: 'callcenter' },
  { label: 'Filas', icon: Network, href: '/queues', subtitle: 'Gerenciamento', always: true },
  { label: 'Registros', icon: ArrowLeftRight, href: '/call-records', subtitle: 'de Chamadas', always: true },
  { label: 'Monitoramento', icon: Monitor, href: '/monitoring', subtitle: 'Tempo real', always: true },
];

// Filtrado: item.always || hasModule(item.module)
```

**Nível 2 — Sub-menus** (por módulo ativo, exibidos na área de conteúdo como tabs/menu horizontal):
- O Layout atual do base já tem Header + conteúdo. Os sub-menus (PbxMenu, CallCenterMenu, etc.) serão renderizados como um componente de navegação interna (tabs horizontais) dentro de cada módulo — não na sidebar.

**UserMenu no base** mapeia para:
- "Meus dados" → UpdateModal com FormProfile (GET/PUT `/auth/profile/`)
- "Reload Core" → GET `/system/reload-core` (apenas ADMIN)
- "Sair" → logout()

### 5.3 `ActionBar.tsx` — manter intacto

Usado em todas as páginas de listagem. O EzCall atual tem "Adicionar Novo" + filtros no topo — exatamente o padrão do base.

### 5.4 `FilterDrawer.tsx` — manter intacto

Substitui o painel inline de filtros do atual. Todos os filtros (SearchFilter, DatesBetweenFilter, SelectFilter, QueuesFilter) viram campos dentro do FilterDrawer.

### 5.5 `DataTable.tsx` — manter intacto

O padrão compound (DataTable.Root, Header, Body, Row, Cell) substitui o DataTable atual.
Seleção em massa mantida — usada no módulo de Monitoramento para ações de supervisor.

---

## 6. Sistema de API — `src/lib/api/`

### 6.1 Padrão de ApiService

Cada módulo do EzCall ganha sua própria classe que estende `ApiService`.
O `BASE_URL` aponta para `NEXT_PUBLIC_BACKEND_URL` (ex: `http://localhost:88/ezcall/api`).

```typescript
// src/lib/api/base.ts — adaptado para cookie (ver seção 3.2)

// src/environments.ts
export const BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:88/ezcall/api';
export const WS_SERVER_URL = process.env.NEXT_PUBLIC_SERVER_WS_URL || 'ws://localhost:88/ezcall/ws/ez-call-server-ws';
export const WS_AGENT_URL = process.env.NEXT_PUBLIC_AGENT_WS_URL || 'ws://localhost:88/ezcall/ws/ez-call-agent-ws';
```

### 6.2 Classes de API por módulo

```
src/lib/api/
├── base.ts                   # ApiService base (adaptado para cookie)
├── auth.ts                   # AdminAuthApiService
├── agent-auth.ts             # AgentAuthApiService  ← NOVO
├── pbx.ts                    # PbxApiService
├── call-center.ts            # CallCenterApiService
├── queues.ts                 # QueuesApiService
├── call-records.ts           # CallRecordsApiService
├── monitoring.ts             # MonitoringApiService
├── users.ts                  # UsersApiService
├── phone-list.ts             # PhoneListApiService
├── files.ts                  # FilesApiService (áudio)
└── system.ts                 # SystemApiService
```

**Exemplo — `src/lib/api/pbx.ts`:**
```typescript
export class PbxApiService extends ApiService {
  // Departments
  async listDepartments(params: string) { return this.get(`/pbx/departments/?${params}`); }
  async getDepartment(id: string) { return this.get(`/pbx/departments/${id}`); }
  async createDepartment(data: unknown) { return this.post('/pbx/departments/', data); }
  async updateDepartment(id: string, data: unknown) { return this.put(`/pbx/departments/${id}`, data); }
  async deleteDepartment(id: string) { return this.delete(`/pbx/departments/${id}`); }
  async listDepartmentsFlat() { return this.get('/pbx/departments/list'); }

  // Extensions
  async listExtensions(params: string) { return this.get(`/pbx/extensions/?${params}`); }
  async getExtension(ext: string) { return this.get(`/pbx/extensions/${ext}`); }
  async createExtension(data: unknown) { return this.post('/pbx/extensions/', data); }
  async updateExtension(ext: string, data: unknown) { return this.put(`/pbx/extensions/${ext}`, data); }
  async deleteExtension(ext: string) { return this.delete(`/pbx/extensions/${ext}`); }

  // Reports
  async getAnalytic(params: string) { return this.get(`/pbx/reports/historic/analytic/?${params}`); }
  async getSynthetic(params: string) { return this.get(`/pbx/reports/historic/synthetic/?${params}`); }

  // Dashboard
  async getDashboard() { return this.get('/dashboards/pbx/'); }
}

export const pbxApi = new PbxApiService();
```

---

## 7. Sistema de Hooks — `src/hooks/`

### 7.1 Hooks genéricos (mantidos do base)

```
use-generic.ts          — listagem com filtros/sorts/paginação/SWR
use-generic-cache.ts    — helpers de cache (invalidateAll, updateItem)
use-pagination.ts       — paginação
use-filters.ts          — filtros
use-url-filters.ts      — sincronização URL ↔ filtros
use-toast.ts            — toast helpers
```

### 7.2 Hooks por módulo (novos)

```
src/hooks/
├── use-admin-auth.ts         # Auth admin (substitui use-auth.ts do base)
├── use-agent-auth.ts         # Auth agente  ← NOVO
├── use-pbx.ts
├── use-call-center.ts
├── use-queues.ts
├── use-call-records.ts
├── use-monitoring.ts         # WebSocket + REST
├── use-operator.ts           # Painel do agente (WebSocket + REST)
├── use-users.ts
└── use-phone-list.ts
```

**Padrão de hook por módulo** (igual ao base, ex: `use-pbx.ts`):

```typescript
// Actions (mutations)
export function usePbxDepartmentActions() {
  const createAction = async (data: CreateDepartmentDto) => {
    const result = await pbxApi.createDepartment(data);
    await invalidateAllForPrefix('pbx-departments');
    return result;
  };
  const updateAction = async (id: string, data: UpdateDepartmentDto) => { ... };
  const deleteAction = async (id: string) => { ... };
  const useDepartment = (id: string | null) => useSWR(id ? `/pbx/departments/${id}` : null, swrFetcher);

  return { createAction, updateAction, deleteAction, useDepartment };
}

// Listagem
export function usePbxDepartmentsList() {
  return useGenericData<Department>({
    fetcher: (params) => pbxApi.listDepartments(params),
    cacheKeyPrefix: 'pbx-departments',
    defaultSortBy: 'name',
    defaultSortOrder: 'ASC',
  });
}

// Hook unificado
export function usePbxDepartments() {
  return {
    ...usePbxDepartmentsList(),
    ...usePbxDepartmentActions(),
  };
}
```

### 7.3 `use-monitoring.ts` — WebSocket

```typescript
// Conecta ao WebSocket do servidor via socket.io-client ou WebSocket nativo
// Recebe eventos: initialize, extensions-status, extensions-calls, agent-event-*, etc.
// Expõe estado derivado: agentsState, queuesState, extensionsState
// Expõe ações: unpauseAgent, logoutAgent, hangupCall, unlockAgent, toggleDND

export function useMonitoring() {
  const [agentsState, setAgentsState] = useState<AgentsState>({});
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected'>('disconnected');

  useEffect(() => {
    const ws = new WebSocket(`${WS_SERVER_URL}/monitoring-panel`);
    ws.onmessage = (event) => {
      const { subject, content } = JSON.parse(event.data);
      // dispatcher baseado em subject
    };
    return () => ws.close();
  }, []);

  // Ações de supervisor
  const unpauseAgent = (agentId: string) => monitoringApi.unpause({ agent_id: agentId });
  const logoutAgent = (agentId: string) => monitoringApi.logout({ agent_id: agentId });
  const hangupCall = (channel: string) => monitoringApi.hangup({ channel });
  const unlockAgent = (agentId: string, reason: string) => monitoringApi.unlock({ agent_id: agentId, reason });

  return { agentsState, queuesState, extensionsState, connectionStatus,
           unpauseAgent, logoutAgent, hangupCall, unlockAgent };
}
```

---

## 8. Sistema de Tipos — `src/types/`

```
src/types/
├── auth.ts               # AdminUser, AdminLoginRequest, AgentUser, AgentLoginRequest
├── pbx.ts                # Department, Extension, PbxDashboard
├── call-center.ts        # Project, Pause, Agent, CallCenterDashboard
├── queues.ts             # Queue, QueueMember, SlaReport
├── call-records.ts       # CallRecord (incoming/outgoing/internal)
├── monitoring.ts         # AgentStatus, ExtensionStatus, QueueStatus, WsEvents
├── operator.ts           # OperatorDashboard, LastCall, LastEvent
├── reports.ts            # AnalyticReport, SyntheticReport, PauseReport, UnlockReport
├── user.ts               # AdminSystemUser
├── phone-list.ts         # PhoneContact
└── common.ts             # PaginationState, SortOrder, ApiResponse
```

**Exemplos de tipos críticos:**

```typescript
// types/auth.ts
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: 'ADMIN' | 'USER';
  modules: string[];
  active: boolean;
}

export interface AgentUser {
  id: string;
  name: string;
  extension: string;
  project: { id: string; name: string };
  project_id: string;
  shift: 'INTEGRAL' | 'MANHA' | 'TARDE';
  entry_time: string;
  break1_time: string;
  lunch_time: string;
  break2_time: string;
  exit_time: string;
}

// types/monitoring.ts
export type ExtensionStatusCode = '0' | '1' | '2' | '3' | '4' | '5' | '6';

export type AgentStatusAlias =
  | 'offline' | 'disponivel' | 'indisponivel' | 'ocupado'
  | 'originando' | 'recebendo' | 'emuso' | 'ocioso'
  | 'pausa_produtiva' | 'pausa_improdutiva';

export interface AgentEventStatus {
  extension: string;
  name: string;
  status: 'ABERTO' | 'LATE' | 'LOCKED';
  eventTime: number;
  eventLate: number;
  eventLimit: number;
  delay: number;
  start: string;
  isLogin: boolean;
}

export interface MonitoringWsMessage {
  subject: WsSubject;
  content: unknown;
}

export type WsSubject =
  | 'initialize' | 'extensions-dnd' | 'extensions-status'
  | 'extensions-calls' | 'agents-idle' | 'agent-login'
  | 'agent-logout' | 'agent-event-added' | 'agent-event-update'
  | 'agent-event-removed' | 'unlock-request' | 'device-state-change'
  | 'error';

// types/call-records.ts
export interface CallRecord {
  linkedid: string;
  uniqueid: string;
  calldate: string;
  extension: string;
  name: string;
  dst: string;
  duration: number;
  billsec: number;
  disposition: 'ANSWERED' | 'NO ANSWER' | 'BUSY' | 'FAILED';
  queue_id?: string;
  queue_name?: string;
  type?: 'INCOMING' | 'OUTGOING';
}
```

---

## 9. Módulos — Estrutura Completa

Cada módulo segue **exatamente** o padrão do projeto base:

```
src/modules/<nome>/
├── <nome>-dialog.tsx       # Modal criar/editar (usa Dialog do base)
├── <nome>-form.tsx         # Formulário (usa Form + Fields do base)
├── <nome>-table.tsx        # Tabela (usa DataTable do base)
├── <nome>-filters.tsx      # Filtros (usa FilterDrawer do base)
├── <nome>-validation.ts    # Schemas Zod
├── <nome>-payload.ts       # Transformação create/update (se necessário)
└── index.ts                # Exports públicos
```

### 9.1 Módulo PABX

```
src/modules/pbx/
├── departments/
│   ├── department-dialog.tsx
│   ├── department-form.tsx
│   ├── department-table.tsx
│   ├── department-filters.tsx
│   ├── department-validation.ts
│   └── index.ts
├── extensions/
│   ├── extension-dialog.tsx
│   ├── extension-form.tsx
│   ├── extension-table.tsx
│   ├── extension-filters.tsx
│   ├── extension-validation.ts
│   └── index.ts
├── reports/
│   ├── pbx-analytic-table.tsx
│   ├── pbx-synthetic-table.tsx
│   └── index.ts
├── dashboard/
│   ├── pbx-dashboard.tsx
│   ├── pbx-call-chart.tsx
│   ├── pbx-department-overview.tsx
│   └── index.ts
└── index.ts
```

**`department-validation.ts`:**
```typescript
export const departmentSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  active: z.boolean().default(false),
});

export const createDepartmentSchema = departmentSchema;
export const updateDepartmentSchema = departmentSchema;
export type DepartmentFormValues = z.infer<typeof departmentSchema>;
```

**`department-form.tsx`:**
```typescript
export const DepartmentForm = memo(function DepartmentForm({
  mode = 'create',
  defaultValues,
  onSubmit,
  onCancel,
  isLoading,
}: DepartmentFormProps) {
  const schema = mode === 'create' ? createDepartmentSchema : updateDepartmentSchema;

  return (
    <Form schema={schema} defaultValues={defaultValues} onSubmit={onSubmit} onCancel={onCancel} isLoading={isLoading}>
      <Input name="name" label="Nome do departamento" placeholder="Nome do departamento" required />
      <Switch name="active" label="Ativo" />
    </Form>
  );
});
```

**`department-table.tsx`:**
```typescript
export function DepartmentTable({ departments, onEdit, onDelete, currentSort, onSort }) {
  return (
    <DataTable.Root>
      <DataTable.Header>
        <DataTable.HeaderRow>
          <DataTable.HeaderCell sortable sortKey="name" currentSort={currentSort} onSort={onSort}>
            Nome
          </DataTable.HeaderCell>
          <DataTable.HeaderCell>Status</DataTable.HeaderCell>
          <DataTable.HeaderCell align="right">Ações</DataTable.HeaderCell>
        </DataTable.HeaderRow>
      </DataTable.Header>
      <DataTable.Body>
        {departments.map(dept => (
          <DataTable.Row key={dept.id}>
            <DataTable.Cell>{dept.name}</DataTable.Cell>
            <DataTable.Cell>
              <Badge variant={dept.active ? 'success' : 'muted'}>
                {dept.active ? 'Ativo' : 'Inativo'}
              </Badge>
            </DataTable.Cell>
            <DataTable.Cell align="right">
              <DropdownMenu>
                <MenuItem onClick={() => onEdit(dept)}>Editar</MenuItem>
                <MenuItem variant="destructive" onClick={() => onDelete(dept)}>Excluir</MenuItem>
              </DropdownMenu>
            </DataTable.Cell>
          </DataTable.Row>
        ))}
      </DataTable.Body>
    </DataTable.Root>
  );
}
```

**`department-dialog.tsx`:**
```typescript
export function DepartmentDialog({ open, departmentId, onOpenChange }) {
  const { useDepartment, createAction, updateAction } = usePbxDepartments();
  const { data: department, isLoading } = useDepartment(departmentId ?? null);
  const isEditing = !!departmentId;

  const handleSubmit = async (data: DepartmentFormValues) => {
    try {
      if (isEditing) {
        await updateAction(departmentId, data);
        toastSuccess('Departamento atualizado!');
      } else {
        await createAction(data);
        toastSuccess('Departamento criado!');
      }
      onOpenChange(false);
    } catch (error) {
      toastError(error instanceof Error ? error.message : 'Erro ao salvar');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar Departamento' : 'Novo Departamento'}
    >
      {isLoading ? <Skeleton /> : (
        <DepartmentForm
          mode={isEditing ? 'update' : 'create'}
          defaultValues={department}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}
```

### 9.2 Módulo Call Center

```
src/modules/call-center/
├── projects/
│   ├── project-dialog.tsx
│   ├── project-form.tsx        # Campo multi-select de pausas
│   ├── project-table.tsx
│   ├── project-filters.tsx
│   ├── project-validation.ts
│   └── index.ts
├── pauses/
│   ├── pause-dialog.tsx
│   ├── pause-form.tsx          # Campos: nome, tipo, limite, tolerância, projetos
│   ├── pause-table.tsx         # Linha LOGIN com delete desabilitado
│   ├── pause-filters.tsx
│   ├── pause-validation.ts
│   └── index.ts
├── agents/
│   ├── agent-dialog.tsx
│   ├── agent-form.tsx          # 4 seções: básico, auth, turno/horários, contato
│   ├── agent-table.tsx
│   ├── agent-filters.tsx
│   ├── agent-validation.ts
│   └── index.ts
├── operator-summary/           # /call-center/operadores/[id]
│   ├── summary-header.tsx
│   ├── summary-metrics.tsx
│   ├── summary-charts.tsx
│   ├── summary-events-table.tsx
│   └── index.ts
├── reports/
│   ├── cc-analytic-table.tsx
│   ├── cc-synthetic-table.tsx
│   ├── cc-pauses-table.tsx
│   ├── cc-unlocks-table.tsx
│   ├── unlock-detail-view.tsx  # ViewModal com grid de cards
│   └── index.ts
├── dashboard/
│   ├── cc-dashboard.tsx
│   ├── cc-call-chart.tsx
│   ├── cc-project-overview.tsx
│   └── index.ts
└── index.ts
```

**Campos críticos — `pause-form.tsx`:**
```typescript
// Regra especial: se isLogin === true, todos os campos ficam disabled
const isLogin = defaultValues?.name === 'LOGIN';

<Form schema={schema} defaultValues={defaultValues} onSubmit={onSubmit}>
  <Input name="name" label="Nome da Pausa" required disabled={isLogin} />
  <Input name="description" label="Descrição" required disabled={isLogin} />
  <Select
    name="type"
    label="Tipo"
    required
    disabled={isLogin}
    options={[
      { value: 'PRODUTIVO', label: 'Produtivo' },
      { value: 'IMPRODUTIVO', label: 'Improdutivo' },
    ]}
  />
  <NumberInput name="limit" label="Limite (em minutos)" required min={1} max={720} />
  <NumberInput name="tolerance" label="Tolerância (em minutos)" required min={1} max={11} />
  <Switch name="active" label="Ativo" disabled={isLogin} />
  <ComboboxMultiple
    name="projects"
    label="Projetos"
    options={projectOptions}  // via SWR /callcenter/projects/list
  />
</Form>
```

**`agent-form.tsx` — 4 seções:**
```typescript
<Form schema={agentSchema} defaultValues={defaultValues} onSubmit={onSubmit}>

  {/* Seção 1 — Dados Básicos */}
  <FormSection title="Dados Básicos">
    <Input name="extension" label="Ramal" required readOnly={isEditing} type="number" />
    <Input name="name" label="Nome" required />
    <Input name="account_code" label="Account Code" required />
    <Select name="project_id" label="Projeto" required options={projectOptions} />
    <Switch name="active" label="Ativo" />
  </FormSection>

  {/* Seção 2 — Autenticação */}
  <FormSection title="Autenticação e Permissões">
    <MaskedInput type="cpf" name="agent_login" label="CPF" required />
    <Input name="agent_password" label="Senha do Operador" type="password" required={!isEditing} />
    <Select name="login_hour_active" label="Login fora do horário" required
      options={[{ value: '1', label: 'Sim' }, { value: '0', label: 'Não' }]} />
    <Select name="login_lock_active" label="Bloquear Login Atrasado" required
      options={[{ value: '1', label: 'Sim' }, { value: '0', label: 'Não' }]} />
  </FormSection>

  {/* Seção 3 — Turno e Horários */}
  <FormSection title="Turno e Horários">
    <Select name="shift" label="Turno" required
      options={[
        { value: 'INTEGRAL', label: 'Integral' },
        { value: 'MANHA', label: 'Manhã' },
        { value: 'TARDE', label: 'Tarde' },
      ]} />
    <TimePicker name="entry_time" label="Hora de Entrada" required />
    <TimePicker name="break1_time" label="Hora Pausa 1" required />
    <TimePicker name="lunch_time" label="Hora Almoço" required />
    <TimePicker name="break2_time" label="Hora Pausa 2" required />
    <TimePicker name="exit_time" label="Hora Saída" required />
  </FormSection>

  {/* Seção 4 — Contato */}
  <FormSection title="Contato e Observações">
    <MaskedInput type="phone" name="phone1" label="Telefone 1" />
    <MaskedInput type="phone" name="phone2" label="Telefone 2" />
    <Input name="email" label="Email" type="email" />
    <TextArea name="observation" label="Observações" />
  </FormSection>

</Form>
```

### 9.3 Módulo Filas

```
src/modules/queues/
├── queue-members-dialog.tsx    # Modal de membros (read-only, sem criação)
├── queue-table.tsx             # Listagem de filas
├── sla/
│   ├── sla-table.tsx           # Tabela com 18 colunas + colspan 2 níveis
│   ├── sla-filters.tsx         # DatesBetween + QueuesFilter (multi-select max 5)
│   └── index.ts
├── dashboard/
│   ├── queues-dashboard.tsx
│   ├── queues-call-chart.tsx
│   ├── queues-stacked-chart.tsx
│   └── index.ts
└── index.ts
```

**Atenção — `sla-table.tsx`:** Possui 2 níveis de header (colspan). O DataTable do base suporta isso via prop `colSpan` no `DataTable.HeaderCell`. Verificar e implementar conforme o base.

### 9.4 Módulo Registros de Chamadas

```
src/modules/call-records/
├── call-record-table.tsx       # Tabela base (usada por incoming/outgoing/internal)
├── audio-player.tsx            # Player draggable (AudioComponent adaptado)
├── audio-play-button.tsx       # Botão play com loading
├── audio-download-button.tsx   # Botão download
├── dashboard/
│   ├── records-dashboard.tsx
│   ├── records-call-chart.tsx
│   ├── records-overview-chart.tsx
│   └── index.ts
└── index.ts
```

**`audio-player.tsx`** — O player draggable é um componente custom sem equivalente no base. Mantê-lo exatamente como no atual, apenas migrando para TypeScript e adaptando o visual para usar tokens do base (cores, border-radius, etc.).

```typescript
interface AudioPlayerProps {
  fileId: string;
  title?: string;
  onClose: () => void;
}

// Estados internos: isPlaying, currentTime, duration, volume (0.75), muted, playbackRate (1 | 1.5 | 2)
// Draggable via react-draggable (já no base como dependência)
// API: GET BACKEND_URL/files/load-record/{fileId}
// Reprodução automática ao carregar
```

### 9.5 Módulo Monitoramento

```
src/modules/monitoring/
├── dashboard/
│   ├── monitoring-dashboard.tsx    # WebSocket /monitoring-dashboard
│   ├── project-box.tsx
│   ├── department-box.tsx
│   ├── event-chart.tsx
│   └── index.ts
├── agents/
│   ├── agents-panel.tsx            # WebSocket /monitoring-panel
│   ├── agent-row.tsx               # Linha na tabela de agentes
│   ├── agent-sidebar.tsx           # Sidebar com AgentProfile
│   ├── agent-filters.tsx           # Filtros: nome, turno, projeto, status, ociosos, deslogados
│   ├── supervisor-actions.tsx      # Botões: unpause, logout, hangup, unlock, listen
│   ├── unlock-modal.tsx            # Modal com campo "Motivo" (min 20 chars)
│   └── index.ts
├── queues/
│   ├── queues-panel.tsx            # WebSocket /queues
│   ├── inbound-queue-panel.tsx     # Card de fila com membros + chamadas em espera
│   ├── members-table.tsx
│   ├── waiting-calls-table.tsx
│   └── index.ts
├── extensions/
│   ├── extensions-panel.tsx
│   ├── extension-card.tsx          # Card com status, tempo, número
│   └── index.ts
└── index.ts
```

**Status de agente com cores** — constante tipada:
```typescript
// src/modules/monitoring/constants.ts
export const AGENT_STATUS_CONFIG: Record<AgentStatusAlias, {
  label: string;
  badgeVariant: 'success' | 'warning' | 'destructive' | 'muted' | string;
  color: string;
  bg: string;
}> = {
  disponivel:         { label: 'Disponível',         badgeVariant: 'success',     color: 'text-green-800',  bg: 'bg-green-100' },
  emuso:              { label: 'Em Ligação',          badgeVariant: 'destructive', color: 'text-red-800',    bg: 'bg-red-100' },
  pausa_produtiva:    { label: 'Pausa Produtiva',     badgeVariant: 'success',     color: 'text-green-700',  bg: 'bg-green-50' },
  pausa_improdutiva:  { label: 'Pausa Improdutiva',   badgeVariant: 'warning',     color: 'text-amber-800',  bg: 'bg-amber-100' },
  ocioso:             { label: 'Ocioso',              badgeVariant: 'warning',     color: 'text-yellow-800', bg: 'bg-yellow-100' },
  originando:         { label: 'Discando',            badgeVariant: 'secondary',   color: 'text-purple-800', bg: 'bg-purple-100' },
  recebendo:          { label: 'Recebendo',           badgeVariant: 'secondary',   color: 'text-blue-800',   bg: 'bg-blue-100' },
  ocupado:            { label: 'Ocupado',             badgeVariant: 'warning',     color: 'text-orange-800', bg: 'bg-orange-100' },
  offline:            { label: 'Offline',             badgeVariant: 'muted',       color: 'text-gray-800',   bg: 'bg-gray-100' },
  indisponivel:       { label: 'Indisponível',        badgeVariant: 'muted',       color: 'text-gray-600',   bg: 'bg-gray-50' },
};
```

### 9.6 Módulo Painel do Operador

```
src/modules/operator/
├── operator-dashboard.tsx      # Dashboard principal do agente
├── last-calls.tsx              # 4 cards + gráfico + dialog de detalhe
├── last-events.tsx             # 3 cards + dialog de detalhe + filtros checkbox
├── schedule-display.tsx        # Horários do dia com destaque do próximo
├── work-journey-chart.tsx      # Heatmap de jornada
├── phone-list-dialog.tsx       # Modal de lista telefônica
├── pause-selector.tsx          # Seletor de pausas (no layout do agente)
├── page-lock-modal.tsx         # Bloqueio de tela — login
├── event-lock-modal.tsx        # Bloqueio de tela — pausa (2 abas)
└── index.ts
```

---

## 10. Views (Smart Components)

```
src/views/
├── Login.tsx                   # Login admin
├── AgentLogin.tsx              # Login agente  ← NOVO
├── Dashboard.tsx               # Home admin
├── Pbx.tsx                     # Dashboard PABX
├── PbxDepartamentos.tsx        # Listagem de departamentos
├── PbxRamais.tsx               # Listagem de ramais
├── PbxRelatorioAnalitico.tsx
├── PbxRelatorioSintetico.tsx
├── CallCenter.tsx              # Dashboard CC
├── CallCenterProjetos.tsx
├── CallCenterPausas.tsx
├── CallCenterOperadores.tsx
├── CallCenterOperadorResumo.tsx
├── CallCenterRelatorioAnalitico.tsx
├── CallCenterRelatorioSintetico.tsx
├── CallCenterRelatorioPausas.tsx
├── CallCenterRelatorioDesbloqueios.tsx
├── Queues.tsx                  # Dashboard Filas
├── QueuesFilas.tsx
├── QueuesSla.tsx
├── CallRecords.tsx             # Dashboard Registros
├── CallRecordsIncoming.tsx
├── CallRecordsOutgoing.tsx
├── CallRecordsInternal.tsx
├── Monitoring.tsx              # Dashboard Monitoramento
├── MonitoringAgents.tsx
├── MonitoringQueues.tsx
├── MonitoringExtensions.tsx
├── MonitoringOverview.tsx
├── OperatorDashboard.tsx
├── Users.tsx
├── PhoneList.tsx
└── NotFound.tsx
```

**Padrão de view de listagem** (ex: `PbxDepartamentos.tsx`):

```typescript
export default function PbxDepartamentos() {
  const {
    data, isLoading, pagination, goToPage,
    filters, activeFiltersCount, applyFilters, clearFilters,
    sorts, applySort,
    createAction, updateAction, deleteAction, useDepartment,
  } = usePbxDepartments();

  const items = useMemo(() => data || [], [data]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleEdit = (dept: Department) => {
    setEditingId(dept.id);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    try {
      await deleteAction(deletingId!);
      toastSuccess('Departamento excluído!');
      setDeletingId(null);
    } catch (e) {
      toastError(e instanceof Error ? e.message : 'Erro');
    }
  };

  return (
    <Layout
      title="Departamentos"
      actions={
        <ActionBar>
          <Button onClick={() => { setEditingId(null); setDialogOpen(true); }}>
            Adicionar Novo
          </Button>
          <DepartmentFilters
            filters={filters}
            activeCount={activeFiltersCount}
            onApply={applyFilters}
            onClear={clearFilters}
          />
        </ActionBar>
      }
      // subNav com tabs do módulo PABX
      subNav={<PbxSubNav />}
    >
      <DepartmentTable
        departments={items}
        isLoading={isLoading}
        currentSort={sorts}
        onSort={applySort}
        onEdit={handleEdit}
        onDelete={(dept) => setDeletingId(dept.id)}
      />
      <Pagination pagination={pagination} onPageChange={goToPage} />

      <DepartmentDialog
        open={dialogOpen}
        departmentId={editingId}
        onOpenChange={setDialogOpen}
      />

      <Confirm
        open={!!deletingId}
        title="Confirmar exclusão"
        message="Quer mesmo excluir este departamento? Essa ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleDelete}
        onCancel={() => setDeletingId(null)}
      />
    </Layout>
  );
}
```

**Nota sobre DeleteModal:** O atual tem um checkbox de conformidade antes de deletar. Isso deve ser implementado como um `Confirm` customizado com checkbox — ou um `Confirm` que aceita um `requireCheckbox` prop. Preservar esse comportamento.

---

## 11. Navegação por Sub-módulo

O projeto base tem um menu lateral (Sidebar) para navegação top-level.
O EzCall tem menus horizontais por módulo (PbxMenu, CallCenterMenu, etc.).

**Solução:** Cada grupo de rotas de módulo tem um componente `<ModuloSubNav>` renderizado via prop `subNav` no Layout — ou diretamente na view, dependendo do Layout. O `subNav` é uma navegação horizontal com tabs estilo `border-b` (já existe no base como pattern de tabs).

```typescript
// src/components/SubNav.tsx — novo componente
// Renderiza tabs horizontais com links do módulo

// Uso:
<PbxSubNav /> → links: Home, Departamentos, Ramais, Relatórios (dropdown)
<CallCenterSubNav /> → links: Home, Projetos, Pausas, Operadores, Relatórios (dropdown)
<QueuesSubNav /> → links: Home, Filas, SLA
<CallRecordsSubNav /> → links: Home, Originadas, Recebidas, Internas
<MonitoringSubNav /> → links: Dashboard, Agentes, Filas, Ramais, Overview (se ADMIN)
```

---

## 12. Formulários — Regras de Campo Específicas do EzCall

### 12.1 Campos com comportamento especial

| Campo | Módulo | Regra |
|-------|--------|-------|
| `extension` em Ramais | PABX | `readOnly` em edição; ID do recurso é a `extension`, não `id` |
| `extension` em Operadores | Call Center | `readOnly` em edição |
| `name = 'LOGIN'` em Pausas | Call Center | Todos os campos `disabled`, botão Excluir desabilitado |
| `agent_login` (CPF) | Call Center | Máscara CPF via `MaskedInput type="cpf"` |
| `phone1`, `phone2` | Ramais, Operadores | Máscara telefone via `MaskedInput type="phone"` |
| `entry_time`, `break1_time`, etc. | Operadores | `TimePicker` |
| `department_id` | Ramais | Select populado via SWR `/pbx/departments/list` |
| `project_id` | Operadores | Select populado via SWR `/callcenter/projects/list` |
| `pauses` | Projetos | `ComboboxMultiple` via SWR `/callcenter/pauses/list` |
| `projects` | Pausas | `ComboboxMultiple` via SWR `/callcenter/projects/list` |
| `login_hour_active`, `login_lock_active` | Operadores | Select: `'1'` / `'0'` (string) |
| `shift` | Operadores | Select: INTEGRAL / MANHA / TARDE |
| `type` em Pausas | Call Center | Select: PRODUTIVO / IMPRODUTIVO |
| `active` (toggle) | Todos os CRUDs | `Switch` — converte boolean do server para o estado do toggle |
| Motivo no desbloqueio | Monitoramento | `TextArea` com `minLength: 20` validado por Zod |

### 12.2 Zod schemas com validações do atual

```typescript
// extension-validation.ts
export const extensionSchema = z.object({
  extension: z.string()
    .min(4).max(20)
    .regex(/^[_A-Za-z0-9]{1,}$/, 'Apenas letras, números e underline'),
  name: z.string().min(4).max(50),
  password: z.string().min(4).max(255)
    .regex(/^[_A-Za-z0-9]{1,}$/).optional(),
  account_code: z.string().min(2).max(255)
    .regex(/^[_A-Za-z0-9]{1,}$/),
  department_id: z.string().min(1, 'Departamento é obrigatório'),
  phone1: z.string().optional(),
  phone2: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  skype: z.string().min(4).max(150).optional().or(z.literal('')),
});

// Para create: password obrigatória
export const createExtensionSchema = extensionSchema.extend({
  password: z.string().min(4).max(255).regex(/^[_A-Za-z0-9]{1,}$/),
});

// Para update: password opcional
export const updateExtensionSchema = extensionSchema;
```

### 12.3 Payload transformations

```typescript
// extension-payload.ts
export function toCreateExtensionPayload(data: CreateExtensionFormValues) {
  return {
    extension: data.extension,
    name: data.name,
    password: data.password,
    account_code: data.account_code,
    department_id: data.department_id,
    phone1: data.phone1 || null,
    phone2: data.phone2 || null,
    email: data.email || null,
    skype: data.skype || null,
  };
}

// pause-payload.ts
export function toCreatePausePayload(data: PauseFormValues) {
  return {
    ...data,
    active: data.active ? true : false,
    projects: data.projects || [],  // array de IDs
  };
}

// agent-payload.ts
export function toCreateAgentPayload(data: AgentFormValues) {
  return {
    ...data,
    login_hour_active: data.login_hour_active === '1',  // string → boolean
    login_lock_active: data.login_lock_active === '1',
    projects: data.projects || [],
  };
}
```

---

## 13. Filtros — Mapeamento para FilterDrawer

Todos os filtros do atual que eram inline passam a viver dentro do `FilterDrawer` do base.

### 13.1 Filtros por módulo

| Módulo / Página | Filtros dentro do FilterDrawer |
|---|---|
| Departamentos | SearchFilter |
| Ramais | SearchFilter |
| Projetos | SearchFilter |
| Pausas | SearchFilter |
| Operadores | SearchFilter |
| Rel. Analítico (PABX/CC) | DatesBetweenFilter + SearchFilter |
| Rel. Sintético (PABX/CC) | DatesBetweenFilter + SearchFilter + SelectFilter "Apenas Total" |
| Rel. Pausas | DatesBetweenFilter + SearchFilter |
| Rel. Desbloqueios | DatesBetweenFilter + SearchFilter |
| Registros Recebidas/Realizadas/Internas | DatesBetweenFilter + DispositionFilter + SearchFilter |
| SLA | DatesBetweenFilter + QueuesFilter (multi-select max 5) |
| Monitoramento Agentes | Multi-select Agentes + Multi-select Turno + Multi-select Projeto + Multi-select Status + Toggle Ociosos + Toggle Deslogados |

### 13.2 Implementação dos filtros

```typescript
// Componentes de filtro específicos do EzCall (dentro de FilterDrawer)

// DatesBetweenFilter — usa DatePicker do base (2 instâncias)
// Regras mantidas: max 30 dias, allowToday param

// DispositionFilter — usa Select do base
// Opções: ANSWERED (Atendida) / NOANSWERED (Não Atendida)

// QueuesFilter — usa ComboboxMultiple do base
// Opções via SWR /queues/list/
// Limite: max 5 selecionadas (isOptionDisabled quando length >= 5)

// SearchFilter — usa InputSearch do base com debounce 1000ms
```

### 13.3 Download de relatórios

O botão "Baixar" dos relatórios (`DownloadDataTableButton`) exporta os dados da tabela atual.
Implementar como botão na ActionBar que chama:
```typescript
// GET {baseUrl}?{filters}&download=true
// ou exportar via csv-export.ts do base (já existe)
```

---

## 14. Gráficos

O projeto atual usa **ApexCharts**. O base usa **recharts**.
**Todos os gráficos devem ser reimplementados com recharts**, mantendo exatamente os mesmos dados e séries.

| Gráfico | Tipo | Séries | Localização |
|---------|------|--------|-------------|
| Call Chart (PABX/CC/Filas/Registros) | AreaChart | Total / Recebidas / Realizadas (ou variantes) | Dashboards |
| Department Extension Overview | PieChart | % Ramais por Departamento | Dashboard PABX |
| Project Agent Overview | PieChart | % Agentes por Projeto | Dashboard CC |
| QueueStacked | BarChart stacked 100% | Atendidas vs Abandonadas por fila | Dashboard Filas |
| CallsOverview (Registros) | PieChart | Recebidas vs Realizadas | Dashboard Registros |
| WorkJourneyChart (Operador) | Heatmap customizado | 6 status × slots 30min | Dashboard Agente |
| LastCalls chart (Operador) | AreaChart | Recebidas / Originadas por slot 10min | Dashboard Agente |

---

## 15. Comportamentos Especiais a Preservar

### 15.1 Hash URL para abrir modal de criação

```typescript
// No projeto atual: URL com #add abre o modal automaticamente
// Implementar com search params no App Router:

// URL: /pbx/departamentos?action=new → abre dialog de criação
// Fechar: router.push('/pbx/departamentos')

// Alternativa simples: botão "Adicionar Novo" na ActionBar sem hash
// (o hash era workaround do Pages Router — com App Router não é necessário)
```

### 15.2 Delete com checkbox de conformidade

```typescript
// O atual exige um checkbox antes de deletar.
// Implementar como variant do Confirm do base:

<Confirm
  open={!!deletingId}
  title="Confirmar exclusão"
  message="Quer mesmo excluir este registro?"
  warningMessage="Ao confirmar a exclusão, ele será removido de forma permanente. Essa ação não poderá ser desfeita."
  requireCheckbox={{
    label: "Estou ciente de que sou responsável pela exclusão do registro e posso responder em casos de auditoria."
  }}
  confirmLabel="Excluir"
  variant="destructive"
  onConfirm={handleDelete}
  onCancel={() => setDeletingId(null)}
/>
```

### 15.3 Skip cache no UpdateModal

```typescript
// O atual usa useSkipCache para buscar dados frescos ao editar.
// O base já faz isso: dialog busca via useSWR com revalidateIfStale: true
// Garantir que: useDepartment(id) sempre faz fetch fresco (não usa cache stale)
```

### 15.4 Ramal como ID do recurso

```typescript
// Em Ramais: o ID é `extension` (string), não um UUID/int
// URL do CRUD: /pbx/extensions/{extension}
// No hook: useSWR(`/pbx/extensions/${extension}`, ...)
// Garantir que o delete e update usam extension, não id
```

### 15.5 Pausa LOGIN intocável

```typescript
// Na tabela de pausas: linha com name === 'LOGIN'
// - Botão Excluir desabilitado
// - Ao abrir o dialog de edição: todos os campos disabled

// Na tabela:
<DropdownMenu>
  <MenuItem onClick={() => onEdit(pause)}>Editar</MenuItem>
  <MenuItem
    variant="destructive"
    disabled={pause.name === 'LOGIN'}
    onClick={() => onDelete(pause)}
  >
    Excluir
  </MenuItem>
</DropdownMenu>
```

### 15.6 Page Lock e Event Lock (Agente)

```typescript
// AgentLayout verifica a cada refresh do WebSocket/SWR
// se o agente está em estado de bloqueio:

// Page Lock: isLogin && status === 'LOCKED'
// → modal com CPF + senha sobre toda a tela (z-index máximo)
// → endpoint: POST /painel-agentes/unlock/

// Event Lock: !isLogin && !isProductive && status === 'LOCKED'
// → modal com 2 abas: Agente (solicitar) | Coordenador (credenciais + motivo)
// → endpoint: POST /painel-agentes/unlock-request/
```

### 15.7 Monitoramento — tela cheia

```typescript
// Dashboard de monitoramento tem botão "Tela cheia"
// document.documentElement.requestFullscreen()
// Toggle: "Entrar em tela cheia" / "Sair da tela cheia"
```

---

## 16. Toast — Mapeamento

| Situação no atual | Equivalente no base |
|---|---|
| `toast.success('...')` | `toastSuccess('...')` via `@/lib/toast` |
| `toast.error('...')` | `toastError('...')` |
| `alert.error(message)` | `toastError(message)` |
| Erro 422 com erros de campo | `toastError(error.message)` — erros de campo via Zod |
| Erro 403 global | `toastError('Acesso negado!')` — no interceptor do ApiService |

---

## 17. Formatadores — `src/lib/formatters.ts`

Adicionar ao `formatters.ts` do base as funções de formatação do atual:

```typescript
// Mantidos do projeto atual (reescrever em TS)
export function sec2time(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
  return `${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
}

export function callType(type: string): string {
  const map: Record<string, string> = {
    INCOMING: 'Recebida',
    OUTGOING: 'Realizada',
    ANSWEREDINQUEUE: 'Atendida na Fila',
    TOTAL: 'Total',
  };
  return map[type] ?? type;
}

export function disposition(value: string): string {
  const map: Record<string, string> = {
    ANSWERED: 'Atendida',
    'NO ANSWER': 'Não Atendida',
    BUSY: 'Ocupado',
    FAILED: 'Falhou',
  };
  return map[value] ?? value;
}

export function camelSentence(str: string): string {
  return str?.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) ?? '';
}

export function formatDate(isoString: string): string {
  // DD/MM/YYYY
}

export function formatDateTime(isoString: string): string {
  // HH:MM:SS
}

export function formatDateTimeUTC(isoString: string): string {
  // UTC formatted
}
```

---

## 18. Estrutura Final de Pastas

```
ez-call-frontend/
├── src/
│   ├── app/
│   │   ├── layout.tsx                      # Root providers
│   │   ├── globals.css
│   │   ├── not-found.tsx
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── password-reset/[token]/page.tsx
│   │   ├── (protected)/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   ├── users/page.tsx
│   │   │   ├── phone-list/page.tsx
│   │   │   ├── pbx/...
│   │   │   ├── call-center/...
│   │   │   ├── queues/...
│   │   │   ├── call-records/...
│   │   │   └── monitoring/...
│   │   └── (agent)/
│   │       ├── layout.tsx
│   │       └── operador/...
│   │
│   ├── components/                         # DO BASE — manter
│   │   ├── ui/                             # shadcn — não tocar
│   │   ├── Button.tsx, Dialog.tsx, Card.tsx, Alert.tsx
│   │   ├── Form/
│   │   ├── DataTable.tsx, Pagination.tsx
│   │   ├── Layout.tsx, Sidebar.tsx
│   │   ├── ActionBar.tsx, FilterDrawer.tsx, BulkActionsToolbar.tsx
│   │   ├── SubNav.tsx                      # NOVO — tabs de sub-módulo
│   │   ├── RequireAuth.tsx                 # ADAPTADO para dois perfis
│   │   └── ...
│   │
│   ├── modules/
│   │   ├── pbx/
│   │   ├── call-center/
│   │   ├── queues/
│   │   ├── call-records/
│   │   ├── monitoring/
│   │   ├── operator/
│   │   ├── users/
│   │   ├── phone-list/
│   │   ├── auth/                           # login forms, reset password
│   │   └── common/                         # empty-state, skeleton, page-header
│   │
│   ├── hooks/
│   │   ├── use-admin-auth.ts               # SUBSTITUI use-auth.ts
│   │   ├── use-agent-auth.ts               # NOVO
│   │   ├── use-generic.ts                  # DO BASE — manter
│   │   ├── use-generic-cache.ts            # DO BASE — manter
│   │   ├── use-pagination.ts               # DO BASE — manter
│   │   ├── use-filters.ts                  # DO BASE — manter
│   │   ├── use-url-filters.ts              # DO BASE — manter
│   │   ├── use-toast.ts                    # DO BASE — manter
│   │   ├── use-pbx.ts
│   │   ├── use-call-center.ts
│   │   ├── use-queues.ts
│   │   ├── use-call-records.ts
│   │   ├── use-monitoring.ts               # WebSocket
│   │   ├── use-operator.ts                 # WebSocket agente
│   │   ├── use-users.ts
│   │   └── use-phone-list.ts
│   │
│   ├── lib/
│   │   ├── api/
│   │   │   ├── base.ts                     # ADAPTADO — cookie, sem Bearer
│   │   │   ├── auth.ts                     # ADAPTADO — endpoints EzCall
│   │   │   ├── agent-auth.ts               # NOVO
│   │   │   ├── pbx.ts
│   │   │   ├── call-center.ts
│   │   │   ├── queues.ts
│   │   │   ├── call-records.ts
│   │   │   ├── monitoring.ts
│   │   │   ├── users.ts
│   │   │   ├── phone-list.ts
│   │   │   ├── files.ts
│   │   │   └── system.ts
│   │   ├── toast.ts                        # DO BASE — manter
│   │   ├── formatters.ts                   # DO BASE + adições EzCall
│   │   ├── masks.ts                        # DO BASE — manter
│   │   ├── utils.ts                        # DO BASE — manter
│   │   ├── swr.ts                          # ADAPTADO — sem Bearer
│   │   ├── socket.ts                       # DO BASE — manter (WebSocket monitoring)
│   │   └── utils/csv-export.ts             # DO BASE — manter (relatórios)
│   │
│   ├── types/
│   │   ├── auth.ts                         # AdminUser, AgentUser
│   │   ├── pbx.ts
│   │   ├── call-center.ts
│   │   ├── queues.ts
│   │   ├── call-records.ts
│   │   ├── monitoring.ts                   # WS events, status types
│   │   ├── operator.ts
│   │   ├── reports.ts
│   │   ├── user.ts
│   │   ├── phone-list.ts
│   │   └── common.ts
│   │
│   ├── views/                              # Smart components por página
│   │   └── (ver seção 10)
│   │
│   ├── providers/
│   │   └── ThemeProvider.tsx               # DO BASE — manter
│   │
│   ├── contexts/
│   │   ├── admin-auth-context.tsx          # NOVO
│   │   ├── agent-auth-context.tsx          # NOVO
│   │   └── socket-context.tsx              # DO BASE — manter
│   │
│   ├── config/
│   │   └── permissions.ts                  # Adaptado: módulos por role
│   │
│   └── environments.ts                     # ADAPTADO — URLs do EzCall
│
├── docs/
│   └── specs/
│       ├── ezcall-modules-spec.md
│       ├── ezcall-detailed-spec.md
│       └── ezcall-implementation-spec.md   # ESTE DOCUMENTO
│
├── mcp-server/                             # DO BASE — manter
├── stories/                                # DO BASE — manter
├── tailwind.config.ts                      # DO BASE — manter
├── tsconfig.json                           # DO BASE — manter
├── next.config.mjs                         # DO BASE — manter
├── package.json                            # DO BASE + dependências EzCall
└── AGENTS.md                               # DO BASE + adendos EzCall
```

---

## 19. Dependências Adicionais

O projeto base não tem alguns recursos que o EzCall precisa. Adicionar ao `package.json`:

```json
{
  "dependencies": {
    "react-draggable": "^4.4.6"    // Player de áudio draggable
  }
}
```

O `socket.io-client` já está no base (usado para WebSocket).
O `recharts` já está no base (substituirá ApexCharts).
O `@maskito/react` já está no base (substituirá react-input-mask).

---

## 20. Checklist de Implementação por Módulo

### Ordem recomendada de implementação

```
1. Fundação
   □ Copiar projeto base integralmente
   □ Substituir ApiService (cookie, sem Bearer)
   □ Substituir SWR fetcher
   □ Implementar AdminAuth + AgentAuth
   □ Adaptar RequireAuth (dois perfis)
   □ Adaptar Layout/Sidebar (módulos EzCall)
   □ Criar SubNav component
   □ Adicionar formatadores (sec2time, callType, etc.)
   □ Configurar environments.ts

2. Módulo Users + PhoneList (mais simples, valida o padrão)
   □ api/users.ts + api/phone-list.ts
   □ types/user.ts + types/phone-list.ts
   □ hooks/use-users.ts + use-phone-list.ts
   □ modules/users/ + modules/phone-list/
   □ views/Users.tsx + views/PhoneList.tsx
   □ rotas: /users + /phone-list

3. Módulo PABX
   □ api/pbx.ts
   □ types/pbx.ts
   □ hooks/use-pbx.ts
   □ modules/pbx/departments/ (CRUD completo)
   □ modules/pbx/extensions/ (CRUD, atenção ao extension como ID)
   □ modules/pbx/reports/ (analítico + sintético, colspan, áudio)
   □ modules/pbx/dashboard/ (recharts, dados do dashboard)
   □ views: Pbx, PbxDepartamentos, PbxRamais, PbxRelatorios*
   □ rotas: /pbx/*

4. Módulo Call Center
   □ api/call-center.ts
   □ types/call-center.ts
   □ hooks/use-call-center.ts
   □ modules/call-center/projects/ (CRUD + multi-select pausas)
   □ modules/call-center/pauses/ (CRUD, LOGIN desabilitado)
   □ modules/call-center/agents/ (CRUD, 4 seções, CPF mask)
   □ modules/call-center/operator-summary/ (gráficos complexos)
   □ modules/call-center/reports/ (4 relatórios, unlocks com ViewModal)
   □ modules/call-center/dashboard/
   □ views: CallCenter, CC*, CCRelatorio*
   □ rotas: /call-center/*

5. Módulo Registros de Chamadas
   □ api/call-records.ts + api/files.ts
   □ types/call-records.ts
   □ hooks/use-call-records.ts
   □ modules/call-records/ (player áudio, botões play/download)
   □ views: CallRecords, CallRecordsIncoming, Outgoing, Internal
   □ rotas: /call-records/*

6. Módulo Filas
   □ api/queues.ts
   □ types/queues.ts
   □ hooks/use-queues.ts
   □ modules/queues/ (members dialog, SLA com 18 colunas)
   □ views: Queues, QueuesFilas, QueuesSla
   □ rotas: /queues/*

7. Módulo Monitoramento (mais complexo)
   □ api/monitoring.ts
   □ types/monitoring.ts (WS events tipados)
   □ hooks/use-monitoring.ts (WebSocket state machine)
   □ modules/monitoring/agents/ (filtros sidebar, supervisor actions)
   □ modules/monitoring/queues/ (waiting calls, members)
   □ modules/monitoring/extensions/ (cards grid)
   □ modules/monitoring/dashboard/ (WebSocket, fullscreen)
   □ views: Monitoring, MonitoringAgents, Queues, Extensions, Overview
   □ rotas: /monitoring/*

8. Painel do Operador (sistema separado)
   □ api/agent-auth.ts
   □ hooks/use-agent-auth.ts + use-operator.ts
   □ contexts/agent-auth-context.tsx
   □ Layout de agente (AgentLayout, PauseSelector)
   □ modules/operator/ (PageLock, EventLock, LastCalls, LastEvents, etc.)
   □ views: AgentLogin, OperatorDashboard
   □ rotas: /operador/*

9. Home Admin + Ajustes finais
   □ views/Dashboard.tsx (home com cards de módulos)
   □ Testes de regressão visual
   □ Storybook stories dos novos módulos
```

---

## 21. AGENTS.md — Adendo EzCall

Adicionar ao `AGENTS.md` do projeto base:

```markdown
## EzCall — Adendos e Particularidades

### Autenticação
- Auth via **cookie** (não localStorage). O ApiService usa `credentials: 'include'`.
- Dois sistemas de auth separados: AdminAuth (`/auth/`) e AgentAuth (`/painel-agentes/`).
- Nunca usar `Authorization: Bearer` header — removido do base.

### Recursos sem equivalente no base (preservar lógica do atual)
- **Player de áudio draggable:** `modules/call-records/audio-player.tsx`
- **WebSocket de monitoramento:** `hooks/use-monitoring.ts`
- **Page Lock / Event Lock:** `modules/operator/page-lock-modal.tsx`
- **Seletor de pausas:** `modules/operator/pause-selector.tsx`

### Extensão como ID (Ramais)
- O recurso Ramal usa `extension` como identificador, não UUID.
- URLs de CRUD: `/pbx/extensions/{extension}` (string numérica).
- Ao implementar hooks e dialogs, usar `extension` como ID.

### Pausa LOGIN
- A pausa de nome `LOGIN` é sistema. Todos os campos devem ser `disabled`.
- O botão de delete deve estar `disabled` nessa linha da tabela.

### Gráficos
- Usar **recharts** (já no base). Não usar ApexCharts.
- Todos os dashboards têm gráfico de área com dados das últimas 24h.

### Formatadores
- `sec2time(seconds)` → HH:MM:SS ou MM:SS
- `callType(type)` → traduz INCOMING/OUTGOING para pt-BR
- `disposition(value)` → traduz ANSWERED/NO ANSWER para pt-BR
- `camelSentence(str)` → capitaliza primeira letra de cada palavra

### Delete com Checkbox
- O componente Confirm deve aceitar `requireCheckbox` para auditorias.
- Todos os deletes de entidades (exceto ações de supervisor) exigem checkbox.
```

---

*Este documento é a fonte de verdade para implementação do ez-call-frontend.
Qualquer decisão de arquitetura não coberta aqui deve favorecer os padrões do projeto base.*
