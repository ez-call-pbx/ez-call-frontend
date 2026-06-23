# Central de Ajuda Contextual — Design

> **Data:** 2026-06-18
> **Status:** Aprovado (brainstorming) — pendente plano de implementação
> **Escopo:** `ez-call-frontend` (Next.js 14 App Router)
> **Área:** Admin + Painel do Operador

## 1. Problema

Hoje o botão de interrogação no header (admin) é um `<a target="_blank">` que abre uma
URL externa genérica (`https://apps.ezsoft.com.br/ezcall/central-ajuda/`) — ver
[`src/components/Layout.tsx`](../../../src/components/Layout.tsx) linhas ~263-278.

É genérico demais. Queremos uma **ajuda contextual e didática**: ao clicar no `?`, abre um
SlideOver com a explicação **da tela/contexto atual** — o que ela é, o que cada card/gráfico
significa, o que cada filtro faz, glossário de termos e nuâncias do sistema. Cobre também
**formulários e modais**.

Requisito explícito do produto: o conteúdo deve ser **centralizado** (um lugar único e
organizado), nunca espalhado junto aos componentes.

## 2. Decisões de design (fechadas no brainstorming)

| # | Decisão | Escolha |
|---|---------|---------|
| 1 | Modelo de conteúdo | **Esquema TS tipado por seções** (não markdown livre) |
| 2 | Organização de arquivos | **Diretório `src/help/`**: 1 arquivo de conteúdo por módulo + **índice central** (`index.ts`) que monta o registro `rota → conteúdo` |
| 3 | Ajuda em modais/forms | **Botão único sensível ao contexto** — o `?` do header mostra a ajuda do contexto atual (modal aberto vence; senão, a da página). Modais registram sua chave via hook (`HelpProvider`) |
| 4 | Faseamento da escrita | **Infra completa + 1 fatia vertical exemplar** (padrão ouro a validar; resto preenchido replicando) |
| 5 | Cobertura | **Admin + Operador** desde o início (framework cobre as duas áreas) |
| 6 | Busca textual | **Fase 2** (fora da v1) |
| 7 | Link externo antigo | **Mantido** no rodapé do SlideOver como fallback (`externalUrl`) — nada se perde |

## 3. Ativos existentes reaproveitados

- **[`SlideOver`](../../../src/components/SlideOver.tsx)** (catalogado): container lateral com
  header (título/subtítulo) + scroll + larguras `md`/`lg`/`xl`/`xxl`. Já resolve foco/portal/
  z-index dentro de Dialogs. **A Central é construída sobre ele** — não criamos UI base nova.
- **[`InfoHint`](../../../src/components/InfoHint.tsx)**: ícone `?` com tooltip ao lado de
  labels (ajuda pontual de campo). É o "irmão pequeno"; a Central é o "irmão grande" (tela
  inteira). Coexistem.
- **[`nav.ts`](../../../src/config/nav.ts)**: catálogo de rotas (todas em inglês,
  root-relative). Referência para as chaves do registro de ajuda.
- **[`HelpWidget.tsx`](../../../src/components/HelpWidget.tsx)**: **código morto** (não montado
  em lugar nenhum) — mockup antigo de chat/ticket. **Será removido** nesta entrega.

## 4. Arquitetura

```
src/help/
  schema.ts          ← tipos do conteúdo (HelpEntry e sub-tipos)
  index.ts           ← REGISTRO ÚNICO: spread de todos os módulos → Record<key, HelpEntry>
  resolve.ts         ← resolveHelpKey(pathname, search) → normaliza rota dinâmica e casa
  help-provider.tsx  ← React context (pilha de contexto de modais + estado aberto/fechado)
  help-slideover.tsx ← renderer das seções (consome SlideOver catalogado)
  help-trigger.tsx   ← botão "?" reutilizável (header admin + header operador)
  content/
    home.ts  pbx.ts  call-center.ts  dialer.ts  queues.ts
    monitoring.ts  records.ts  settings.ts  operator.ts  modals.ts
```

`index.ts` faz `{ ...homeHelp, ...pbxHelp, ...callCenterHelp, ... }` → **um único registro**.
Editar a ajuda do discador (`content/dialer.ts`) nunca conflita com a do PABX. Espelha o
padrão `src/lib/api/*.ts` que o projeto já usa.

### 4.1 Schema do conteúdo (`schema.ts`)

Só `overview` é obrigatório. O renderer mostra **apenas as seções presentes** — uma listagem
simples tem `overview` + `filters`; um dashboard tem `cards` + `charts`; um modal tem `fields`.

```ts
export interface HelpCardDoc {
  /** Rótulo exato do card como aparece na tela. Ex.: "% Logado". */
  label: string;
  /** O que o card significa, em linguagem do usuário. */
  description: string;
  /** Opcional: como o valor é calculado. Ex.: "Tempo logado ÷ jornada × 100". */
  formula?: string;
}

export interface HelpChartDoc {
  title: string;
  description: string;
  /** O que cada série/cor representa. */
  series?: { label: string; meaning: string }[];
}

export interface HelpFilterDoc {
  label: string;
  description: string;
}

export interface HelpFieldDoc {
  label: string;
  description: string;
  required?: boolean;
}

export interface HelpGlossaryTerm {
  term: string;       // ex.: "TMA"
  definition: string; // ex.: "Tempo Médio de Atendimento..."
}

export interface HelpRelatedModal {
  key: string;   // chave de outro HelpEntry, tipicamente "modal:*"
  label: string; // nome amigável do modal
}

export interface HelpEntry {
  /** Chave canônica. Ex.: "/call-center/projects/[id]/summary" ou "modal:campaign-form". */
  key: string;
  /** Título exibido no header do SlideOver. */
  title: string;
  subtitle?: string;
  /** OBRIGATÓRIO — o que é a tela/modal e para que serve. Pode ter \n para parágrafos. */
  overview: string;
  cards?: HelpCardDoc[];
  charts?: HelpChartDoc[];
  filters?: HelpFilterDoc[];
  fields?: HelpFieldDoc[];          // para forms/modais
  glossary?: HelpGlossaryTerm[];
  tips?: string[];                  // nuâncias / gotchas / dicas
  relatedModals?: HelpRelatedModal[];
  externalUrl?: string;             // artigo na central externa (default global aplicado)
}
```

**Texto é plano** (sem markdown — decisão #1). Parágrafos via `\n`. Ênfase/links ficam a cargo
do renderer (que pode quebrar `\n` em `<p>`), não de sintaxe embutida.

### 4.2 Registro (`index.ts`)

```ts
import type { HelpEntry } from "./schema";
import { homeHelp } from "./content/home";
import { pbxHelp } from "./content/pbx";
// ... demais módulos

export const helpRegistry: Record<string, HelpEntry> = {
  ...homeHelp,
  ...pbxHelp,
  ...callCenterHelp,
  ...dialerHelp,
  ...queuesHelp,
  ...monitoringHelp,
  ...recordsHelp,
  ...settingsHelp,
  ...operatorHelp,
  ...modalsHelp,
};
```

Cada `content/*.ts` exporta um `Record<string, HelpEntry>` chaveado pela chave canônica.

### 4.3 Chaveamento (`resolve.ts`) — o "cérebro"

`resolveHelpKey(pathname, searchParams)` resolve a chave da **rota** (a parte de modal é
resolvida no provider, ver 4.4). Ordem do mais específico ao mais genérico:

1. **Aba**: se há `?tab=X` e existe a chave `${pattern}?tab=X` no registro, ela vence.
2. **Rota dinâmica → padrão**: `usePathname()` é casado contra os **padrões** do registro.
   Cada chave que contém `[id]`/`[extension]`/`[...]` vira regex (`[^/]+`). Ex.:
   `/dialer/campaigns/123` casa `/dialer/campaigns/[id]`. Assim **todas as campanhas
   compartilham uma ajuda só** — chavear por ID seria inviável.
3. **Rota estática**: match direto.
4. **Sem match** → retorna `null`. O renderer mostra estado vazio gentil + link externo.

**Notas técnicas:**
- `usePathname()` no Next **já remove o `basePath`** (`/ezcall` em prod). As chaves do registro
  são root-relative (ex.: `/pbx/extensions`) e casam em dev e prod sem ajuste — alinhado com a
  regra de "paths root-relative" do projeto.
- O matcher pré-compila os padrões dinâmicos uma vez (memo no módulo), não a cada render.
- Especificidade: padrões estáticos têm prioridade sobre dinâmicos quando ambos casariam (raro;
  resolvido ordenando candidatos por número de segmentos literais desc.).

### 4.4 HelpProvider (`help-provider.tsx`)

React context montado **alto na árvore** para cobrir admin e operador. Expõe:

```ts
interface HelpContextValue {
  isOpen: boolean;
  openHelp: () => void;
  closeHelp: () => void;
  /** Chave efetiva: topo da pilha de modais ?? chave resolvida pela rota. */
  activeKey: string | null;
  /** Permite o SlideOver navegar entre ajudas (ex.: clicar num "modal relacionado"). */
  setOverrideKey: (key: string | null) => void;
  /** Usados pelo hook useHelpContext (não chamados diretamente em views). */
  pushModalKey: (key: string) => void;
  popModalKey: (key: string) => void;
}
```

- **Pilha de modais**: array de chaves. Modais aninhados empilham; **o topo vence**. A chave
  efetiva = `overrideKey ?? topoDaPilha ?? resolveHelpKey(pathname, search)`.
- **`overrideKey`** (navegação interna da ajuda, ex.: clicar num "modal relacionado") é
  **resetado para `null`** ao fechar o SlideOver **e** a cada mudança de `pathname` — assim a
  ajuda sempre volta ao contexto real na próxima abertura.
- Hook **`useHelpContext(key)`** — 1 linha dentro de cada modal:

  ```ts
  function useHelpContext(key: string) {
    const { pushModalKey, popModalKey } = useHelp();
    useEffect(() => {
      pushModalKey(key);
      return () => popModalKey(key);
    }, [key]);
  }
  ```

  Modal **sem** o hook simplesmente cai na ajuda da página — nunca quebra.
- **Ponto de montagem**: o provider precisa envolver tanto o layout admin quanto o do operador.
  Montar no root layout (`src/app/layout.tsx`) cobre os dois com um único provider e mantém o
  estado global. (Confirmar no plano que o root layout é client-safe para isso; se não, montar
  em cada layout de área.)

### 4.5 Botão `?` (`help-trigger.tsx`)

Componente `<HelpTrigger />` (ícone `HelpCircle`, `variant="ghost"`, `size="icon"`) que chama
`openHelp()`.

- **Admin**: substitui o `<a target="_blank">` em
  [`Layout.tsx`](../../../src/components/Layout.tsx) (~l.263-278) por `<HelpTrigger />`.
- **Operador**: adiciona `<HelpTrigger />` no header do painel em
  [`operator-dashboard.tsx`](../../../src/modules/operator/operator-dashboard.tsx) (~l.190-338),
  ao lado do dropdown Perfil/Tema/Sair.
- A URL externa antiga **não se perde** — vira o `externalUrl` (default global) exibido no
  rodapé do SlideOver: "Ver na Central de Ajuda completa ↗".

### 4.6 Renderer (`help-slideover.tsx`)

Consome `activeKey` → `helpRegistry[activeKey]`. Usa o `SlideOver` catalogado (largura `lg`).
Renderiza **as seções presentes**, nesta ordem fixa:

1. **Visão geral** (`overview`)
2. **Cards** (`cards`) — `label` em destaque, `description`, e `formula` num bloco sutil
3. **Gráficos** (`charts`)
4. **Filtros** (`filters`)
5. **Campos** (`fields`) — para modais/forms
6. **Glossário** (`glossary`)
7. **Dicas / nuâncias** (`tips`)
8. **Modais relacionados** (`relatedModals`) — botões que chamam `setOverrideKey(modalKey)`
   (navegação interna da ajuda)
9. **Rodapé** — link `externalUrl`

Cada seção é um sub-componente pequeno e mudo. **Estado vazio**: se `activeKey` é `null` ou não
há entry, mostra `EmptyState` ("Ajuda desta tela em breve") + link externo. O botão nunca fica
quebrado.

## 5. Fatia vertical exemplar (padrão ouro)

Conteúdo real, de ponta a ponta, em 5 telas que cobrem todos os formatos do schema:

| Chave | Tipo | Cobre |
|-------|------|-------|
| `/call-center/projects/[id]/summary` | Dashboard/Resumo | `cards` (incl. **"% Logado"** com `formula`) + `charts` + `glossary` |
| `/call-center/agents` | Listagem | `overview` + `filters` |
| `/call-center/reports/synthetic` | Relatório | `filters` detalhados + `glossary` (TMA/TMO/SLA) |
| `/dialer/campaigns` | Listagem + modal | `filters` + `relatedModals` → `modal:campaign-form` |
| `modal:campaign-form` | Modal/Form | `fields` + `tips` (nuâncias do discador) |
| `/operator/dashboard` | Painel operador | prova o caminho do operador (auth/área distinta) |

O modal `campaign-form` recebe `useHelpContext("modal:campaign-form")` como exemplo de
instrumentação. A view de Operadores referencia `modal:campaign-form`/outros em `relatedModals`.

## 6. Testes & verificação

- **Lógica de resolução (`resolve.check.ts`)**: rota estática, rota dinâmica (`[id]`/
  `[extension]`), com aba (`?tab=`), sem-match (→ `null`), e prioridade estático > dinâmico.
  O frontend **não tem test runner** (sem vitest/jest); usamos um script executável via
  `npx tsx` com `node:assert`, honrando o ciclo TDD (escreve a verificação → falha → implementa
  → passa) sem introduzir framework de teste.
- **Integridade do registro (`registry.check.ts`)**: percorre `helpRegistry` garantindo
  `key`/`overview` consistentes e detecta colisão de chaves entre módulos (soma por módulo vs.
  tamanho final).
- **Playwright**: (a) abrir uma página da fatia → clicar `?` → SlideOver com conteúdo correto;
  (b) abrir o modal instrumentado → clicar `?` → ajuda do modal (não da página); fechar modal →
  `?` volta para a ajuda da página; (c) painel do operador → `?` funciona.
- **Gate obrigatório**: `npx tsc --noEmit` sem erro.

## 7. Riscos e mitigações

- **Cobertura do provider (admin + operador)**: confirmar no plano que o ponto de montagem
  envolve as duas áreas. Mitigação: montar no root layout; fallback = montar por área.
- **Instrumentação de modais é opt-in**: modal sem `useHelpContext` cai na ajuda da página
  (degradação graciosa, sem erro).
- **Especificidade de rotas**: padrões estáticos vs dinâmicos que colidiriam — resolver
  ordenando por segmentos literais; coberto por teste.
- **`usePathname` + basePath**: confiamos em que o Next remove `/ezcall`. Validar em prod no
  plano (ou ao menos teste manual). Se mudar, o resolver ganha um `stripBasePath`.
- **Escopo controlado**: busca textual é **fase 2**; v1 não a inclui (evita inflar).

## 8. Fora de escopo (v1)

- Busca textual / índice pesquisável (→ fase 2).
- Conteúdo de **todas** as telas (v1 = só a fatia exemplar; resto replicado depois).
- Edição de conteúdo por não-devs / CMS (conteúdo vive no código, tipado).
- i18n da ajuda (conteúdo é PT-BR, como o resto do produto).

## 9. Arquivos afetados (resumo)

**Novos:**
- `src/help/schema.ts`, `src/help/index.ts`, `src/help/resolve.ts` (lógica pura, sem JSX)
- `src/help/help-provider.tsx`, `src/help/help-slideover.tsx`, `src/help/help-trigger.tsx` (componentes)
- `src/help/content/{home,pbx,call-center,dialer,queues,monitoring,records,settings,operator,modals}.ts`
- `src/help/resolve.test.ts` (+ teste de integridade do registro)

**Modificados:**
- `src/components/Layout.tsx` — `<a>` externo → `<HelpTrigger />`
- `src/modules/operator/operator-dashboard.tsx` — adicionar `<HelpTrigger />` no header
- `src/app/layout.tsx` (ou layouts de área) — montar `<HelpProvider>`
- 1 modal da fatia (`campaign-form`) — adicionar `useHelpContext(...)`

**Removidos:**
- `src/components/HelpWidget.tsx` (código morto)

## 10. Adendo (implementação) — `?` automático em modais

> ⚠️ **REVERTIDO (2026-06-18, decisão do Carlos):** o `?` automático em modais
> descrito abaixo foi REMOVIDO — não funcionava bem na prática. `Dialog`/
> `SlideOver` voltaram ao estado original (sem `?`) e a instrumentação
> `useHelpContext` saiu dos forms. **Modelo final:** a ajuda de modal é acessada
> só pela ajuda da PÁGINA, na seção "Formulários e modais desta tela"
> (`relatedModals` → override), e o `HelpSlideOver` mostra um botão **"← Voltar
> para {página}"** (`canGoBack`/`onBack`/`backLabel`) para retornar. Removidos:
> `HelpStateCtx`, `useModalHelpTrigger`, `useHelpContext`, `computeActiveKey` e a
> pilha de modais. O texto abaixo fica como registro histórico.

Descoberto na verificação E2E: o backdrop de um `Dialog` aberto
(`fixed inset-0 z-[60] pointer-events-auto`) **intercepta o clique no `?` do
header** → a ajuda do modal ficava inalcançável pelo gatilho do header. Decisão
aprovada: surfacing **automático** do `?` no header dos componentes
compartilhados `Dialog` e `SlideOver`.

- Contextos + hooks extraídos para `src/help/help-context.ts` (**sem JSX**) para
  que `Dialog`/`SlideOver` consumam `useModalHelpTrigger()` sem import circular
  (a cadeia `Dialog → help-context → index → content → schema` não reentra em
  componentes).
- `HelpProvider` passa a expor também `HelpStateCtx` (`{ isOpen, topModalKey }`).
- `useModalHelpTrigger()` retorna `hasModalHelp = !isOpen && topModalKey resolvível`.
  O `Dialog`/`SlideOver` renderiza o `?` (antes do fechar) só quando `hasModalHelp`.
- Degradação graciosa: modais sem `useHelpContext` (a vasta maioria) não mostram
  `?`. O guard `!isOpen` impede o próprio painel de ajuda (que é um `SlideOver`)
  de exibir um `?` interno.
- **Gotcha p/ quem mexer em `Dialog`/`SlideOver`:** o `?` automático vem de
  `useModalHelpTrigger` (`@/help/help-context`) — não remover/quebrar.
```
