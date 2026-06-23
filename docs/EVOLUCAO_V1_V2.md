# EzCall — Evolução do Frontend: v1 → v2

> Comparação entre **`ez-call-front`** (legado, "v1") e **`ez-call-frontend`** (atual, "v2").
> Documento conciso para públicos técnico **e** executivo. Atualizado em 2026-06-15.
> Escopo: frontend + novas capacidades funcionais que o v2 habilitou.

---

## 1. Resumo executivo

O v2 **não é uma atualização incremental — é uma reescrita completa da camada de interface** sobre o mesmo backend e o mesmo produto (call center + PABX). Em uma frase: a mesma operação, com uma base de código moderna, testável, padronizada e com várias telas/fluxos novos.

**Ganhos de alto nível:**

- **Produto mais completo para o operador e para a gestão** — novas telas (Relatório Operacional, Resumos por departamento/projeto/fila, Lead 360 do discador, Saúde do Processamento) e um painel do operador redesenhado em tempo real.
- **Manutenção mais barata e mais segura** — código tipado (TypeScript), validação de formulários padronizada (Zod), testes/verificação automatizados (Playwright) e um **design system governado** (Storybook). O v1 não tinha nada disso.
- **Menos risco de segurança e obsolescência** — o v1 carrega dependências antigas (ex.: `axios 0.21` de 2020, `moment` depreciado, `swr 1`); o v2 usa versões atuais e mantidas.
- **Consistência visual e de comportamento** — no v1 cada tela montava seus próprios componentes; no v2 tudo sai de um catálogo único de componentes e tokens de design.

**TL;DR:**

| Dimensão | v1 (`ez-call-front`) | v2 (`ez-call-frontend`) |
|---|---|---|
| Framework | Next.js 13 — **Pages Router** | Next.js 16 — **App Router** (route groups) |
| Linguagem | JavaScript (~99% `.js`, sem tipos) | **TypeScript** strict-first |
| Base de UI | DaisyUI + Headless UI | **Radix UI + padrão shadcn** |
| Design system | Inexistente (componentes ad-hoc) | **Storybook + tokens + MCP server** |
| Testes | Nenhum | **Playwright** + a11y no Storybook |
| Estado de manutenção | Legado, frágil | Moderno, governado |

---

## 2. Stack e arquitetura — antes/depois

| Camada | v1 | v2 | Por que mudou |
|---|---|---|---|
| **Framework/Router** | Next.js 13, Pages Router (`src/pages`) | Next.js 16, App Router com route groups `(auth)` / `(protected)` / `(agent)` | Layouts aninhados, separação de áreas (público/admin/operador) e Server Components |
| **Linguagem** | JavaScript (`tsconfig` `strict:false`) | TypeScript strict | Type-safety, refactors seguros, autocompletar |
| **UI primitives** | DaisyUI + `@headlessui/react` | `@radix-ui/*` (21 pacotes) sob padrão shadcn | Acessibilidade nativa, controle total de estilo |
| **Composição de estilo** | Classes Tailwind soltas | `class-variance-authority` + `tailwind-merge` + `clsx` | Variantes por prop, sem conflito de classes |
| **Ícones** | `react-icons` | `lucide-react` | Conjunto coeso e leve |
| **Gráficos** | ApexCharts | **Recharts** + tokens de cor canônicos (`chart-colors.ts`) | Cores padronizadas por desfecho, gráfico por hora |
| **Formulários** | `react-hook-form` (sem schema) | `react-hook-form` + **Zod** + `@hookform/resolvers` | Validação schema-first reaproveitável |
| **Datas** | `moment` + `moment-timezone` (depreciado) | `date-fns` + formatters TZ-aware próprios | Bundle menor, lib mantida, fuso correto |
| **Toasts** | `react-hot-toast` | `sonner` (wrapper em `lib/toast.ts`) | API mais simples e consistente |
| **Tabelas** | `react-table` v7 | `DataTable` compound próprio (`Root/Header/Body/Row/Cell`) | Padrão único de listagem |
| **Modais/alertas** | `sweetalert2` | `Dialog`/`AlertDialog` Radix | Coerência com o design system |
| **HTTP / data fetching** | `axios 0.21` + SWR v1 | `ApiService` (fetch + Bearer) + **SWR v2** | Segurança (axios antigo) e cache moderno |
| **Estado** | Misto: Context + Zustand + SWR | Padrão único: SWR (data) + Contexts de auth/tema | Menos dispersão de padrões |
| **Máscaras** | `react-number-format` / `react-phone-number-input` | `@maskito/*` | Máscaras avançadas (CPF/CNPJ/telefone) |
| **Extras** | `reactflow`, `react-ace`, `swiper`, `react-joyride` | `cmdk` (command palette), `@dnd-kit` (drag-and-drop), `react-easy-crop` | Conjunto alinhado às telas reais do v2 |

---

## 3. Arquitetura de código (técnico)

**v1 — monolítico e implícito:**
- Tudo sob `src/pages` (rotas) + `src/components` (~193 componentes ad-hoc) + alguns hooks.
- Sem fronteira clara entre "página", "feature" e "componente reutilizável".
- Auth via cookie `EZCALL` (`nookies`) e hook `useAuth()`; eventos globais via `window.dispatchEvent` (ex.: 2FA).

**v2 — camadas explícitas:**
- **`app/`** — só roteamento e layouts (App Router, route groups por audiência).
- **`views/`** — uma página nomeada por rota (`Dashboard.tsx`, `Discador.tsx`…).
- **`modules/`** — features por domínio (`dialer/`, `call-center/`, `pbx/`, `queues/`, `operator/`, `monitoring/`…).
- **`components/`** — UI reutilizável: `ui/` (primitivos shadcn, somente leitura) + wrappers catalogados (50+) + `Form/Fields` (19 campos). **Regra:** views importam só do barrel `@/components`, nunca `ui/*` direto.
- **`hooks/`** (~48) — padrão `use-*-list` / `use-*-actions` sobre `useGenericData`; mutations moram no hook, não na view.
- **`lib/`** — `api/` (18 serviços), `formatters`, `masks`, `permissions`, `preferences` (estado de UI por usuário), `presentation` (modo demo).
- **`types/`** (19 arquivos) e validações Zod (`*-validation.ts`) por feature.
- Auth com **dois providers paralelos** (admin e operador) + token Bearer; cookie `EZCALL` mantido para o handshake do WebSocket.

**Design system governado (não existia no v1):**
- **Storybook** com ~59 stories (UI base, componentes, campos de formulário, tokens, padrões) + addon de acessibilidade.
- **Tokens** em `tailwind.config.ts` / `globals.css` / `design-system.config.json`.
- **MCP server** próprio (`list_components`, `get_component`, `get_design_tokens`, `get_screenshot`) para consulta automatizada do catálogo.
- Documentação canônica: `CLAUDE.md`, `AGENTS.md` e `docs/` (PERMISSIONS, MONITORING_RULES, CHART_COLORS, PREFERENCES, etc.).

---

## 4. Experiência do usuário / UI — antes/depois

- **Tempo real**: v1 consumia WebSocket só no monitoramento (`react-use-websocket`); v2 tem hooks dedicados por contexto — `useMonitoringPanel` (admin), `useQueuesMonitoring` (filas) e `useAgentSocket` (operador) — com **updates otimistas** (ação aplica na hora, o WS reconcilia).
- **Consistência**: badges de status/tipo de chamada, player de áudio, rankings e cartões de KPI agora vêm de componentes comuns (`modules/common`) com cores por desfecho padronizadas — no v1 cada tela resolvia do seu jeito.
- **Acessibilidade**: primitivos Radix (foco, teclado, ARIA) + verificação a11y no Storybook.
- **Preferências por usuário**: filtros, ordenação e toggles persistem por usuário (`usePreference`) — recurso ausente no v1.
- **Modo Apresentação (demo)**: o v2 simula WS e dados em memória (IndexedDB) para demonstração/treinamento sem backend real — não existia no v1.

---

## 5. Novas capacidades funcionais do v2

Telas e fluxos que **não existiam** (ou eram muito mais rasos) no v1:

| Capacidade | O que entrega |
|---|---|
| **Painel do operador 2 colunas** | Dashboard (jornada, KPIs, resumo do dia) + *rail* fixo com **Agendadas** (callbacks do discador) e **Chamadas de hoje** frescas, com tabulação inline |
| **Notificação de chamada do discador** | Card fixo no operador (toque → atende → modal de tabulação), com fluxo de fases e supressão de toast genérico |
| **Relatório Operacional (Call Center)** | Jornada do agente: logado/livre/pausa/ocupação/TMA/TMO, em modo consolidado ou por período |
| **Resumos agregados** | Resumo por **departamento**, **projeto** e **fila** (KPIs, jornada, ranking clicável, status ao vivo) — além dos resumos por operador/ramal |
| **Lead 360 (discador)** | SlideOver com dados do lead + histórico de tentativas (timeline) e edição de tabulação; exportação XLSX |
| **Janela de operação da campanha** | Vigência + horário + situação derivada (em operação / aguardando horário / encerrada) calculada no fuso correto |
| **Saúde do Processamento** | Observabilidade do pipeline de relatórios: gráfico 30d, log de execuções, erros ativos/resolvidos, reprocessar data |
| **Dashboards frescos** | KPIs calculados de `call_processed` com gráfico por hora e cartão atendidas/não-atendidas |
| **Gating de módulos** | Sidebar/rail mostram só os módulos contratados (pbx/callcenter/dialer), ao vivo |
| **Guias internos** | `/style-guide` e `/form-guide`: catálogo navegável de componentes e campos (ferramenta de DX) |

> Todas as áreas clássicas do v1 (Dashboard, Monitoramento, Call Records, Filas/SLA, PABX, Call Center, Discador, Usuários, Phone List) seguem presentes no v2, em geral com mais profundidade.

---

## 6. Qualidade, manutenção e riscos

**Dívida técnica do v1 que o v2 elimina:**
- Sem tipos (`tsconfig strict:false`, ~99% `.js`) → erros só em runtime.
- Sem testes nem Storybook → regressões difíceis de pegar.
- Dependências antigas: `axios 0.21` (risco de segurança), `moment` (depreciado), `swr 1`, `react-table 7`.
- Padrões de estado misturados (Context + Zustand + SWR) e componentes monolíticos.

**O que o v2 acrescenta:**
- TypeScript strict + Zod em todos os formulários.
- Playwright para verificação funcional; a11y automatizado no Storybook.
- Dependências atuais e mantidas; um único padrão de data fetching/estado.
- Documentação de governança (`CLAUDE.md`/`AGENTS.md`/`docs/`) que reduz o custo de onboarding.

---

## 7. Pontos de atenção / paridade

- **URLs em inglês**: o v2 padronizou rotas em inglês (`/pbx`, `/call-center`, `/dialer`) com rótulos em PT-BR; o `/operador` legado redireciona para `/operator/login`. Links/bookmarks antigos do v1 podem precisar de ajuste.
- **Possível lacuna de paridade a confirmar**: o v1 tinha a área `/routes` (editor de fluxo/IVR baseado em `reactflow`) e um editor de scripts (`react-ace`). Essas telas **não** aparecem no mapa do v2 nem suas libs constam do `package.json`. Antes de aposentar o v1, **confirmar** se esse fluxo de roteamento/IVR foi migrado, substituído ou ficou de fora intencionalmente.
- **Autenticação**: o modelo mudou de cookie (`nookies`) para token Bearer + cookie `EZCALL` só no handshake do WebSocket — integrações externas que dependiam do cookie de sessão devem ser revisadas.

---

### Apêndice — números de referência

| Métrica | v1 | v2 |
|---|---|---|
| Next.js | 13.0.3 | 16.2.7 |
| React | 18 | 19 |
| Arquivos em `src/` | ~262 (quase todos `.js`) | TypeScript, separado em `app`/`views`/`modules`/`components`/`hooks`/`lib`/`types` |
| Stories Storybook | 0 | ~59 |
| Pacotes Radix UI | 0 | 21 |
| Cobertura de testes | 0 | Playwright (verificação funcional) |
