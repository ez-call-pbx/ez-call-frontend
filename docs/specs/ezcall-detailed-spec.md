# EzCall — Especificação Detalhada por Módulo
# Referência para Implementação do Novo Frontend

> Gerado em 2026-05-07. Levantamento completo do projeto `ez-call-front` (Next.js 13 / Pages Router).
> Este documento descreve com precisão cada tela, campo, coluna, filtro, modal, ação e endpoint
> para que o novo frontend seja implementado com visual renovado mas preservando 100% da lógica atual.

---

## Stack Atual (Referência)

| Item | Tecnologia |
|------|-----------|
| Framework | Next.js 13.0.3 (Pages Router) |
| UI | TailwindCSS 3 + DaisyUI 3 |
| HTTP | Axios + SWR |
| Formulários | React Hook Form |
| Gráficos | ApexCharts (react-apexcharts) |
| Selects | react-select |
| Datas | react-datepicker + Moment.js |
| Máscaras | InputMask |
| WebSocket | react-use-websocket |
| Alertas | SweetAlert2 + react-hot-toast |
| Drag | react-draggable (player de áudio) |

---

## Configuração de API

```
Base URL:     NEXT_PUBLIC_BACKEND_URL  (ex: http://localhost:88/ezcall/api)
WS Agent:     NEXT_PUBLIC_AGENT_WS_URL (ex: ws://localhost:88/ezcall/ws/ez-call-agent-ws)
WS Server:    NEXT_PUBLIC_SERVER_WS_URL (ex: ws://localhost:88/ezcall/ws/ez-call-server-ws)
```

**Autenticação:** Cookie `EZCALL`, enviado via `withCredentials: true` em todas as requisições.  
**2FA:** Interceptado globalmente em `lib/axios.js` via CustomEvent.  
**Erro 403:** Toast "Acesso negado!" global.  
**Erro 422:** Erros de validação retornados ao formulário.  
**Erro 401:** Redirect automático para login.

---

## Perfis de Acesso

| Perfil | Login | Área | Observações |
|--------|-------|------|-------------|
| ADMIN | `/login` | `/dashboard` | Acesso total. Único com Overview de monitoramento e Reload do sistema |
| USER | `/login` | `/dashboard` | Acesso restrito a módulos do `user.modules` |
| AGENTE | `/operador/login` | `/operador/dashboard` | Sistema de auth separado, layout próprio |

---

## Componentes Base Reutilizáveis (Padrão)

Estes componentes são usados em todos os módulos. A nova versão deve reimplementar com novos visuais mas preservar exatamente os contratos de props.

### DataTable

Hook: `useDataTable(url, filterParams, swrConfig)`

**Retorno:**
- `data` — array de registros da página atual
- `mutate` — revalida lista
- `filters` — estado dos filtros ativos
- `onFilterChange(key, value)` — atualiza filtro (reseta page para 1)
- `Table` — componente de tabela
- `PaginationSelector` — select de itens por página

**Props do `<Table>`:**
```
columns       Array de colunas
colspan       Array de colspan para header groups (optional)
striped       Boolean — linhas alternadas
textCenter    Boolean — centralizar conteúdo
```

**Estrutura de coluna:**
```javascript
{
  Header: 'Nome da Coluna',
  accessor: 'campo',
  Cell: (row, column) => <JSX />,   // renderizador custom (optional)
  sortable: true,
  width: '100px'
}
```

**Sorting:** Ativo quando `sortable=true`, `pagination > 1` e mais de 1 linha. Ícones: padrão / asc / desc.

**Estado vazio:** "Nenhum resultado para exibir!"  
**Estado inicial vazio (sem dados):** "Você ainda não criou nenhum registro" + "Comece agora mesmo!"

---

### Filtros

#### SearchFilter
- Tipo: text input com debounce de **1000ms**
- Label: "Buscar"
- Placeholder: vazio
- Prop: `value`, `onChange(value)`

#### SelectFilter
- Tipo: react-select
- Options: `[{ value: true, label: 'Sim' }, { value: false, label: 'Não' }]`
- Label: recebido via prop
- Prop: `value`, `onChange(value)`, `label`

#### DatesBetweenFilter
- Tipo: dois react-datepicker
- Formato: `dd/MM/yyyy`
- Campos: `startDate`, `endDate`
- Ícones: RiCalendarEventFill (início), RiCalendarCheckFill (fim)
- `allowToday`: Boolean (default false — data final máx = ontem)
- Validação: máximo 30 dias entre as datas
- Prop: `value = { startDate, endDate }`, `onChange({ startDate, endDate })`, `allowToday`

---

### Paginação

#### PaginationSelector
- Select nativo: opções `[5, 10, 20, 50, 100]`
- Label: "Exibir ... por página"
- Valor padrão padrão por módulo: **20**

#### Pagination
- Desktop: texto "Mostrando X até Y de Z registros" + "Página X de Y" + botões Primeira/Anterior/Próxima/Última
- Mobile: botões Anterior/Próxima
- Oculto quando `total <= 1`

---

### Modais

#### CreateModal
Props: `open`, `setOpen`, `mutate`, `url` (endpoint POST), `children` (form)

Fluxo:
1. `POST url` com dados do form
2. Erro 422 → `toast.error` + `setErrors`
3. Sucesso → `toast.success` + `mutate()` + fecha
4. Título padrão: "Novo" | Max-width: 4xl

#### UpdateModal
Props: `open`, `setOpen`, `mutate`, `id`, `url` (base), `title` (default "Editar"), `children`

Fluxo:
1. `GET url + id` (skip cache — sempre fresco)
2. Exibe skeleton durante fetch
3. `PUT url + id` com dados do form
4. Sucesso → `toast.success` + `mutate()` + fecha

#### DeleteModal
Props: `open`, `setOpen`, `mutate`, `id`, `url`

Conteúdo:
- Título: "Confirmar exclusão"
- Texto: "Quer mesmo excluir este registro?"
- Aviso: "Ao confirmar a exclusão, ele será removido de forma permanente... não poderá ser desfeita."
- **Checkbox obrigatório:** "Estou ciente de que sou responsável pela exclusão do registro e posso responder em casos de auditoria."
- Botão "Excluir" desabilitado até checkbox ser marcado

Fluxo: `DELETE url + id` → `toast.success` + `mutate()` + fecha

#### ViewModal
Props: `open`, `setOpen`, `children`, `title` (default "Visualizar")

Comportamento: Read-only. Único botão: "Ok". Sem submissão.

---

## Módulo 1 — Autenticação

### 1.1 Login Admin

**Rota:** `/login`  
**Middleware:** guest (redirect para `/dashboard` se autenticado)

**Campos:**

| Campo | Tipo | Label | Placeholder | Required | Autocomplete |
|-------|------|-------|-------------|----------|--------------|
| username | text | — | "Usuário" | Sim | username |
| password | password | — | "Senha" | Sim | current-password |
| remember | checkbox | "Lembrar-me" | — | Não | — |

**Endpoint:** `POST /auth/login/`  
**Sucesso:** Chama `mutate()` → SWR recarrega user → redireciona para `/dashboard`  
**Erro 422:** Erros mapeados no formulário

---

### 1.2 Login Agente

**Rota:** `/operador/login`  
**Sistema de auth separado** (cookie EZCALL próprio)

**Campos:** (idênticos ao login admin em estrutura)

**Endpoint:** `POST /painel-agentes/login/`  
**Sucesso:** Toast com `response.data.message` + redirect para `/operador/dashboard`

---

### 1.3 Reset de Senha

**Rota:** `/password-reset/[token]`  
**Query param:** `email` (pré-preenchido na URL)

**Campos:**

| Campo | Tipo | Label | Required |
|-------|------|-------|----------|
| email | email | — | Sim |
| password | password | — | Sim |
| passwordConfirmation | password | — | Sim |

**Erros exibidos:** `errors.email`, `errors.password`, `errors.password_confirmation`

---

### 1.4 Sessão e Logout

**Verificação de sessão:**
- Admin: `GET /auth/check/`
- Agente: `GET /painel-agentes/check/`
- SWR com `refreshInterval: 60000`, `revalidateOnFocus: true`

**Logout Admin:** `PUT /auth/logout/` → remove cookie → redirect `/login`  
**Logout Agente:** `PUT /painel-agentes/logout/` → remove cookie → redirect `/operador/login`

---

## Módulo 2 — Home Admin

**Rota:** `/dashboard`  
**Layout:** AppLayout  
**Tooltip:** "Os dados de ligações exibidos nesta página, são das últimas 24 horas."

**Componentes condicionais:**

| Condição | Componente | API | Descrição |
|----------|-----------|-----|-----------|
| `user.modules.includes('pbx')` | DepartmentsDashboardHome | `GET /dashboards/home-departments/` | Cards por departamento |
| `user.modules.includes('callcenter')` | ProjectsDashboardHome | `GET /dashboards/home-projects/` | Cards por projeto |

**Cada card de Departamento/Projeto exibe:**
- Nome
- Contador (ramais ativos / agentes ativos)
- Total de chamadas (últimas 24h)
- Mini sparkline chart (recebidas vs realizadas)
- Click no mini chart → abre CallDetailsModal com zoom no período

**CallDetailsModal:**
- Gráfico área com zoom habilitado
- Séries: Recebidas (azul) + Realizadas (roxo)
- Ferramentas: download, zoom, pan, reset
- Timeline: HH:mm no timezone America/Sao_Paulo

**CallChart principal:**
- Tipo: Area
- Séries: Total, Recebidas, Realizadas (últimas 24h)
- Exibe máximo 4 departamentos/projetos; botão "Mostrar mais/menos" para expandir

---

## Módulo 3 — PABX

**Rota base:** `/pbx`  
**Layout:** PbxLayout + PbxMenu  
**Módulo necessário:** `pbx` em `user.modules`

### Menu PABX

| Item | Rota | Active when |
|------|------|-------------|
| Home | `/pbx` | pathname === '/pbx' |
| Departamentos | `/pbx/departamentos` | pathname === '/pbx/departamentos' |
| Ramais | `/pbx/ramais` | pathname === '/pbx/ramais' |
| Relatórios ▾ | (dropdown) | — |
| → Sintético | `/pbx/relatorios/sintetico` | — |
| → Analítico | `/pbx/relatorios/analitico` | — |

---

### 3.1 Dashboard PABX

**Rota:** `/pbx`  
**API:** `GET /dashboards/pbx/`  
**Tooltip:** "Os dados exibidos nesta página, são das chamadas das últimas horas."

**Seções:**

**Tabela: Chamadas por Departamento**

| Header | Dado |
|--------|------|
| (nome do departamento) | `name` |
| # Ramais | `count` |
| Realizadas | `outgoing` |
| Recebidas | `incoming` |

**Tabela: Resumo de Chamadas**

| Tipo | Atendidas | Não Atendidas |
|------|-----------|---------------|
| Recebidas (INCOMING) | `answereds` | `no_answereds` |
| Realizadas (OUTGOING) | `answereds` | `no_answereds` |
| Total | soma | soma |

**Gráfico: CallChart (Area, 24h)**
- Séries: Total de Chamadas / Realizadas / Recebidas
- X: HH:00 (últimas 24h)
- Annotation: "Hoje" de 00:00 à hora atual + 1h

**Gráfico: DepartmentExtensionOverview (Donut)**
- Título: "% Ramais por Departamento"
- Dados: `{ series: [...], labels: [...] }`
- Legenda: bottom

**Dados esperados da API:**
```javascript
{
  ramaisAtivos: { [id]: { name, count } },
  ramaisAtivosGraph: { series: [...], labels: [...] },
  calls_by_extension: { [deptId]: { [timestamp]: { OUTGOING, INCOMING, ANSWEREDINQUEUE } } }
}
```

---

### 3.2 Departamentos

**Rota:** `/pbx/departamentos`  
**API base:** `/pbx/departments/`  
**Filtros:** SearchFilter + PaginationSelector (padrão 20)  
**Botão:** "Adicionar Novo" → abre CreateModal (hash `#add` na URL)

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Nome | `name` | texto truncado |
| Status | `active` | BadgeActive (true) / BadgeInactive (false) |
| Ações | — | Editar (ícone) + Deletar (ícone) |

**Formulário (CreateModal / UpdateModal):**

| Campo | Tipo | Label | Placeholder | Required |
|-------|------|-------|-------------|----------|
| name | text | "Nome do departamento" | "Nome do departamento" | Sim |
| active | toggle | "Ativo:" | — | Não (default false) |

**Endpoints:**

| Ação | Método | URL |
|------|--------|-----|
| Listar | GET | `/pbx/departments/?pagination=20&search=` |
| Criar | POST | `/pbx/departments/` |
| Buscar (edit) | GET | `/pbx/departments/{id}` |
| Atualizar | PUT | `/pbx/departments/{id}` |
| Deletar | DELETE | `/pbx/departments/{id}` |
| Select flat | GET | `/pbx/departments/list` |

---

### 3.3 Ramais

**Rota:** `/pbx/ramais`  
**API base:** `/pbx/extensions/`  
**Filtros:** SearchFilter + PaginationSelector (padrão 20)  
**Botão:** "Adicionar Novo" → abre CreateModal  
**Centralizado:** `textCenter: false`

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Ramal | `extension` | texto |
| Nome | `name` | texto |
| Departamento | `department_name` | texto |
| Ações | — | Editar + Deletar |

**Formulário (3 colunas em md):**

| Campo | Tipo | Label | Placeholder | Required | Validação | Especial |
|-------|------|-------|-------------|----------|-----------|---------|
| extension | number | "Ramal" | "Entre com o ramal" | Sim | pattern `^[_A-z0-9]{1,}$`, min 4, max 20 | `disabled` em edição |
| name | text | "Nome" | "Entre com o nome" | Sim | min 4, max 50 | — |
| password | text | "Senha" | "Entre com a senha" | Sim (create) / Não (edit) | pattern `^[_A-z0-9]{1,}$`, min 4, max 255 | — |
| account_code | text | "Accountcode" | "Entre com o Accountcode" | Sim | pattern `^[_A-z0-9]{1,}$`, min 2, max 255 | — |
| department_id | select | "Departamento" | — | Sim | — | Options via `GET /pbx/departments/list` |
| phone1 | InputMask | "Telephone 1" | "Entre com o Telefone 1" | Não | — | Mask: `(##) #####-####` |
| phone2 | InputMask | "Telephone 2" | "Entre com o Telefone 2" | Não | — | Mask: `(##) #####-####` |
| email | text | "Email" | "Entre com o email" | Não | min 4, max 150 | — |
| skype | text | "Skype" | "Entre com o Skype" | Não | min 4, max 150 | — |

**Nota:** ID do recurso é `extension` (não `id`). URL de CRUD usa `/pbx/extensions/{extension}`.

**Endpoints:**

| Ação | Método | URL |
|------|--------|-----|
| Listar | GET | `/pbx/extensions/?pagination=20&search=` |
| Criar | POST | `/pbx/extensions/` |
| Buscar (edit) | GET | `/pbx/extensions/{extension}` |
| Atualizar | PUT | `/pbx/extensions/{extension}` |
| Deletar | DELETE | `/pbx/extensions/{extension}` |

---

### 3.4 Relatório Analítico PABX

**Rota:** `/pbx/relatorios/analitico`  
**API:** `GET /pbx/reports/historic/analytic/`  
**Filtros padrão:** endDate = hoje-1, startDate = fim-30 dias

**Filtros disponíveis:**
- DatesBetweenFilter (max 30 dias entre datas, `allowToday: false`)
- SearchFilter
- PaginationSelector (padrão 20)
- **Botão Download:** DownloadDataTableButton

**Colunas com header groups (colspan 2 níveis):**

| Grupo | Header | Dado | Formatação |
|-------|--------|------|-----------|
| — | Tipo | `type` | `callType(value)` |
| Horário | Dia | `calldate` | `FormatDate(value)` |
| Horário | Hora | `calldate` | `FormatDateTime(value)` |
| — | Ramal | `extension` | texto |
| — | Nome | `name` | texto |
| — | Departamento | `department_name` | texto |
| — | Numero | `dst` | texto |
| — | Fila | `queue_name` | `camelSentence(value ?? '-')` |
| Tempo Atendimento | Tempo Espera | `duration - billsec` | `sec2time(value)` |
| Tempo Atendimento | Tempo Falado | `billsec` | `sec2time(value)` |
| Tempo Atendimento | Tempo Total | `duration` | `sec2time(value)` |
| — | Status | `disposition` | `disposition(value)` |
| — | Áudio | `uniqueid\|linkedid` | AudioPlayButton + AudioDownloadButton |

**Comportamento de áudio:**
- PlayButton: `GET /files/convert-record/{fileId}` → abre AudioComponent
- Título do player: `[extension] - dst | date time`
- DownloadButton: `window.open(BACKEND_URL + /files/download-record/{fileId})`

**Params da query:** `startDate`, `endDate`, `search`, `pagination`, `page`

---

### 3.5 Relatório Sintético PABX

**Rota:** `/pbx/relatorios/sintetico`  
**API:** `GET /pbx/reports/historic/synthetic/`  
**Filtros padrão:** endDate = hoje, startDate = hoje-7

**Filtros:**
- DatesBetweenFilter
- SearchFilter
- SelectFilter — Label "Apenas Total", opções: Sim (`true`) / Não (`false`), campo `type`
- PaginationSelector
- **Botão Download:** DownloadDataTableButton

**Colunas:**

| Grupo | Header | Dado | Formatação |
|-------|--------|------|-----------|
| — | Tipo | `type` | `callType(value)` |
| Datas | Início | `start_date` | texto direto |
| Datas | Fim | `end_date` | texto direto |
| — | Ramal | `extension` | texto |
| — | Nome | `name` | texto |
| Quantidade Ligações | Atendidas | `call_answered` | número |
| Quantidade Ligações | Não Atendidas | `call_total - call_answered` | calculado |
| Quantidade Ligações | Total | `call_total` | número |
| Tempo Atendimento | Espera | `ringing` | `sec2time(value)` |
| Tempo Atendimento | Falado | `billsec` | `sec2time(value)` |
| Tempo Atendimento | Total | `duration` | `sec2time(value)` |
| — | TMA | `tma` | `sec2time(value)` |

---

## Módulo 4 — Call Center

**Rota base:** `/call-center`  
**Layout:** CallCenterLayout + CallCenterMenu  
**Módulo necessário:** `callcenter` em `user.modules`

### Menu Call Center

| Item | Rota |
|------|------|
| Home | `/call-center` |
| Projetos | `/call-center/projetos` |
| Pausas | `/call-center/pausas` |
| Operadores | `/call-center/operadores` |
| Relatórios ▾ | dropdown |
| → Desbloqueios | `/call-center/relatorios/desbloqueios` |
| → Pausas | `/call-center/relatorios/pausas` |
| → Sintético | `/call-center/relatorios/sintetico` |
| → Analítico | `/call-center/relatorios/analitico` |

---

### 4.1 Dashboard Call Center

**Rota:** `/call-center`  
**API:** `GET /dashboards/callcenter/`  
**Tooltip:** "Os dados exibidos nesta página, são das chamadas das últimas horas."

**Tabela: Chamadas por Projetos**

| Coluna | Dado |
|--------|------|
| Nome do Projeto | `name` |
| # Agentes | `count` |
| Realizadas | `outgoing` |
| Recebidas | `incoming` |

**Tabela: Resumo de Chamadas** (idêntica ao PABX: INCOMING/OUTGOING/TOTAL × Atendidas/Não Atendidas)

**Gráfico: CallChart (Area, 24h)**
- Séries: Total / Realizadas / Recebidas

**Gráfico: ProjectAgentOverview (Donut)**
- Título: "% Agentes por Projetos"
- Dados: `agentesAtivosGraph = { series, labels }`

**Dados da API:**
```javascript
{
  agentesAtivos: { [projectId]: { name, count } },
  agentesAtivosGraph: { series: [...], labels: [...] },
  calls_by_agent: { [projectId]: { [timestamp]: { OUTGOING, INCOMING, ANSWEREDINQUEUE } } }
}
```

---

### 4.2 Projetos

**Rota:** `/call-center/projetos`  
**API base:** `/callcenter/projects/`  
**Filtros:** SearchFilter + PaginationSelector (20)  
**Botão:** "Adicionar Novo" (hash `#add` abre modal)

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Nome | `name` | texto truncado |
| Status | `active` | Badge ativo/inativo |
| Pausas | `pauses` | tags arredondadas (map) |
| Ações | — | Editar + Deletar |

**Formulário:**

| Campo | Tipo | Label | Required | Notas |
|-------|------|-------|----------|-------|
| name | text | "Nome do projeto" | Sim | — |
| active | toggle | "Ativo" | Não | converte para boolean |
| pauses | listbox (multi) | "Pausas" | Sim | Options via `GET /callcenter/pauses/list` |

**Endpoints:**

| Ação | Método | URL |
|------|--------|-----|
| Listar | GET | `/callcenter/projects/` |
| Criar | POST | `/callcenter/projects/` |
| Buscar | GET | `/callcenter/projects/{id}` |
| Atualizar | PUT | `/callcenter/projects/{id}` |
| Deletar | DELETE | `/callcenter/projects/{id}` |
| Select flat | GET | `/callcenter/projects/list` |

---

### 4.3 Pausas

**Rota:** `/call-center/pausas`  
**API base:** `/callcenter/pauses/`  
**Filtros:** SearchFilter + PaginationSelector (20)  
**Botão:** "Adicionar Novo"  
**Centralizado:** `textCenter: true`

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Nome | `name` | texto |
| Tipo | `type` | `camelSentence(value)` |
| Limite | `limit` | `${value \|\| 0} min.` |
| Tolerância | `tolerance` | `${value \|\| 0} min.` |
| Status | `active` | Badge centralizado |
| Projetos | `projects` | tags ou "Todos os projetos" |
| Ações | — | Editar + Deletar (DELETE desabilitado se `name === 'LOGIN'`) |

**Formulário:**

| Campo | Tipo | Label | Required | Validação | Notas |
|-------|------|-------|----------|-----------|-------|
| name | text | "Nome da Pausa" | Sim | min 5, max 50 | `disabled` se isLogin |
| description | text | "Descrição" | Sim | min 5, max 500 | — |
| type | select | "Tipo" | Sim | — | Opções: PRODUTIVO / IMPRODUTIVO. `disabled` se isLogin |
| limit | number | "Limite (em minutos)" | Sim | min 1, max 720 | — |
| tolerance | number | "Tolerância (em minutos)" | Sim | min 1, max 11 | — |
| active | toggle | "Ativo" | Não | — | `disabled` se isLogin |
| projects | listbox | "Projetos" | Não | — | Multi-select. Options via `GET /callcenter/projects/list` |

**Regra especial:** Pausa com `name === 'LOGIN'` — todos os campos ficam `disabled`, botão de delete desabilitado.

**Endpoints:**

| Ação | Método | URL |
|------|--------|-----|
| Listar | GET | `/callcenter/pauses/` |
| Criar | POST | `/callcenter/pauses/` |
| Buscar | GET | `/callcenter/pauses/{id}` |
| Atualizar | PUT | `/callcenter/pauses/{id}` |
| Deletar | DELETE | `/callcenter/pauses/{id}` |
| Select flat | GET | `/callcenter/pauses/list` |

---

### 4.4 Operadores

**Rota:** `/call-center/operadores`  
**API base:** `/callcenter/agents/`  
**Filtros:** SearchFilter + PaginationSelector (20) + query params `filterBy`/`filterValue`  
**Botão:** "Adicionar Novo"  
**Centralizado:** `textCenter: true`

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Ramal | `extension` | texto |
| Nome | `name` | texto |
| Status | `active` | Badge ativo/inativo |
| Projeto | `project_name` | texto |
| Periodo | `shift` | texto |
| Hora Entrada | `entry_time` | texto |
| Hora Saída | `exit_time` | texto |
| Ações | — | Ver Resumo + Editar + Deletar |

**Ação "Ver Resumo":** link para `/call-center/operadores/resumo/{id}`

**Formulário — 4 seções separadas por `<hr />`:**

**Seção 1 — Dados Básicos:**

| Campo | Tipo | Label | Required | Notas |
|-------|------|-------|----------|-------|
| extension | number | "Ramal" | Sim | `readOnly` em edição |
| name | text | "Nome" | Sim | — |
| account_code | text | "Account Code" | Sim | — |
| project_id | select | "Projeto" | Sim | Options via `GET /callcenter/projects/list` |
| active | toggle | "Ativo" | Não | — |

**Seção 2 — Autenticação e Permissões:**

| Campo | Tipo | Label | Required | Notas |
|-------|------|-------|----------|-------|
| agent_login | CPF mask | "CPF" | Sim | Máscara CPF |
| agent_password | password | "Senha do Operador" | Sim (create) / Não (edit) | — |
| login_hour_active | select | "Login fora do horário" | Sim | Opções: Sim (1) / Não (0) |
| login_lock_active | select | "Bloquear Login Atrasado" | Sim | Opções: Sim (1) / Não (0) |

**Seção 3 — Turno e Horários:**

| Campo | Tipo | Label | Required |
|-------|------|-------|----------|
| shift | select | "Turno" | Sim | Opções: INTEGRAL / MANHA / TARDE |
| entry_time | time | "Hora de Entrada" | Sim |
| break1_time | time | "Hora Pausa 1" | Sim |
| lunch_time | time | "Hora Almoço" | Sim |
| break2_time | time | "Hora Pausa 2" | Sim |
| exit_time | time | "Hora Saída" | Sim |

**Seção 4 — Contato e Observações:**

| Campo | Tipo | Label | Required | Notas |
|-------|------|-------|----------|-------|
| phone1 | InputMask | "Telefone 1" | Não | Mask: `(##) #####-####` |
| phone2 | InputMask | "Telefone 2" | Não | Mask: `(##) #####-####` |
| email | text | "Email" | Não | — |
| observation | textarea | "Observações" | Não | — |

**Endpoints:**

| Ação | Método | URL |
|------|--------|-----|
| Listar | GET | `/callcenter/agents/` |
| Criar | POST | `/callcenter/agents/` |
| Buscar | GET | `/callcenter/agents/{id}` |
| Atualizar | PUT | `/callcenter/agents/{id}` |
| Deletar | DELETE | `/callcenter/agents/{id}` |

---

### 4.5 Resumo do Operador

**Rota:** `/call-center/operadores/resumo/[id]`  
**Título:** "Estatísticas do agente"

**Abas:** "Dados do Dia" | "Dados Históricos" (placeholder, 30% progresso)

**Seção: Status Box**
- Avatar com ícone de pessoa
- Nome do agente, Ramal, Departamento
- Status atual com cor: azul=disponível, verde=em ligação, âmbar=em pausa
- Data e última atividade

**4 Cards Principais:**
- Total de Chamadas (ícone MdCall)
- Tempo Médio / TMA (ícone MdAccessTime)
- Tempo Logado (ícone MdKey)
- Ocupação em % (ícone MdInsertChart)

**3 Gauge Charts (Indicadores de Performance):**
- Ocupação (Logado) — Azul #2563EB
- Ocupação (Produtivo) — Verde #059669
- TMO (Tempo Médio Operacional) — Roxo #7C3AED

**Gráficos:**
1. **Jornada de Trabalho (Heatmap):** Slots de 30 min, 8h–18h. Status: Em Ligação / Disponível / Pausa Produtiva / Pausa Improdutiva / Indisponível
2. **Evolução do Tempo de Chamada (Área):** Tempo médio de chamada em segundos por hora
3. **Estatísticas de Chamadas (Barras Empilhadas):** Atendidas vs Não Atendidas × Realizadas/Recebidas
4. **Estatísticas de Pausas (Donut):** Produtivas (verde) vs Improdutivas (âmbar)

**Tabela de Eventos do Dia:**

| Coluna | Render |
|--------|--------|
| Tipo | Badge: LOGIN (azul) / Pausa Produtiva (verde) / Pausa Improdutiva (âmbar) |
| Início | — |
| Fim | — |
| Duração | — |

---

### 4.6 Relatório Analítico Call Center

**Rota:** `/call-center/relatorios/analitico`  
**API:** `GET /callcenter/reports/historic/analytic/`  
**Filtros padrão:** últimos 7 dias

**Filtros:** DatesBetweenFilter + SearchFilter + PaginationSelector + **Botão Download**

**Colunas:**

| Grupo | Header | Dado | Formatação |
|-------|--------|------|-----------|
| — | Tipo | `type` | `callType(value)` |
| — | Dia | `calldate` | `FormatDate(value)` |
| — | Hora | `calldate` | `FormatDateTime(value)` |
| — | Ramal | `extension` | texto |
| — | Agente | `agent_name` | texto |
| — | Projeto | `project_name` | texto |
| — | Número | `dst` | texto |
| — | Fila | `queue_name` + `queue_id` | texto |
| Tempo | Tempo Espera | `duration - billsec` | `sec2time(value)` |
| Tempo | Tempo Falado | `billsec` | `sec2time(value)` |
| Tempo | Tempo Total | `duration` | `sec2time(value)` |
| — | Status | `disposition` | `disposition(value)` |
| — | Áudio | `uniqueid\|linkedid` | AudioPlayButton + AudioDownloadButton |

---

### 4.7 Relatório Sintético Call Center

**Rota:** `/call-center/relatorios/sintetico`  
**API:** `GET /callcenter/reports/historic/synthetic/`

**Filtros:** DatesBetweenFilter + SearchFilter + SelectFilter "Apenas Total" + PaginationSelector + **Botão Download**

**Colunas (20 colunas):**

| Grupo | Header | Dado | Formatação |
|-------|--------|------|-----------|
| — | Tipo | `type` | `callType(value)` |
| — | Início | `start_date` | texto |
| — | Fim | `end_date` | texto |
| — | Ramal | `extension` | texto |
| — | Agente | `agent_name` | texto |
| Chamadas | Atendidas | `call_answered` | número |
| Chamadas | Não Atendidas | `call_total - call_answered` | calculado |
| Chamadas | Total | `call_total` | número |
| Tempo | Espera | `ringing` | `sec2time(value)` |
| Tempo | Falado | `billsec` | `sec2time(value)` |
| Tempo | Total | `duration` | `sec2time(value)` |
| — | T.M.A | `tma` | `sec2time(value)` |
| Tempo Logado | Logado | `login_time` | `sec2time(value)` |
| Tempo Logado | Livre | `free_time` | `sec2time(value)` |
| Pausa | Produtivo | `pause_time_productive` | `sec2time(value)` |
| Pausa | Improdutivo | `pause_time_unproductive` | `sec2time(value)` |
| Pausa | Total | `pause_time` | `sec2time(value)` |
| Ocupação | Logado | `logged_occupation_logged` | `%` |
| Ocupação | Produtivo | `logged_occupation_productive` | `%` |
| — | T.M.O | `tmo` | texto |

---

### 4.8 Relatório de Pausas

**Rota:** `/call-center/relatorios/pausas`  
**API:** `GET /callcenter/reports/pauses/`

**Filtros:** DatesBetweenFilter + SearchFilter + PaginationSelector + **Botão Download**  
**Centralizado:** `textCenter: true`

**Colunas:**

| Header | Dado | Formatação |
|--------|------|-----------|
| Ramal | `extension` | texto |
| Nome | `agent_name` | texto |
| Inicio | `start` | `FormatDateTimeUTC(value)` |
| Fim | `end` | `FormatDateTimeUTC(value)` |
| Duração | `duration` | `sec2time(value)` |
| Pausa | `pause_name` | texto |
| Status | `status` | texto |
| Tipo | `pause_type` | texto |
| Projeto | `project_name` | `camelSentence(value)` |
| Ações | — | Apenas DELETE |

---

### 4.9 Relatório de Desbloqueios

**Rota:** `/call-center/relatorios/desbloqueios`  
**API:** `GET /callcenter/reports/unlocks/`

**Filtros:** DatesBetweenFilter + SearchFilter + PaginationSelector + **Botão Download**  
**Centralizado:** `textCenter: true`

**Colunas:**

| Header | Dado | Formatação |
|--------|------|-----------|
| Ramal | `extension` | texto |
| Nome | `agent_name` | texto |
| Evento | `pause_name` | texto |
| Projeto | `agent_project` | `camelSentence(value)` |
| Data | `date` | `FormatDate(value)` |
| Hora | `date` | `FormatDateTime(value)` |
| Ações | — | VIEW + DELETE |

**ViewModal (ver desbloqueio) — Grid de cards:**

| Ícone | Título | Dado |
|-------|--------|------|
| FaUserTie | Supervisor | `supervisor_name` |
| FaClock | Início da pausa | `FormatDateTime(pause_start)` |
| FaHourglassEnd | Fim da pausa | `FormatDateTime(date)` |
| FaRegClock | Tempo de pausa | diferença calculada |
| FaRegClock | Limite de pausa | `pause_limit` + unidade |
| FaRegClock | Tolerância | `pause_tolerance` + unidade |
| FaHourglassHalf | Tempo Total Permitido | `(limit + tolerance) * 60 * 1000` |
| FaHourglassHalf (red) | Tempo Excedido | se `exceededTime > 0` |
| FaExclamationTriangle | Motivo | `reason` |

---

## Módulo 5 — Filas (Queues)

**Rota base:** `/queues`  
**Layout:** QueueLayout + QueueMenu

### Menu Filas

| Item | Rota |
|------|------|
| Home | `/queues` |
| Filas | `/queues/filas` |
| SLA | `/queues/sla` |

---

### 5.1 Dashboard Filas

**Rota:** `/queues`  
**API:** `GET /dashboards/queue/`  
**Tooltip:** "Os dados exibidos nesta página, são das chamadas das últimas horas."

**Painel: Chamadas**
- Atendidas: `totalCalls.answered`
- Abandonadas: `totalCalls.abandoned`
- Total: `totalCalls.totalCalls`

**Painel: Atendimento (Tempos Médios)**
- Tempo Médio em Espera: `sec2time(averageHoldTime)`
- Tempo Médio em Falado: `sec2time(averageBillSecTime)`
- Tempo Médio Total: `sec2time(averageTotalTime)`
- Tempo Médio de Abandono: `sec2time(averageAbandonmentRate)`

**Gráfico: CallChart (Area, 24h)**
- Séries: Total de Chamadas / Atendidas / Abandonadas

**Gráfico: QueueStacked (Barras Empilhadas 100%)**
- Título: "Volume Por Fila"
- Séries: Atendidas (verde) vs Abandonadas (vermelho)
- X: nomes das filas

---

### 5.2 Gestão de Filas

**Rota:** `/queues/filas`  
**API:** `GET /queues/`  
**Botão:** "Adicionar Novo" (desabilitado — `disabled={true}`)

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Fila | `extension` | texto |
| Descrição | `descr` | texto |
| Ações | — | Ver Membros (FaUsers) |

**Ação "Ver Membros":** abre MemberListModal

**MemberListModal:**
- API: `GET /queues/{extension}/members/` (skip cache)
- Cards em grid (3 colunas desktop): Nome, Ramal, Status
- Status mapeado: `0` = padrão | `2` = "Em Ligação" (dot verde)
- Sem membros: "Não ha membros nesta fila"
- Botão: "Ok" (fecha modal)

---

### 5.3 SLA

**Rota:** `/queues/sla`  
**API:** `GET /queues/reports/historic/sla/`  
**Filtros padrão:** últimos 7 dias

**Filtros:**
- DatesBetweenFilter (max 30 dias, `allowToday: false`)
- QueuesFilter — multi-select (max 5 filas), options via `GET /queues/list/`, label "Fila(s)"
- PaginationSelector
- **Botão Download**

**Colunas com 2 níveis de header (colspan):**

| Grupo | Header | Dado | Formatação |
|-------|--------|------|-----------|
| — | Fila | `queue_id - queue_name` | texto |
| Data | Início | `start_date` | texto |
| Data | Fim | `end_date` | texto |
| Ligações | Total | `total_calls_in_queue` | número |
| Atendidas | Total | `total_answered_in_queue` | número |
| Atendidas | 10s | `answered_upto_10` | número |
| Atendidas | 20s | `answered_upto_20` | número |
| Atendidas | 30s | `answered_upto_30` | número |
| Atendidas | >30s | soma dos >30s | calculado |
| Abandonadas | Total | `total_abandoned_in_queue` | número |
| Abandonadas | 10s | `abandoned_upto_10` | número |
| Abandonadas | 20s | `abandoned_upto_20` | número |
| Abandonadas | 30s | `abandoned_upto_30` | número |
| Abandonadas | >30s | soma dos >30s | calculado |
| % Abandono | <=20s | `per_abandon_upto_20` | `+ '%'` se > 0 |
| % Abandono | <=30s | `per_abandon_upto_30` | `+ '%'` se > 0 |
| % Abandono | Total | `per_abandon` | `+ '%'` se > 0 |
| — | NS (SLA) | `sla` | `+ '%'` se > 0 |

---

## Módulo 6 — Registros de Chamadas

**Rota base:** `/call-records`  
**Layout:** CallRecordLayout + CallRecordMenu

### Menu Registros

| Item | Rota |
|------|------|
| Home | `/call-records` |
| Originadas | `/call-records/outgoing` |
| Recebidas | `/call-records/incoming` |
| Internas | `/call-records/internal` |

---

### 6.1 Dashboard Registros

**Rota:** `/call-records`  
**API:** `GET /dashboards/record/`  
**Tooltip:** "Os dados exibidos nesta página, são das chamadas das últimas horas."

**Painel: Chamadas**
- Recebidas: `callData.incoming`
- Realizadas: `callData.outgoing`
- Total: soma

**Painel: Atendimento**
- Atendidas: `stats.total_answereds`
- Não atendidas: `stats.total_no_answereds`

**Gráfico: CallChart (Area, 24h)**
- Séries: Total / Recebidas / Realizadas

**Gráfico: CallsOverview (Pizza)**
- Título: "% por Tipo de Chamada"
- Séries: Recebidas / Realizadas
- Labels: ['Recebidas', 'Realizadas']

---

### 6.2 Chamadas Recebidas

**Rota:** `/call-records/incoming`  
**API:** `GET /call/reports/recent/incoming/`  
**Tooltip:** "Registros de chamadas recebidas limitados aos últimos 3 meses"

**Filtros padrão:** startDate = hoje-7, endDate = hoje, disposition = 'ANSWERED'

**Filtros:**
- DatesBetweenFilter (`allowToday: true` — permite hoje como data final)
- DispositionFilter: Opções `ANSWERED` (Atendida) / `NOANSWERED` (Não Atendida), default `ANSWERED`
- SearchFilter
- PaginationSelector

**Colunas (11):**

| Header | Dado | Render |
|--------|------|--------|
| Protocolo | `linkedid` | `value.replace('.', '')` com fundo bg-gray-100 |
| Data | `calldate` | `FormatDate(value)` |
| Hora | `calldate` | `FormatDateTime(value)` |
| Ramal | `extension` | texto |
| Numero | `dst` | texto |
| Fila | `queue_id` | `value ?? '-'` |
| Tempo Espera | `duration - billsec` | `sec2time(value)` |
| Tempo Falado | `billsec` | `sec2time(value)` |
| Tempo Total | `duration` | `sec2time(value)` |
| Status | `disposition` | `disposition(value)` |
| Áudio | `uniqueid\|linkedid` | AudioPlayButton + AudioDownloadButton |

---

### 6.3 Chamadas Realizadas (Originadas)

**Rota:** `/call-records/outgoing`  
**API:** `GET /call/reports/recent/outgoing/`  
**Tooltip:** "Registros de chamadas originadas limitados aos últimos 3 meses"

**Filtros:** idênticos às recebidas, `allowToday: false`

**Colunas (10) — sem coluna Fila:**

| Header | Dado |
|--------|------|
| Protocolo | `linkedid.replace('.', '')` |
| Data | `FormatDate(calldate)` |
| Hora | `FormatDateTime(calldate)` |
| Ramal | `extension` |
| Numero | `dst` |
| Tempo Espera | `sec2time(duration - billsec)` |
| Tempo Falado | `sec2time(billsec)` |
| Tempo Total | `sec2time(duration)` |
| Status | `disposition(value)` |
| Áudio | AudioPlayButton + AudioDownloadButton |

---

### 6.4 Chamadas Internas

**Rota:** `/call-records/internal`  
**API:** `GET /call/reports/recent/internal/`  
**Tooltip:** "Registros de chamadas internas limitados aos últimos 3 meses"

**Colunas (11) — adiciona coluna Tipo, sem coluna Fila:**

| Header | Dado |
|--------|------|
| Protocolo | `linkedid.replace('.', '')` |
| Data | `FormatDate(calldate)` |
| Hora | `FormatDateTime(calldate)` |
| **Tipo** | `callType(type)` ← exclusivo das internas |
| Ramal | `extension` |
| Numero | `dst` |
| Tempo Espera | `sec2time(duration - billsec)` |
| Tempo Falado | `sec2time(billsec)` |
| Tempo Total | `sec2time(duration)` |
| Status | `disposition(value)` |
| Áudio | AudioPlayButton + AudioDownloadButton |

---

### 6.5 Player de Áudio (AudioComponent)

Componente flutuante e arrastável (react-draggable) para reprodução de gravações.

**Props:** `fileId`, `title` (default "Sem título"), `onClose`

**API load:** `GET BACKEND_URL/files/load-record/{fileId}` → carregar áudio HTML5

**Controles:**

| Controle | Comportamento |
|----------|--------------|
| Timeline | Barra de progresso clicável para seek. `width: (currentTime/duration)*100%` |
| Play/Pause | Ícone alterna entre RiPlayFill / RiPauseFill |
| Tempo | Exibe `currentTime / duration` em formato HH:MM:SS ou MM:SS |
| Velocidade | Botão cicla: 1x → 1.5x → 2x → 1x |
| Volume | Slider + Toggle mute (RiVolumeMuteLine / RiVolumeUpFill) |
| Fechar | Ícone X → dispara `onClose()` |

**Estados:**
- `isPlaying`, `currentTime`, `duration`, `volume` (default 0.75), `muted`, `playbackRate` (default 1)
- Ao carregar: reprodução automática (`loadeddata` event)
- Erro: alerta + fecha componente

---

### 6.6 Botão Play (AudioPlayButton)

**API:** `GET /files/convert-record/{fileId}` (verifica/converte antes de tocar)  
**Comportamento:** loading durante requisição, `disabled` enquanto carrega  
**Callback:** `callBack(data)` com resposta (contém `file_id`)  
**Tooltip:** "Ouvir"  
**Ícone:** RiPlayFill

---

### 6.7 Botão Download (AudioDownloadButton)

**Comportamento:** `window.open(BACKEND_URL + /files/download-record/{fileId})`  
**Tooltip:** "Baixar"  
**Ícone:** RiDownloadFill  
**Callback opcional:** `onClick({ fileId })`

---

## Módulo 7 — Monitoramento

**Rota base:** `/monitoring`  
**Layout:** MonitoringLayout + MonitoringMenu

### Menu Monitoramento

| Item | Rota | Visível |
|------|------|---------|
| Dashboard | `/monitoring` | todos |
| Agentes | `/monitoring/agents` | todos |
| Filas | `/monitoring/queues` | todos |
| Ramais | `/monitoring/extensions` | todos |
| Overview | `/monitoring/overview` | apenas ADMIN |

---

### 7.1 Dashboard Monitoramento

**Rota:** `/monitoring`  
**API inicial:** `GET /dashboards/monitoring/`  
**WebSocket:** `{SERVER_WS_URL}/monitoring-dashboard`  
**Tooltip:** "Este monitoramento está em tempo real."

**Controles:**
- Toggle: "Projetos" / "Departamentos" — alterna o agrupamento dos cards
- Botão: "Entrar em tela cheia" / "Sair da tela cheia"
- Sem filtros selecionados → mensagem "Selecione pelo menos um dos filtros acima"

**Conteúdo por card:**
- **ProjectBox:** status das extensões agrupadas por projeto
- **DepartmentBox:** status das extensões agrupadas por departamento
- Gráfico: EventChart (eventos em tempo real)

---

### 7.2 Monitoramento de Agentes

**Rota:** `/monitoring/agents`  
**WebSocket:** `{SERVER_WS_URL}/monitoring-panel`

**Barra de contadores (topo):**
- Indicador de conexão WS (dot verde/vermelho)
- Total de Operadores (FaUser)
- Ociosos (FaUserClock)
- Em Pausa (FaPause)
- Discando (MdSettingsPhone)
- Em Ligação (MdPhoneInTalk)
- Última atualização (FaClock)
- Botão filtros

**Tabela de Agentes — Colunas:**

| Header | Dado | Componente |
|--------|------|-----------|
| Nome | `name` | texto |
| Projeto | `project_name` | texto |
| Turno | `shift` | texto |
| Ramal | `extension` | texto |
| DND | `inDND` | ExtensionInDND |
| Logado | `logged` | ExtensionLogged (booleano) |
| Status | status atual | ExtensionStatus (texto + cor) |
| Chamada | dados da chamada | ExtensionCalls (duração + número) |
| Pausa | dados do evento | ExtensionPause (nome + tempo) |
| Ocioso | tempo em segundos | ExtensionIdle |

**Status de agente (com cores):**

| Status | Cor | Condição |
|--------|-----|---------|
| offline | Cinza | ramal desconectado |
| disponivel | Verde | logado e disponível |
| indisponivel | Cinza | DND ou sem dispositivo |
| ocupado | Laranja | extensão em uso |
| originando | Roxo | discando |
| recebendo | Azul | recebendo chamada |
| emuso | Vermelho | em ligação ativa |
| ocioso | Amarelo | sem atividade por N min (min 3) |
| pausa_produtiva | Verde claro | em pausa produtiva |
| pausa_improdutiva | Amarelo | em pausa improdutiva |

**Filtros (sidebar):**
1. **Nome/Ramal** — multi-select: `[{ value: extension, label: '[ext] nome' }]`
2. **Turno** — multi-select: INTEGRAL / MANHÃ / TARDE
3. **Projeto** — multi-select: `[{ value: project_id, label: project_name }]`
4. **Status** — multi-select (max 4): valores do statusInfo
5. **Mostrar Ociosos** — toggle booleano + campo "Tempo mínimo (min, mín 3)"
6. **Mostrar Deslogados** — toggle booleano

**Ações de Supervisor (por agente):**

| Ação | Habilitado quando | Endpoint |
|------|------------------|---------|
| Remover Bloqueio | `event.status === 'LOCKED'` | `POST /callcenter/events/unlock` |
| Remover Pausa | `event && status !== 'LOCKED'` | `POST /callcenter/events/unpause` |
| Deslogar | `logged && !event && !calls` | `POST /callcenter/events/logout` |
| Desligar Chamada | `calls && Object.keys(calls).length > 0` | `POST /callcenter/events/call-hangup` |
| Escutar | `calls` (dropdown) | `window.open(sip:*6848498{ext})` |
| Sussurro | `calls` (dropdown) | `window.open(sip:*8489485{ext})` |

**Modal de Desbloqueio:**
- Campo: "Motivo" — text, `required`, `minLength: 20`, placeholder "Minimum 20 characters"
- Payload: `{ agent_id, reason }`
- Endpoint: `POST /callcenter/events/unlock`
- Alerta quando `unlockRequest === true`: "Solicitação de Desbloqueio Pendente" (âmbar)

**Sidebar do agente selecionado (AgentProfile):**
- Avatar com inicial
- Indicador de status (dot colorido)
- Nome, Ramal, Projeto, Turno
- Status da chamada (se houver)
- Status da pausa (se houver) com tempo
- Tempo de ociosidade
- Toggle DND
- Botões de ação

**WebSocket — Eventos recebidos:**

```
initialize          → estado completo inicial
extensions-dnd      → array de ramais em DND
extensions-status   → { extension: status_code }
extensions-calls    → { extension: { uniqueid: callData } }
agents-idle         → { extension: segundos }
agent-login         → extension
agent-logout        → extension
agent-event-added   → dados do evento (pausa)
agent-event-update  → dados do evento atualizado
agent-event-removed → extension
unlock-request      → extension
device-state-change → { extension, state }
error               → { message, redirect? }
```

**Estrutura do evento de pausa:**
```javascript
{
  extension, name, status: 'ABERTO'|'LATE'|'LOCKED',
  eventTime, eventLate, eventLimit, delay, start, isLogin
}
```

---

### 7.3 Monitoramento de Filas

**Rota:** `/monitoring/queues`  
**WebSocket:** `{SERVER_WS_URL}/queues`

**Card de Fila (InboundQueuePanel):**

**Cabeçalho:** Nome da fila + ID (gradient background)

**Seção Membros (7/12 da largura):**

| Coluna | Dado |
|--------|------|
| T | Tipo: A (agente) / R (ramal) |
| Ramal | número do ramal |
| Nome | nome do membro |
| Dnd | ExtensionInDND |
| Logado | booleano |
| Status | ExtensionStatus |
| Duração | tempo em segundos |
| Número | calleridnum |

**Seção Chamadas em Espera (5/12 — WaitingBody):**

| Coluna | Dado |
|--------|------|
| Pos. | posição na fila (índice + 1) |
| Número | calleridnum |
| Espera | `sec2time(duration)` |
| Total | contagem total (vermelho, fonte 3xl) — rowspan |

---

### 7.4 Monitoramento de Ramais

**Rota:** `/monitoring/extensions`

**Cards em grid:** 1/3 até 1/12 por breakpoint

**Cada card exibe:**
- Ícone: FaUser (agente logado) / FaUserLock (deslogado) / HiPhoneMissedCall (indisponível) / HiPhone (disponível)
- Ramal (negrito, 2/12)
- Nome (truncado, 8/12)
- Status (label + indicador)
- Tempo (`sec2time(time)`)
- Ligação (calleridnum ou vazio)
- DND indicator "(DND)" se aplicável

**Toggle DND:**
- Endpoint: `PUT /callcenter/events/toggle-dnd`

---

### 7.5 Overview (Admin)

**Rota:** `/monitoring/overview`  
**Visível:** apenas para `role === 'ADMIN'`

---

## Módulo 8 — Painel do Operador

**Rota base:** `/operador`  
**Layout:** AgentLayout  
**Auth:** Sistema próprio (`/painel-agentes/`)  
**Perfil:** exclusivo AGENTE

---

### 8.1 Dashboard do Agente

**Rota:** `/operador/dashboard`  
**Tooltip:** "Neste painel será exibido dados referente ao agente conectado. Serão exibidos apenas dados do dia."

**Header Card:**
- Avatar (FiUser, roxo)
- Boas-vindas: "Bem-vindo(a) {firstName}"

**3 Info Cards:**

| Card | Ícone | Label | Dado |
|------|-------|-------|------|
| Ramal | FiPhone (roxo) | "Ramal" | `user.extension` |
| Projeto | FiBriefcase (roxo) | "Projeto" | `user.project.name` |
| Status | — | "Status:" | status do dispositivo |

**Status do Softphone:**

| Valor API | Label | Cor |
|-----------|-------|-----|
| NOT_INUSE | "Disponível" | Verde |
| INUSE | "Em Atendimento" | Laranja |
| UNAVAILABLE | "Desconectado" | Vermelho |
| BUSY | "Ocupado" | Azul |
| RINGING | "Recebendo" | Roxo |
| UNKNOWN | "Desconhecido" | Cinza |

**ScheduleDisplay — Horários do dia:**

| Campo | Ícone | Label |
|-------|-------|-------|
| `entry_time` | FaBusinessTime | "Horário de Entrada" |
| `break1_time` | FaCoffee | "1ª Pausa" |
| `lunch_time` | FaUtensils | "Início do Almoço" |
| `break2_time` | FaCoffee | "2ª Pausa" |
| `exit_time` | FaDoorOpen | "Fim de expediente" |

O próximo horário é destacado visualmente (`closestBreakTimeKey`).

---

### 8.2 LastCalls

**API:** `GET /painel-agentes/last-calls/`

**4 Cards de Resumo:**
- Total de Chamadas (FiPhone, roxo)
- Chamadas Atendidas (FiPhoneCall, verde)
- Chamadas Não Atendidas (FiPhoneOff, vermelho)
- Tempo Médio Falado (FiClock, azul) — `sec2time(totalTalkTime / answeredCalls)`

**Gráfico (Área):**
- Séries: Recebidas (azul) / Originadas (roxo)
- X: slots de 10 minutos em HH:mm
- Y: quantidade de chamadas

**Botão "Ver Detalhes"** → Dialog com tabela:

| Grupo | Coluna |
|-------|--------|
| — | Hora |
| Chamadas Recebidas | Total / Atendidas (verde) / Não Atendidas (vermelho) |
| Chamadas Originadas | Total / Atendidas (verde) / Não Atendidas (vermelho) |

---

### 8.3 LastEvents

**API:** `GET /painel-agentes/last-events/`

**3 Cards de Resumo:**
- Tempo em Pausas Produtivas (FiPause, verde)
- Tempo em Pausas Improdutivas (FiPause, amarelo)
- Tempo Total Logado (FiLogIn, azul) — incrementa em tempo real

**Botão "Ver Detalhes"** → Dialog com tabela:

| Coluna | Render |
|--------|--------|
| Tipo | Badge: LOGIN (azul) / PAUSA PRODUTIVA (verde) / PAUSA IMPRODUTIVA (âmbar) |
| Ramal | texto |
| Início | HH:mm:ss |
| Fim | HH:mm:ss ou "-" |
| Duração | HH:mm:ss ou "-" |
| Status | ABERTO / FECHADO |

**Filtros na dialog:** Checkboxes para LOGIN / PAUSA_PRODUTIVA / PAUSA_IMPRODUTIVA  
**Ordem:** mais recentes primeiro

---

### 8.4 WorkJourneyChart

**APIs:** `GET /painel-agentes/last-events/` + `GET /painel-agentes/last-calls/`  
**Tipo:** Heatmap (ApexCharts)  
**X:** slots de 30 min (de `entry_time` a `exit_time` do agente, ou 08:00–18:00)

**Y (Status):**
- INDISPONIVEL / EM_LIGACAO / DISPONIVEL / LOGADO / PAUSA_PRODUTIVA / PAUSA_IMPRODUTIVA

**Prioridade de status:** EM_LIGACAO > PAUSA_IMPRODUTIVA > PAUSA_PRODUTIVA > LOGADO > INDISPONIVEL

**Tooltip customizado:**
- Hora (HH:mm)
- Status traduzido
- Tempo no status (HH:mm:ss)

---

### 8.5 Seletor de Pausas (PauseSelector)

Exibido no menu de navegação do agente.

**Display:** "Tempo Logado: `sec2time(loggedInTime)`" (incrementa a cada segundo)

**Estado sem pausa:**
- Dropdown com lista de pausas: `GET /painel-agentes/pause-list/{projectId}/`
- Ao selecionar: seta `pauseId` e `pauseName`
- Botão "Ativar" → `POST /painel-agentes/pause/` com `{ pause_id }`

**Estado em pausa:**
- Nome da pausa + `sec2time(pauseTime)` (incrementa)
- Botão "Desativar" (vermelho, desabilitado se `isLocked`) → `POST /painel-agentes/unpause/`

**Badges de status:**

| Badge | Cor | Condição |
|-------|-----|---------|
| "Bloqueado" | Vermelho | `isLocked` |
| "Em Atraso" | Âmbar | `isLate` |
| "Aberto" | Verde | `isOpen` |

---

### 8.6 Page Lock (Bloqueio de Tela — Login)

**Ativação:** `eventStatus.status === 'LOCKED'` e `isLogin === true`

**Conteúdo:**
- Ícone FiLock (roxo, ou laranja se `eventLate`)
- Título: "Estação de trabalho bloqueada"
- Card com: Tempo no evento (incrementa), Nome do evento
- Formulário:
  - CPF (com máscara)
  - Senha (password)
  - Botão "Desbloquear"

**Endpoint:** `POST /painel-agentes/unlock/`  
**Payload:** `{ username, password }`  
**Response:** `{ errors?, validated: 1|0 }`

---

### 8.7 Event Lock (Bloqueio de Tela — Pausa)

**Ativação:** `eventStatus && !isLogin && !isProductive && !pageLocked`

**Conteúdo:**
- Ícone FiLock (vermelho)
- Título: "Estação de trabalho bloqueada"
- Card: Tempo de bloqueio (incrementa), Nome do evento

**Duas abas:**

**Aba "Agente":**
- Texto: "Solicite o desbloqueio para seu supervisor"
- Botão "Solicitar Desbloqueio" → `POST /painel-agentes/unlock-request/` com `{ type: 'agent' }`
- Após envio: checkmark verde "Solicitação enviada com sucesso"

**Aba "Coordenador":**
- Campos: Username, Password, Reason (textarea, min 20 chars)
- Botão "Desbloquear" → `POST /painel-agentes/unlock-request/` com `{ type: 'coordinator', username, password, reason }`
- Response: `{ errors?, unlock: boolean }`

---

### 8.8 Lista Telefônica (Painel Agente)

**API:** `GET /painel-agentes/phone-list`  
**Ativação:** Botão no RightMenu da navegação do agente

**Cards em grid (3 col desktop / 2 col tablet / 1 col mobile):**

| Campo | Label | Dado |
|-------|-------|------|
| Nome | — | `name` (h3, bold) |
| Telefone | "Telefone:" | `${extension} - ${phone}` |
| E-mail | "E-mail:" | `email` |
| Descrição | "Descr.:" | `description` |

**Estado vazio:** "Um pouco vazio por aqui!"  
**Botão:** "Fechar"

---

## Módulo 9 — Administração Geral

### 9.1 Usuários

**Rota:** `/users`  
**Perfil:** exclusivo ADMIN  
**API base:** `/users/`

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Nome | `name` | texto truncado |
| Grupo | `role.name` | texto ou "Não definido" |
| Ativo | `active` | Badge ativo/inativo |
| Projetos | `projects` | lista de badges com nomes |
| Departamentos | `departments` | lista de badges com nomes |
| Ações | — | Editar + Deletar (exceto ADMIN) |

**Formulário:**

| Campo | Tipo | Label | Required | Notas |
|-------|------|-------|----------|-------|
| name | text | "Nome do usuário" | Sim | min 3 |
| email | text | "Email" | Sim | — |
| role_id | select | "Grupo" | Sim | Opções: Gerente (2) / Coordenador (3) |
| username | text | "Login" | Sim | "Login para entrar no sistema" |
| password | password | "Senha" | Sim (create) / Não (edit) | min 5 |
| password-confirm | password | "Confirmar senha" | Condicional | min 5 |
| projects | listbox (multi) | "Projetos" | Sim | Options via `GET /callcenter/projects/list` |
| departments | listbox (multi) | "Departamentos" | Sim | Options via `GET /pbx/departments/list` |
| active | toggle | "Ativo" | Não | — |

---

### 9.2 Lista Telefônica (Admin)

**Rota:** `/phone-list`  
**API base:** `/phone-list/`  
**Filtros:** SearchFilter + PaginationSelector (20)

**Tabela:**

| Coluna | Dado | Render |
|--------|------|--------|
| Nome | `name` | texto truncado |
| Telefone | `extension + phone` | `{extension} - {phone}` ou só ramal |
| Email | `email` | texto |
| Ações | — | Editar + Deletar |

**Formulário:**

| Campo | Tipo | Label | Required | Notas |
|-------|------|-------|----------|-------|
| name | text | "Nome" | Sim | min 3 |
| extension | InputMask | "Telephone" | Sim | Mask `(##) #####-####` |
| phone | InputMask | "Telephone 2" | Não | Mask `(##) #####-####` |
| email | email | "Email" | Não | — |
| description | textarea | "Descrição" | Não | — |

---

### 9.3 Navegação Admin

**LeftMenu — Módulos:**

| Item | Subtítulo | Ícone | Rota | Condição |
|------|-----------|-------|------|---------|
| Home | — | FaHome | `/dashboard` | sempre |
| PABX | "Gerenciamento" | RiPhoneLine | `/pbx` | `user.modules.includes('pbx')` |
| Call Center | "Gerenciamento" | MdOutlineSupportAgent | `/call-center` | `user.modules.includes('callcenter')` |
| Filas | "Gerenciamento" | RiOrganizationChart | `/queues` | sempre |
| Registros | "de Chamadas" | HiSwitchHorizontal | `/call-records` | sempre |
| Monitoramento | "Tempo real" | FaChalkboardTeacher | `/monitoring` | sempre |

**RightMenu — Ações globais:**
- Toggle tema escuro/claro
- Link Lista Telefônica → `/phone-list` (RiFileList2Line)
- Link Usuários → `/users` (RiUserLine)
- UserMenuDropDown

**UserMenuDropDown:**

| Opção | Ícone | Ação |
|-------|-------|------|
| Meus dados | RiUserLine | UpdateModal com FormProfile, `GET/PUT /auth/profile/` |
| Reload Core | RiRestartLine | `GET /system/reload-core` (apenas ADMIN) |
| Sair | RiLogoutBoxRLine (vermelho) | logout + redirect /login |

---

## Utilitários de Formatação

Funções usadas em todas as tabelas — devem ser reimplementadas na nova versão:

| Função | Entrada | Saída | Exemplo |
|--------|---------|-------|---------|
| `sec2time(seconds)` | número | HH:MM:SS | 3661 → "01:01:01" |
| `callType(type)` | string | string traduzida | "INCOMING" → "Recebida" |
| `disposition(value)` | string | string traduzida | "ANSWERED" → "Atendida" |
| `FormatDate(datetime)` | ISO string | DD/MM/YYYY | — |
| `FormatDateTime(datetime)` | ISO string | HH:MM:SS | — |
| `FormatDateTimeUTC(datetime)` | ISO string | UTC formatted | — |
| `camelSentence(string)` | string | Primeira letra maiúscula | "PAUSA CAFÉ" → "Pausa Café" |

---

## Comportamentos Globais

### Hash URL para abrir modal
```
URL com #add → abre CreateModal automaticamente
Fechar modal → remove hash via router.push(pathname, undefined, { shallow: true })
```

### Feedback visual padrão
- Sucesso: `toast.success('...')`
- Erro validação (422): `toast.error('...')` + erros no formulário
- Erro geral: `alert.error(message)`
- Erro 403: `toast.error('Acesso negado!')`

### SWR global
- `revalidateOnFocus: true`
- `refreshInterval: 60000` (1 min)
- `dedupingInterval: 10000` (10s)
- UpdateModal usa skip-cache (sempre fetch fresco)

### Download de relatórios (DownloadDataTableButton)
- Recebe: `data`, `filters`, `baseUrl`
- Exporta tabela atual com filtros aplicados

---

*Documento de especificação gerado automaticamente a partir da análise do código-fonte.
Não editar manualmente. Base de referência para implementação do novo ez-call-frontend.*
