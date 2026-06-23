# EzCall — Especificação de Módulos (Referência para Nova Versão Visual)

> Documento gerado em 2026-05-07 com base no mapeamento completo do projeto `ez-call-front`.
> Serve como referência para o planejamento da nova versão (apenas visual).

---

## Configuração Base da API

| Variável | Valor local | Propósito |
|----------|-------------|-----------|
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:88/ezcall/api` | Base URL de todos os endpoints HTTP |
| `NEXT_PUBLIC_AGENT_WS_URL` | `ws://localhost:88/ezcall/ws/ez-call-agent-ws` | WebSocket do painel do agente |
| `NEXT_PUBLIC_SERVER_WS_URL` | `ws://localhost:88/ezcall/ws/ez-call-server-ws` | WebSocket de monitoramento |

**Stack atual:** Next.js 13 (Pages Router) · React 18 · TailwindCSS + DaisyUI · Axios + SWR · react-apexcharts · react-hook-form · react-use-websocket

---

## Perfis de Acesso

| Perfil | Descrição |
|--------|-----------|
| **ADMIN** | Acesso total. Único com Overview de monitoramento e Reload do sistema. |
| **USER** | Acesso aos módulos habilitados para sua conta (`user.modules`). |
| **AGENTE** | Painel próprio (`/operador`). Acesso a PABX, Call Center e Monitoramento conforme configuração. |

---

## Módulos

### 1. Home Admin
**Rota:** `/dashboard`  
**Layout:** `AppLayout`  
**Perfil:** Admin / User

**Descrição:**  
Página inicial do painel administrativo. Agrega cards de resumo dos módulos habilitados — departamentos (PABX) e projetos (Call Center). Os dados cobrem as últimas 24 horas. Funciona como ponto de entrada e visão consolidada do sistema.

**Componentes:**
- Card resumo de departamentos (se módulo `pbx` habilitado)
- Card resumo de projetos (se módulo `callcenter` habilitado)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/dashboards/home-departments/` | Dados de departamentos para card |
| GET | `/dashboards/home-projects/` | Dados de projetos para card |

---

### 2. PABX
**Rota base:** `/pbx`  
**Layout:** `PbxLayout` + `PbxMenu`  
**Perfil:** Admin / User (módulo `pbx`)

**Descrição:**  
Módulo de gestão da telefonia corporativa. Centraliza o cadastro de departamentos e ramais, exibe métricas de chamadas recebidas e realizadas agrupadas por departamento, e oferece relatórios analíticos e sintéticos do histórico de chamadas. É o módulo base da infraestrutura de telefonia.

#### 2.1 Dashboard PABX
**Rota:** `/pbx`

**Componentes:**
- Gráfico de chamadas (últimas horas)
- Tabela "Chamadas por departamento" — colunas: `# Ramais`, `Realizadas`, `Recebidas`
- Tabela "Chamadas" — Atendidas / Não Atendidas × Recebidas / Realizadas / Total
- Overview de extensões por departamento

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/dashboards/pbx/` | Dados do dashboard |
| GET | `/panel/extensions/active` | Ramais ativos |

#### 2.2 Departamentos
**Rota:** `/pbx/departamentos`

**Formulário (criar/editar):**
- Nome do departamento
- Status (ativo/inativo)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/pbx/departments/` | Listar (paginado) |
| POST | `/pbx/departments/` | Criar |
| GET | `/pbx/departments/{id}` | Detalhe |
| PUT | `/pbx/departments/{id}` | Atualizar |
| DELETE | `/pbx/departments/{id}` | Deletar |
| GET | `/pbx/departments/list` | Listagem flat (para selects) |

#### 2.3 Ramais
**Rota:** `/pbx/ramais`

**Formulário (criar/editar):**
- Número do ramal
- Departamento (select)
- Status (ativo/inativo)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/pbx/extensions/` | Listar (paginado) |
| POST | `/pbx/extensions/` | Criar |
| GET | `/pbx/extensions/{id}` | Detalhe |
| PUT | `/pbx/extensions/{id}` | Atualizar |
| DELETE | `/pbx/extensions/{id}` | Deletar |

#### 2.4 Relatório Analítico
**Rota:** `/pbx/relatorios/analitico`

**Filtros:** período (data início/fim), busca livre  
**Endpoint:** `GET /pbx/reports/historic/analytic/`

#### 2.5 Relatório Sintético
**Rota:** `/pbx/relatorios/sintetico`

**Filtros:** período (data início/fim), busca livre  
**Endpoint:** `GET /pbx/reports/historic/synthetic/`

---

### 3. Call Center
**Rota base:** `/call-center`  
**Layout:** `CallCenterLayout` + `CallCenterMenu`  
**Perfil:** Admin / User (módulo `callcenter`)

**Descrição:**  
Módulo operacional do call center. Organiza o atendimento através de projetos (campanhas ou clientes) e operadores vinculados a eles. Gerencia os tipos de pausas disponíveis, oferece dashboard com chamadas por projeto e agentes ativos, além de relatórios de desbloqueios, pausas, analítico e sintético.

#### 3.1 Dashboard Call Center
**Rota:** `/call-center`

**Componentes:**
- Gráfico de chamadas (últimas horas)
- Tabela "Chamadas por Projetos" — colunas: `# Agentes`, `Realizadas`, `Recebidas`
- Tabela "Chamadas" — Atendidas / Não Atendidas × Recebidas / Realizadas / Total
- Overview agentes por projeto

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/dashboards/callcenter/` | Dados do dashboard |
| GET | `/panel/agents/active` | Agentes ativos |

#### 3.2 Projetos
**Rota:** `/call-center/projetos`

**Formulário (criar/editar):**
- Nome do projeto
- Status (ativo/inativo)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/callcenter/projects/` | Listar (paginado) |
| POST | `/callcenter/projects/` | Criar |
| GET | `/callcenter/projects/{id}` | Detalhe |
| PUT | `/callcenter/projects/{id}` | Atualizar |
| DELETE | `/callcenter/projects/{id}` | Deletar |
| GET | `/callcenter/projects/list` | Listagem flat (para selects) |

#### 3.3 Pausas
**Rota:** `/call-center/pausas`

**Formulário (criar/editar):**
- Nome da pausa
- Produtiva (sim/não)
- Status (ativo/inativo)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/callcenter/pauses/` | Listar (paginado) |
| POST | `/callcenter/pauses/` | Criar |
| GET | `/callcenter/pauses/{id}` | Detalhe |
| PUT | `/callcenter/pauses/{id}` | Atualizar |
| DELETE | `/callcenter/pauses/{id}` | Deletar |
| GET | `/callcenter/pauses/list` | Listagem flat (para selects) |

#### 3.4 Operadores
**Rota:** `/call-center/operadores`

**Formulário (criar/editar):**
- Nome
- Login
- Senha
- Projeto (select)
- Ramal (select)
- Status (ativo/inativo)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/callcenter/agents/` | Listar (paginado) |
| POST | `/callcenter/agents/` | Criar |
| GET | `/callcenter/agents/{id}` | Detalhe |
| PUT | `/callcenter/agents/{id}` | Atualizar |
| DELETE | `/callcenter/agents/{id}` | Deletar |

#### 3.5 Relatório Analítico
**Rota:** `/call-center/relatorios/analitico`  
**Endpoint:** `GET /callcenter/reports/historic/analytic/`

#### 3.6 Relatório Sintético
**Rota:** `/call-center/relatorios/sintetico`  
**Endpoint:** `GET /callcenter/reports/historic/synthetic/`

#### 3.7 Relatório de Pausas
**Rota:** `/call-center/relatorios/pausas`  
**Endpoint:** `GET /callcenter/reports/pauses/`

#### 3.8 Relatório de Desbloqueios
**Rota:** `/call-center/relatorios/desbloqueios`  
**Endpoint:** `GET /callcenter/reports/unlocks/`

---

### 4. Filas (Queues)
**Rota base:** `/queues`  
**Layout:** `QueueLayout` + `QueueMenu`  
**Perfil:** Admin / User

**Descrição:**  
Módulo de gestão e análise de filas de atendimento telefônico. Monitora chamadas atendidas, abandonadas e tempos médios (TMA, TME, abandono). Inclui gestão de membros por fila e controle de SLA. É o módulo de qualidade: mede se o atendimento está dentro dos padrões contratados.

#### 4.1 Dashboard Filas
**Rota:** `/queues`

**Componentes:**
- Gráfico de chamadas por fila
- Cards: `Atendidas`, `Abandonadas`, `Total`
- Cards de tempo: `TM Espera`, `TM Falado`, `TM Total`, `TM Abandono`
- Gráfico empilhado por fila

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/dashboards/queue/` | Dados do dashboard |

#### 4.2 Gestão de Filas
**Rota:** `/queues/filas`

**Funcionalidades:**
- Listar filas
- Ver membros por fila (modal)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/queues/list/` | Listar filas |
| GET | `/queues/{id}/members/` | Membros da fila |
| GET | `/queue/list-all/` | Todas as filas (para selects) |

#### 4.3 SLA
**Rota:** `/queues/sla`

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/queues/reports/historic/sla/` | Relatório SLA |

---

### 5. Registros de Chamadas
**Rota base:** `/call-records`  
**Layout:** `CallRecordLayout` + `CallRecordMenu`  
**Perfil:** Admin / User

**Descrição:**  
Módulo de histórico completo de chamadas. Registra todas as chamadas — recebidas, realizadas e internas — com protocolo, data, hora, ramal, número, fila, tempos e disposição. Permite ouvir e baixar gravações diretamente na interface. É o módulo de auditoria e compliance: rastreia cada chamada individualmente.

#### 5.1 Dashboard Registros
**Rota:** `/call-records`

**Componentes:**
- Gráfico de chamadas
- Cards: `Recebidas`, `Realizadas`, `Total`, `Atendidas`, `Não Atendidas`

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/dashboards/record/` | Dados do dashboard |

#### 5.2 Chamadas Recebidas
**Rota:** `/call-records/incoming`

**Colunas da tabela:** Protocolo, Data, Hora, Ramal, Número, Fila, Tempo Espera, Tempo Falado, Tempo Total, Disposição, Áudio  
**Filtros:** Data início/fim, Disposição, Busca livre  
**Player de áudio embutido + Download**

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/call/reports/recent/incoming/` | Listar chamadas recebidas |
| GET | `/files/load-record/{fileId}` | Carregar áudio |
| GET | `/files/convert-record/{fileId}` | Converter áudio |
| GET | `/files/download-record/{fileId}` | Download da gravação |

#### 5.3 Chamadas Realizadas
**Rota:** `/call-records/outgoing`

**Colunas:** semelhantes às recebidas  
**Endpoint:** `GET /call/reports/recent/outgoing/`

#### 5.4 Chamadas Internas
**Rota:** `/call-records/internal`

**Colunas:** semelhantes às recebidas  
**Endpoint:** `GET /call/reports/recent/internal/`

---

### 6. Monitoramento
**Rota base:** `/monitoring`  
**Layout:** `MonitoringLayout` + `MonitoringMenu`  
**Perfil:** Admin / User (Overview exclusivo Admin)

**Descrição:**  
Módulo de supervisão em tempo real via WebSocket. Supervisores acompanham ao vivo o status de agentes (pausado, em chamada, disponível, bloqueado), o fluxo de filas (chamadas aguardando, membros) e o estado dos ramais. Supervisores podem intervir: remover pausas, fazer logout forçado, encerrar chamadas e desbloquear agentes. Suporta modo tela cheia para painéis de supervisão.

#### 6.1 Dashboard Monitoramento
**Rota:** `/monitoring`  
**WebSocket:** `/monitoring-dashboard`

**Componentes:**
- Toggle filtro: `Projetos` / `Departamentos`
- Cards de status por projeto (ProjectBox) ou departamento (DepartmentBox)
- Gráfico de eventos (EventChart)
- Modo tela cheia
- Lista de extensões com status

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/dashboards/monitoring/` | Dados iniciais |
| WS | `/monitoring-dashboard` | Atualizações em tempo real |

#### 6.2 Agentes
**Rota:** `/monitoring/agents`  
**WebSocket:** `/monitoring-panel`

**Funcionalidades:**
- Cards de agentes com status em tempo real
- Filtro por turno (Integral / Manhã / Tarde)
- Toggle para exibir não logados
- Ações de supervisor: remover pausa, logout forçado, encerrar chamada, desbloquear

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| WS | `/monitoring-panel` | Status em tempo real |
| POST | `/callcenter/events/unpause` | Remover pausa |
| POST | `/callcenter/events/logout` | Logout forçado |
| POST | `/callcenter/events/call-hangup` | Encerrar chamada |
| POST | `/callcenter/events/unlock` | Desbloquear agente |

#### 6.3 Filas
**Rota:** `/monitoring/queues`  
**WebSocket:** `/queues`

**Componentes:**
- Painel de fila inbound
- Chamadas aguardando (WaitingBody)
- Membros da fila com status
- Overview membros (QueueMembersOverview)
- Sidebar com perfil do agente selecionado

#### 6.4 Ramais
**Rota:** `/monitoring/extensions`

**Componentes:**
- Cards de ramal com status: Disponível, Em Chamada, Em Pausa, DND, Desconectado
- Toggle DND por extensão

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| PUT | `/callcenter/events/toggle-dnd` | Ativar/desativar DND |

#### 6.5 Overview (Admin)
**Rota:** `/monitoring/overview`  
**Perfil:** exclusivo ADMIN

---

### 7. Painel do Operador
**Rota base:** `/operador`  
**Layout:** `AgentLayout`  
**Perfil:** exclusivo AGENTE (sistema de auth separado)

**Descrição:**  
Painel exclusivo para o operador/agente de atendimento. Exibe ramal, projeto e status do softphone em tempo real. Mostra histórico do dia: últimas chamadas, últimos eventos e gráfico de jornada. Inclui mecanismo de bloqueio de tela (Page Lock / Event Lock) que impede o agente de sair sem autorização do supervisor, e seletor de pausas.

**Auth própria:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| POST | `/painel-agentes/login/` | Login agente |
| PUT | `/painel-agentes/logout/` | Logout agente |
| GET | `/painel-agentes/check/` | Verificar sessão |
| GET | `/painel-agentes/profile/` | Perfil agente |
| POST | `/painel-agentes/remove-dnd/` | Remover DND |

#### 7.1 Dashboard do Agente
**Rota:** `/operador/dashboard`

**Componentes:**
- Boas-vindas com nome do agente
- Card Ramal / Card Projeto / Card Status softphone
- Status softphone: Disponível · Em Atendimento · Desconectado · Ocupado · Recebendo · Desconhecido
- ScheduleDisplay (intervalos/breaks)
- LastEvents (últimos eventos do dia)
- LastCalls (últimas chamadas do dia)
- WorkJourneyChart (gráfico de jornada)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/painel-agentes/last-events/` | Últimos eventos |
| GET | `/painel-agentes/last-calls/` | Últimas chamadas |

#### 7.2 Seletor de Pausas
**Componente:** `PauseSelector` (no menu do agente)

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/painel-agentes/pause-list/{id}/` | Pausas disponíveis |
| POST | `/painel-agentes/pause/` | Iniciar pausa |
| POST | `/painel-agentes/unpause/` | Encerrar pausa |

#### 7.3 Page Lock / Event Lock
**Componentes:** `PageLockModal`, `EventLockModal`

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| POST | `/painel-agentes/unlock/` | Desbloquear (page lock) |
| POST | `/painel-agentes/unlock-request/` | Solicitar desbloqueio (event lock) |

#### 7.4 Lista Telefônica (no painel do agente)
**Endpoint:** `GET /painel-agentes/phone-list`

---

### 8. Administração Geral

#### 8.1 Usuários
**Rota:** `/users`  
**Perfil:** exclusivo ADMIN

**Descrição:**  
Gerenciamento dos usuários do painel administrativo. Cada usuário tem grupo/role, projetos e departamentos associados, e status ativo/inativo.

**Colunas:** Nome, Grupo, Ativo, Projetos, Departamentos  
**Formulário:** Nome, Login, Senha, Grupo, Projetos (multiselect), Departamentos (multiselect), Ativo

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/users/` | Listar (paginado) |
| POST | `/users/` | Criar |
| GET | `/users/{id}` | Detalhe |
| PUT | `/users/{id}` | Atualizar |
| DELETE | `/users/{id}` | Deletar |

#### 8.2 Lista Telefônica (admin)
**Rota:** `/phone-list`

**Colunas:** Nome, Telefone (+ ramal), Email  
**Formulário:** Nome, Telefone, Ramal, Email

**Endpoints:**
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/phone-list/` | Listar (paginado) |
| POST | `/phone-list/` | Criar |
| GET | `/phone-list/{id}` | Detalhe |
| PUT | `/phone-list/{id}` | Atualizar |
| DELETE | `/phone-list/{id}` | Deletar |

#### 8.3 Sistema
| Método | Endpoint | Propósito |
|--------|----------|-----------|
| GET | `/system/reload-core` | Recarregar núcleo (exclusivo ADMIN) |
| GET | `/auth/check/` | Verificar sessão admin |
| POST | `/auth/login/` | Login admin |
| PUT | `/auth/logout/` | Logout admin |
| GET | `/auth/profile/` | Perfil admin |

---

## Resumo de Endpoints por Categoria

| Categoria | Total de endpoints |
|-----------|-------------------|
| Autenticação (admin + agente) | 9 |
| PABX | 8 |
| Call Center | 12 |
| Filas | 5 |
| Registros de Chamadas | 7 |
| Monitoramento (HTTP + WS) | 8 |
| Painel do Agente | 10 |
| Usuários | 5 |
| Lista Telefônica | 5 |
| Sistema | 1 |
| **Total** | **~70** |

---

## WebSockets Ativos

| Canal | Rota que consome | Propósito |
|-------|-----------------|-----------|
| `/monitoring-dashboard` | `/monitoring` | Dashboard monitoramento em tempo real |
| `/monitoring-panel` | `/monitoring/agents` | Status dos agentes em tempo real |
| `/queues` | `/monitoring/queues` | Filas em tempo real |
| `NEXT_PUBLIC_AGENT_WS_URL` | `/operador/dashboard` | Painel do agente em tempo real |

---

*Referência gerada automaticamente — não editar manualmente. Base para planejamento da nova versão visual do EzCall.*
