# Reestruturação do Sidebar — Organização e Nomenclatura

**Data:** 2026-06-13
**Status:** Aprovado (aguardando review do spec)
**Escopo:** Frontend (`ez-call-frontend`). Reorganização do menu lateral + merge das 3 páginas de registros de chamada em uma única view com abas.

## Objetivo

Padronizar o sidebar em torno do conceito de **Relatórios** por módulo e renomear **"Dashboard" → "Visão Geral"** em todos os módulos. Onde faz sentido (PABX, Call Center, Filas, Registros), a Visão Geral passa a viver **dentro** do acordeon "Relatórios"; onde não faz (Discador, Monitoramento), permanece no topo, apenas renomeada.

Não é uma mudança de produto/comportamento de dados — é organização de navegação e nomenclatura. A **única mudança de código de feature** é o merge das 3 páginas de Registros (`Recebidas/Realizadas/Internas`) em uma view única com abas.

## Estado atual (referência)

`src/config/nav.ts` → `adminNavGroups`:

| Grupo | Itens hoje |
|---|---|
| *(topo)* | Home |
| PABX | Dashboard `/pbx` · Departamentos · Ramais · Relatórios → {Analítico, Sintético} |
| Call Center | Dashboard `/call-center` · Projetos · Pausas · Operadores · Relatórios → {Analítico, Sintético, Operacional, Pausas, Desbloqueios} |
| Discador | Dashboard `/dialer` · Campanhas |
| Filas | Dashboard `/queues` · Filas `/queues/manage` · SLA `/queues/sla` |
| Registros | Dashboard `/call-records` · Recebidas · Realizadas · Internas |
| Monitoramento | Dashboard `/monitoring` · Agentes · Filas · Ramais |

Mecânica relevante do `Sidebar.tsx`:
- **Item-pai com `children` NÃO navega** — clicar só alterna expand/collapse. Estado persistido por usuário via `usePreference("ui.sidebar.expanded.<href>", false)` → **default fechado**.
- **Auto-expand:** `isOpen = expanded || hasActiveChild`. Quando o pathname casa com a rota de um filho, o acordeon abre sozinho e o filho fica destacado.
- **`isItemActive` (linhas 318-325):** rota com 2 segmentos (ex. `/pbx`, `/call-center`, `/queues`) é tratada como "module dashboard" → casa por **igualdade exata**; pai-acordeon (ex. `/pbx/reports`) casa por `startsWith(href + "/")`.
- **Filtro de visibilidade (`getVisibleNavGroups`):** o item-pai precisa passar no próprio `isItemVisible` (incluindo `requires`) **antes** de filtrar os filhos; depois o pai é mantido só se restar ≥1 filho visível.

## Estrutura final (alvo)

```
(topo)
  Home

PABX                                    [grupo: module pbx + requires pbx]
  Departamentos          → /pbx/departments
  Ramais                 → /pbx/extensions
  Relatórios             ▸ (acordeon; SEM requires no pai)
     Visão Geral         → /pbx                       (sem requires)
     Sintético           → /pbx/reports/synthetic     (requires reports)
     Analítico           → /pbx/reports/analytic      (requires reports)

Call Center                             [grupo: module callcenter + requires callcenter]
  Projetos               → /call-center/projects
  Pausas                 → /call-center/pauses
  Operadores             → /call-center/agents
  Relatórios             ▸ (SEM requires no pai)
     Visão Geral         → /call-center               (sem requires)
     Sintético           → /call-center/reports/synthetic    (requires reports)
     Analítico           → /call-center/reports/analytic      (requires reports)
     Operacional         → /call-center/reports/operational   (requires reports)
     Pausas              → /call-center/reports/pauses         (requires reports)
     Desbloqueios        → /call-center/reports/unlocks        (requires reports)

Filas                                   [grupo: requires queues]
  Filas                  → /queues/manage
  Relatórios             ▸ (NOVO acordeon; SEM requires no pai)
     Visão Geral         → /queues                    (sem requires)
     SLA                 → /queues/sla                 (requires reports)

Registros                               [grupo: requires reports] — ACHATADO
  Visão Geral            → /call-records
  Chamadas               → /call-records/calls         (NOVO: 1 view com abas)

Discador                                [grupo: module dialer + requires dialer]
  Visão Geral            → /dialer                     (ex-Dashboard, só rename)
  Campanhas              → /dialer/campaigns

Monitoramento                           [grupo: requires monitor]
  Visão Geral            → /monitoring                 (ex-Dashboard, só rename)
  Agentes                → /monitoring/agents
  Filas                  → /monitoring/queues
  Ramais                 → /monitoring/extensions
```

## Decisões de design

### 1. "Visão Geral" dentro de Relatórios sem exigir `reports`

Para PABX, Call Center e Filas, a Visão Geral é um **filho** do acordeon "Relatórios", mas **não pode** herdar a permissão `reports` (decisão do usuário: visibilidade do dashboard idêntica à de hoje).

Implementação no `nav.ts`:
- **Remover `requires: "reports"` do item-pai "Relatórios".**
- Manter `requires: "reports"` em **cada filho-relatório** (Sintético, Analítico, Operacional, Pausas, Desbloqueios, SLA).
- O filho **Visão Geral** não tem `requires`.

Consequência (intencional): usuário **sem** a permissão `reports`, mas com o módulo, vê o acordeon "Relatórios" contendo **apenas** "Visão Geral" (os relatórios reais são filtrados). Usuário **com** `reports` vê tudo. A visibilidade do dashboard é exatamente a de hoje, em que o item "Dashboard" não tinha `requires`.

Em **Registros** o grupo inteiro já tem `requires: "reports"` no nível do grupo, então não há conflito — Visão Geral e Chamadas seguem gated pelo grupo, como hoje.

### 2. Rotas preservadas (5 módulos)

PABX, Call Center, Filas, Discador e Monitoramento: **puro relabel + re-aninhamento de menu**. As rotas das Visões Gerais continuam `/pbx`, `/call-center`, `/queues`, `/dialer`, `/monitoring`. Nenhuma página é movida ou criada nesses módulos.

`isItemActive` já trata corretamente:
- Visão Geral filho com href de 2 segmentos (ex. `/pbx`) → casa por igualdade exata → destaca só em `/pbx`.
- Pai "Relatórios" (`/pbx/reports`) → casa por `startsWith` → não conflita com `/pbx`.
- Estando em `/pbx`, `hasActiveChild` fica `true` → o acordeon "Relatórios" auto-expande e destaca "Visão Geral".

### 3. Ordem dos filhos de Relatórios

Ordem alvo: **Visão Geral → Sintético → Analítico** (e, no CC, depois Operacional → Pausas → Desbloqueios). Hoje a ordem é Analítico → Sintético; será invertida conforme o pedido.

### 4. Acordeons "Relatórios" fechados por default

Mantém o comportamento atual (`usePreference` default `false`). A Visão Geral fica a "1 expand + 1 clique" quando o usuário não está na rota dela; quando está, o auto-expand já a revela. **Sem** alteração na mecânica do `Sidebar.tsx`.

### 5. Registros → "Chamadas" (navegação por abas, SEM merge)

> **Correção 2026-06-13:** a primeira tentativa fundiu as 3 views numa só. **Errado** — `CallRecordTable` e `CallRecordsFilters` recebem um prop `variant` (`incoming`/`outgoing`/`internal`) que muda as colunas e os filtros: **só Entrada mostra a coluna/filtro "Fila"** (e só Entrada envia `queue` ao backend). Uma view única sem passar `variant` por aba mostraria a coluna Fila em Saída/Interna (errado). Decisão revista: **manter as 3 páginas/views como estavam**, cada uma com seu `variant`, e apenas **adicionar uma navegação por abas** entre elas.

- **As 3 views permanecem** (`CallRecordsIncoming/Outgoing/Internal`), cada uma chamando seu hook (`useIncoming/Outgoing/InternalCallRecords`) e passando `variant="incoming|outgoing|internal"` para `CallRecordTable` **e** `CallRecordsFilters` (preserva a coluna/filtro Fila só em Entrada).
- **Navegação por abas** = componente catalogado `CallRecordsSubNav` (um `SubNav` route-based) com pills **Entrada → `/call-records/incoming`**, **Saída → `/call-records/outgoing`**, **Interna → `/call-records/internal`**, renderizado logo abaixo do `PageHeader` em cada uma das 3 views. Highlight do ativo por `pathname`.
- **Título uniforme "Chamadas"** nas 3 (em vez dos antigos "Recebidas/Realizadas/Internas") para a tela ler como uma seção "Chamadas" com abas de tipo — evita o conflito "Recebidas" (título) × "Entrada" (aba). As tabelas/filtros (as "particularidades") ficam **idênticas ao que eram**.
- **Visão Geral** de Registros continua sendo `/call-records` (view `CallRecords.tsx`, inalterada).

#### Roteamento

- **Rotas mantidas** `/call-records/{incoming,outgoing,internal}` (as 3 pages permanecem). **Não há** rota `/call-records/calls` nem redirects.
- **Sidebar "Chamadas" → `/call-records/incoming`** (tipo default = Entrada). As abas na página trocam o tipo. Quirk menor: o item "Chamadas" do sidebar só destaca em `/call-records/incoming` (em outgoing/internal a aba ativa fica clara pelo `SubNav`); se quiser highlight perfeito, mover as 3 rotas para `/call-records/calls/{incoming,...}` e apontar "Chamadas" → `/call-records/calls`.
- **Downloads** seguem por `callRecordsDownloadUrl(variant, filters)` (endpoint da API), inalterados.

#### Labels

Abas usam **"Entrada / Saída / Interna"** (decisão do usuário).

## Arquivos afetados

| Arquivo | Ação |
|---|---|
| `src/config/nav.ts` | Reestrutura `adminNavGroups` (rename Dashboard→Visão Geral; mover/aninhar; remover `requires` do pai Relatórios; criar Relatórios em Filas; achatar Registros → {Visão Geral, Chamadas→`/call-records/incoming`}) |
| `src/views/CallRecords{Incoming,Outgoing,Internal}.tsx` | **Mantidas** (cada uma com seu `variant`); título → "Chamadas"; `<CallRecordsSubNav/>` adicionado abaixo do header |
| `src/app/(protected)/call-records/{incoming,outgoing,internal}/page.tsx` | **Mantidas** |
| `src/components/SubNav.tsx` | `CallRecordsSubNav` = abas Entrada/Saída/Interna (route-based) |

`CallRecords.tsx` (dashboard/Visão Geral), `call-record-table.tsx`, `call-records-filters.tsx`, `use-call-records.ts`, `lib/api/call-records.ts` e `next.config.mjs` **não mudam**. (Não há view `CallRecordsCalls` nem rota `/call-records/calls`.)

## Não-objetivos (YAGNI)

- Não mexer na mecânica do `Sidebar.tsx` (sem parent-navega, sem default-expand).
- Não criar a "view nova de monitoramento de Chamadas ao vivo" (o "Chamadas" do rascunho em Monitoramento era engano — fica "Ramais").
- Não renomear rotas dos 5 módulos preservados.
- Não tocar em backend nem em permissões do `ez-call-api`.

## Verificação

- `npx tsc --noEmit` limpo (gate obrigatório).
- Playwright/visual: sidebar renderiza a árvore-alvo; cada Visão Geral abre o dashboard correto; acordeon auto-expande na rota do filho; em Registros → Chamadas, o `SubNav` (Entrada/Saída/Interna) navega entre `/call-records/{incoming,outgoing,internal}` e **só Entrada mostra a coluna/filtro Fila**; download por tipo mantém a variant correta.
- Verificar visibilidade com usuário só-do-módulo (sem `reports`): acordeon "Relatórios" mostra só Visão Geral em PABX/CC/Filas.

## Notas

- O repositório **não é git** (workspace de produção montado). Não há commit do spec; o arquivo fica versionado só em disco, conforme convenção do projeto.
