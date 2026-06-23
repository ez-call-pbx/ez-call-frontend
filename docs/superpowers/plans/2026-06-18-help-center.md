# Central de Ajuda Contextual — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o botão `?` do header (hoje link externo) por uma Central de Ajuda contextual em SlideOver, que mostra a ajuda da tela/modal atual a partir de um registro tipado e centralizado.

**Architecture:** Conteúdo é um registro TS tipado em `src/help/content/*` (1 arquivo por módulo) unificado por `src/help/index.ts`. Um `resolve.ts` (lógica pura) casa a rota atual contra as chaves do registro, normalizando segmentos dinâmicos (`[id]`) e abas (`?tab=`). Um `HelpProvider` (React context) mantém uma pilha de contexto para modais (o topo vence) e renderiza o `HelpSlideOver`. O botão `<HelpTrigger>` chama `openHelp()` — montado no header admin e no header do operador.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind, componentes catalogados (`SlideOver`, `Button`, `EmptyState`), `tsx` para scripts de verificação.

## Global Constraints

- **Workspace NÃO é repositório git.** Não há passo de commit. O gate por tarefa é `npx tsc --noEmit` sem erros (e os scripts `*.check.ts` via `npx tsx` quando a tarefa tiver lógica pura).
- **Importar componentes sempre do barrel** `@/components` (e `@/modules/common`); nunca `@/components/ui/*` em código de feature. (`SlideOver` é exceção: `default export` em `@/components/SlideOver`.)
- **Rotas root-relative** (sem hardcode de `/ezcall`); `usePathname()` já remove o `basePath`.
- **Texto da ajuda em PT-BR**, texto plano (sem markdown); parágrafos via `\n`.
- **JSDoc `@module` no topo** de todo arquivo novo (convenção do projeto).
- **Acesso dev para Playwright:** `http://localhost:88` (NUNCA `:3000`); login admin `admin` / `123123`. O dev server já está rodando — não subir.
- **`tsx` já é dependência** (`^4.21.0`); rodar checks com `npx tsx <arquivo>`.

---

### Task 1: Schema do conteúdo

**Files:**
- Create: `src/help/schema.ts`

**Interfaces:**
- Consumes: nada.
- Produces: tipos `HelpCardDoc`, `HelpChartDoc`, `HelpFilterDoc`, `HelpFieldDoc`, `HelpGlossaryTerm`, `HelpRelatedModal`, `HelpEntry`, alias `HelpRegistry = Record<string, HelpEntry>`, e a constante `HELP_EXTERNAL_URL`.

- [ ] **Step 1: Criar o arquivo de tipos**

```ts
/**
 * Tipos do conteúdo da Central de Ajuda Contextual.
 *
 * Cada tela/modal é um `HelpEntry`. Só `overview` é obrigatório — o renderer
 * exibe apenas as seções presentes.
 *
 * @module help/schema
 */

/** URL da Central de Ajuda externa (fallback no rodapé do SlideOver). */
export const HELP_EXTERNAL_URL =
  "https://apps.ezsoft.com.br/ezcall/central-ajuda/";

export interface HelpCardDoc {
  /** Rótulo exato do card como aparece na tela. Ex.: "% Logado". */
  label: string;
  /** O que o card significa, em linguagem do usuário. */
  description: string;
  /** Opcional: como o valor é calculado. */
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
  term: string;
  definition: string;
}

export interface HelpRelatedModal {
  /** Chave de outro HelpEntry, tipicamente "modal:*". */
  key: string;
  label: string;
}

export interface HelpEntry {
  /** Chave canônica. Ex.: "/call-center/projects/[id]/summary" | "modal:campaign-form". */
  key: string;
  title: string;
  subtitle?: string;
  /** OBRIGATÓRIO — o que é a tela/modal e para que serve. Pode ter `\n`. */
  overview: string;
  cards?: HelpCardDoc[];
  charts?: HelpChartDoc[];
  filters?: HelpFilterDoc[];
  fields?: HelpFieldDoc[];
  glossary?: HelpGlossaryTerm[];
  tips?: string[];
  relatedModals?: HelpRelatedModal[];
  externalUrl?: string;
}

export type HelpRegistry = Record<string, HelpEntry>;
```

- [ ] **Step 2: Verificar compilação**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

### Task 2: Resolver de rota (lógica pura)

**Files:**
- Create: `src/help/resolve.ts`
- Create (verificação): `src/help/resolve.check.ts`

**Interfaces:**
- Consumes: nada (recebe `keys: string[]` por parâmetro — não importa o registro, para ser testável isolado).
- Produces:
  - `compilePattern(pathPart: string): RegExp`
  - `matchRouteKey(pathname: string, search: string, keys: string[]): string | null`
  - `computeActiveKey(overrideKey: string | null, modalStack: string[], routeKey: string | null): string | null`

- [ ] **Step 1: Escrever a verificação que falha primeiro**

```ts
/**
 * Verificação executável da lógica de resolução (o frontend não tem test
 * runner; rode com `npx tsx src/help/resolve.check.ts`).
 *
 * @module help/resolve.check
 */
import assert from "node:assert/strict";
import { matchRouteKey, computeActiveKey } from "./resolve";

const KEYS = [
  "/call-center/agents",
  "/call-center/projects/[id]/summary",
  "/dialer/campaigns",
  "/dialer/campaigns/[id]",
  "/dialer/campaigns/[id]?tab=leads",
  "modal:campaign-form",
];

// rota estática
assert.equal(
  matchRouteKey("/call-center/agents", "", KEYS),
  "/call-center/agents",
);
// rota dinâmica
assert.equal(
  matchRouteKey("/call-center/projects/42/summary", "", KEYS),
  "/call-center/projects/[id]/summary",
);
// estática vence dinâmica quando ambas casariam o mesmo path
assert.equal(
  matchRouteKey("/dialer/campaigns", "", KEYS),
  "/dialer/campaigns",
);
// aba específica vence quando casa a aba atual
assert.equal(
  matchRouteKey("/dialer/campaigns/9", "?tab=leads", KEYS),
  "/dialer/campaigns/[id]?tab=leads",
);
// aba ausente → cai na chave genérica da página
assert.equal(
  matchRouteKey("/dialer/campaigns/9", "", KEYS),
  "/dialer/campaigns/[id]",
);
// aba diferente da cadastrada → também cai na genérica
assert.equal(
  matchRouteKey("/dialer/campaigns/9", "?tab=mailing", KEYS),
  "/dialer/campaigns/[id]",
);
// sem match
assert.equal(matchRouteKey("/inexistente", "", KEYS), null);
// chaves modal:* são ignoradas no match de rota
assert.equal(
  matchRouteKey("/call-center/agents", "", ["modal:campaign-form"]),
  null,
);

// computeActiveKey
assert.equal(computeActiveKey(null, [], "/x"), "/x");
assert.equal(computeActiveKey(null, ["modal:a"], "/x"), "modal:a");
assert.equal(computeActiveKey(null, ["modal:a", "modal:b"], "/x"), "modal:b");
assert.equal(computeActiveKey("modal:over", ["modal:a"], "/x"), "modal:over");
assert.equal(computeActiveKey(null, [], null), null);

console.log("resolve.check.ts OK");
```

- [ ] **Step 2: Rodar a verificação e confirmar que falha**

Run: `npx tsx src/help/resolve.check.ts`
Expected: FALHA (`Cannot find module './resolve'` — `resolve.ts` ainda não existe).

- [ ] **Step 3: Implementar `resolve.ts`**

```ts
/**
 * Resolução de chave de ajuda a partir da rota atual. Lógica PURA (sem React).
 *
 * @module help/resolve
 */

/** Converte uma chave-padrão (com `[seg]` dinâmicos) em RegExp âncorada. */
export function compilePattern(pathPart: string): RegExp {
  const parts = pathPart.split("/").map((seg) => {
    if (/^\[.+\]$/.test(seg)) return "[^/]+";
    return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return new RegExp("^" + parts.join("/") + "/?$");
}

/** Conta segmentos literais (não-dinâmicos) — usado para desempate por especificidade. */
function countLiterals(pathPart: string): number {
  return pathPart.split("/").filter((s) => s && !/^\[.+\]$/.test(s)).length;
}

/**
 * Casa a rota atual (pathname + search) contra as chaves do registro.
 * Retorna a chave mais específica aplicável, ou null.
 *
 * Pontuação: aba cadastrada == aba atual → 2; chave sem aba (fallback) → 1;
 * aba cadastrada != aba atual → descartada. Empate → mais segmentos literais.
 */
export function matchRouteKey(
  pathname: string,
  search: string,
  keys: string[],
): string | null {
  const currentTab = new URLSearchParams(search).get("tab");
  const cands: { key: string; score: number; literals: number }[] = [];

  for (const key of keys) {
    if (!key.startsWith("/")) continue; // ignora chaves modal:*
    const [pathPart, queryPart] = key.split("?");
    const keyTab = queryPart
      ? new URLSearchParams(queryPart).get("tab")
      : null;
    if (!compilePattern(pathPart).test(pathname)) continue;

    let score: number;
    if (keyTab === null) score = 1;
    else if (keyTab === currentTab) score = 2;
    else continue;

    cands.push({ key, score, literals: countLiterals(pathPart) });
  }

  if (cands.length === 0) return null;
  cands.sort((a, b) =>
    b.score !== a.score ? b.score - a.score : b.literals - a.literals,
  );
  return cands[0].key;
}

/**
 * Chave efetiva exibida: override (navegação interna da ajuda) vence; senão o
 * topo da pilha de modais; senão a chave da rota.
 */
export function computeActiveKey(
  overrideKey: string | null,
  modalStack: string[],
  routeKey: string | null,
): string | null {
  if (overrideKey) return overrideKey;
  if (modalStack.length > 0) return modalStack[modalStack.length - 1];
  return routeKey;
}
```

- [ ] **Step 4: Rodar a verificação e confirmar que passa**

Run: `npx tsx src/help/resolve.check.ts`
Expected: imprime `resolve.check.ts OK` (exit 0).

- [ ] **Step 5: Gate de tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

### Task 3: Conteúdo dos módulos + registro central

**Files:**
- Create: `src/help/content/home.ts`, `pbx.ts`, `queues.ts`, `monitoring.ts`, `records.ts`, `settings.ts` (stubs vazios)
- Create: `src/help/content/call-center.ts`, `dialer.ts`, `operator.ts`, `modals.ts` (com a fatia exemplar)
- Create: `src/help/index.ts`
- Create (verificação): `src/help/registry.check.ts`

**Interfaces:**
- Consumes: `HelpRegistry`, `HelpEntry` de `./schema` (Task 1).
- Produces: `helpRegistry: HelpRegistry` (export de `./index`), reexport de `HELP_EXTERNAL_URL`; cada `content/*.ts` exporta um `Record<string, HelpEntry>` nomeado (`homeHelp`, `pbxHelp`, `callCenterHelp`, `dialerHelp`, `queuesHelp`, `monitoringHelp`, `recordsHelp`, `settingsHelp`, `operatorHelp`, `modalsHelp`).

- [ ] **Step 1: Escrever a verificação de integridade que falha primeiro**

```ts
/**
 * Verificação de integridade do registro de ajuda.
 * Rode com `npx tsx src/help/registry.check.ts`.
 *
 * @module help/registry.check
 */
import assert from "node:assert/strict";
import { helpRegistry } from "./index";
import { homeHelp } from "./content/home";
import { pbxHelp } from "./content/pbx";
import { callCenterHelp } from "./content/call-center";
import { dialerHelp } from "./content/dialer";
import { queuesHelp } from "./content/queues";
import { monitoringHelp } from "./content/monitoring";
import { recordsHelp } from "./content/records";
import { settingsHelp } from "./content/settings";
import { operatorHelp } from "./content/operator";
import { modalsHelp } from "./content/modals";

const entries = Object.entries(helpRegistry);
assert.ok(entries.length > 0, "registro vazio");

for (const [key, entry] of entries) {
  assert.equal(
    entry.key,
    key,
    `entry.key ('${entry.key}') difere da chave do registro ('${key}')`,
  );
  assert.ok(entry.title?.trim(), `entry '${key}' sem title`);
  assert.ok(entry.overview?.trim(), `entry '${key}' sem overview`);
}

// Colisão de chaves entre módulos: o spread silenciosamente sobrescreveria
// duplicatas. Soma das chaves por módulo deve bater com o tamanho final.
const modules = [
  homeHelp, pbxHelp, callCenterHelp, dialerHelp, queuesHelp,
  monitoringHelp, recordsHelp, settingsHelp, operatorHelp, modalsHelp,
];
const sum = modules.reduce((n, m) => n + Object.keys(m).length, 0);
assert.equal(
  sum,
  entries.length,
  "há chaves de ajuda duplicadas entre módulos",
);

console.log(`registry.check.ts OK — ${entries.length} entradas`);
```

- [ ] **Step 2: Rodar a verificação e confirmar que falha**

Run: `npx tsx src/help/registry.check.ts`
Expected: FALHA (`Cannot find module './index'`).

- [ ] **Step 3: Criar os 6 stubs vazios**

Em cada arquivo abaixo, o mesmo padrão (trocando nome do módulo e da const):

`src/help/content/home.ts`:
```ts
/**
 * Ajudas da Home. Preencher incrementalmente (ver fatia exemplar no plano).
 * @module help/content/home
 */
import type { HelpRegistry } from "../schema";

export const homeHelp: HelpRegistry = {};
```

`src/help/content/pbx.ts`:
```ts
/**
 * Ajudas do módulo PABX. Preencher incrementalmente.
 * @module help/content/pbx
 */
import type { HelpRegistry } from "../schema";

export const pbxHelp: HelpRegistry = {};
```

`src/help/content/queues.ts`:
```ts
/**
 * Ajudas do módulo Filas. Preencher incrementalmente.
 * @module help/content/queues
 */
import type { HelpRegistry } from "../schema";

export const queuesHelp: HelpRegistry = {};
```

`src/help/content/monitoring.ts`:
```ts
/**
 * Ajudas do módulo Monitoramento. Preencher incrementalmente.
 * @module help/content/monitoring
 */
import type { HelpRegistry } from "../schema";

export const monitoringHelp: HelpRegistry = {};
```

`src/help/content/records.ts`:
```ts
/**
 * Ajudas do módulo Registros. Preencher incrementalmente.
 * @module help/content/records
 */
import type { HelpRegistry } from "../schema";

export const recordsHelp: HelpRegistry = {};
```

`src/help/content/settings.ts`:
```ts
/**
 * Ajudas de Configurações. Preencher incrementalmente.
 * @module help/content/settings
 */
import type { HelpRegistry } from "../schema";

export const settingsHelp: HelpRegistry = {};
```

- [ ] **Step 4: Criar `content/call-center.ts` (2 entradas da fatia)**

```ts
/**
 * Ajudas do módulo Call Center.
 * @module help/content/call-center
 */
import type { HelpRegistry } from "../schema";

export const callCenterHelp: HelpRegistry = {
  "/call-center/agents": {
    key: "/call-center/agents",
    title: "Operadores",
    subtitle: "Cadastro e gestão dos operadores do call center",
    overview:
      "Lista todos os operadores cadastrados. Cada operador é vinculado a um projeto e usa um ramal para atender. Aqui você cadastra, edita, ativa/inativa e define a senha e as regras de jornada de cada operador.",
    filters: [
      {
        label: "Busca",
        description: "Filtra por nome, ramal ou código do operador.",
      },
      {
        label: "Projeto",
        description: "Mostra apenas operadores de um projeto específico.",
      },
    ],
  },
  "/call-center/projects/[id]/summary": {
    key: "/call-center/projects/[id]/summary",
    title: "Resumo do Projeto",
    subtitle: "Visão consolidada do dia para o projeto",
    overview:
      "Reúne os indicadores do projeto no dia: volume de chamadas, qualidade do atendimento, jornada da equipe e o ranking dos operadores. Os números de hoje são atualizados a cada poucos minutos (não é tempo real — para tempo real use Monitoramento).",
    cards: [
      {
        label: "% Logado",
        description:
          "Quanto da jornada esperada a equipe efetivamente passou logada no sistema. Quanto mais perto de 100%, menos tempo fora do sistema.",
        formula: "Tempo total logado ÷ jornada esperada × 100",
      },
      {
        label: "Atendidas",
        description:
          "Total de chamadas atendidas por operadores do projeto no período.",
      },
      {
        label: "TMA",
        description:
          "Tempo médio de atendimento — quanto dura, em média, cada chamada atendida.",
        formula: "Soma do tempo de conversa ÷ nº de chamadas atendidas",
      },
      {
        label: "Ocupação",
        description:
          "Fração do tempo logado que a equipe passou efetivamente em chamada (vs. livre, aguardando).",
        formula: "Tempo em chamada ÷ tempo logado × 100",
      },
    ],
    charts: [
      {
        title: "Volume por horário",
        description:
          "Distribuição das chamadas ao longo do dia, por hora. Ajuda a identificar picos de demanda.",
        series: [
          { label: "Atendidas", meaning: "Chamadas que a equipe atendeu" },
          {
            label: "Não atendidas",
            meaning: "Chamadas perdidas ou abandonadas",
          },
        ],
      },
    ],
    glossary: [
      {
        term: "TMA",
        definition: "Tempo Médio de Atendimento (tempo de conversa por chamada).",
      },
      {
        term: "Ocupação",
        definition: "Percentual do tempo logado gasto em chamadas.",
      },
      {
        term: "Jornada",
        definition: "Tempo de trabalho esperado do operador no dia.",
      },
    ],
  },
  "/call-center/reports/synthetic": {
    key: "/call-center/reports/synthetic",
    title: "Relatório Sintético — Call Center",
    subtitle: "Totais consolidados por operador",
    overview:
      "Resume o desempenho de cada operador em totais (uma linha por operador), sem listar chamada a chamada. Use para comparar produtividade e tempos entre operadores num período. Para ver chamada a chamada, use o relatório Analítico.",
    filters: [
      {
        label: "Período",
        description: "Intervalo de datas analisado (máx. 1 mês).",
      },
      {
        label: "Tipo de chamada",
        description:
          "Filtra por origem da chamada (entrada, entrada em fila, saída, interna).",
      },
      {
        label: "Modo de exibição",
        description:
          "Total = só a linha de total por operador; Completo = todos os tipos + total (reconcilia); Por tipo = escolhe tipos específicos (sem total).",
      },
      {
        label: "Projeto",
        description: "Restringe a operadores de um projeto.",
      },
    ],
    glossary: [
      {
        term: "TMA",
        definition:
          "Tempo Médio de Atendimento (conversa por chamada atendida).",
      },
      {
        term: "TMO",
        definition:
          "Tempo Médio Operacional (atendimento + trabalho pós-chamada).",
      },
      {
        term: "SLA",
        definition:
          "Nível de serviço — % de chamadas atendidas dentro do tempo-meta.",
      },
      {
        term: "Sintético",
        definition:
          "Relatório de totais agregados (vs. Analítico, chamada a chamada).",
      },
    ],
  },
};
```

- [ ] **Step 5: Criar `content/dialer.ts` (listagem com modal relacionado)**

```ts
/**
 * Ajudas do módulo Discador.
 * @module help/content/dialer
 */
import type { HelpRegistry } from "../schema";

export const dialerHelp: HelpRegistry = {
  "/dialer/campaigns": {
    key: "/dialer/campaigns",
    title: "Campanhas do Discador",
    subtitle: "Lista e gestão das campanhas",
    overview:
      "Lista todas as campanhas do discador, com status, tipo de discagem e progresso. Aqui você cria novas campanhas, ativa/pausa e abre o detalhe de cada uma para acompanhar o desempenho.",
    filters: [
      { label: "Busca", description: "Filtra campanhas por nome." },
      {
        label: "Status",
        description:
          "Mostra apenas campanhas em um estado (ativa, pausada, arquivada...).",
      },
    ],
    relatedModals: [
      { key: "modal:campaign-form", label: "Nova / editar campanha" },
    ],
  },
};
```

- [ ] **Step 6: Criar `content/operator.ts` (painel do operador)**

```ts
/**
 * Ajudas do Painel do Operador.
 * @module help/content/operator
 */
import type { HelpRegistry } from "../schema";

export const operatorHelp: HelpRegistry = {
  "/operator/dashboard": {
    key: "/operator/dashboard",
    title: "Painel do Operador",
    subtitle: "Sua central de trabalho durante o expediente",
    overview:
      "É a tela onde você trabalha: mostra sua jornada do dia, o resumo das suas chamadas, seus eventos recentes e, à direita, suas chamadas agendadas e as de hoje. As chamadas do discador chegam aqui automaticamente.",
    cards: [
      {
        label: "Resumo do dia",
        description:
          "Total de chamadas suas no dia, separadas entre atendidas e não atendidas, com o tempo médio de atendimento.",
      },
      {
        label: "Jornada",
        description:
          "Quanto tempo você ficou logado, livre e em pausa hoje — usado para acompanhar sua produtividade.",
      },
    ],
    tips: [
      "Se você tem uma tabulação pendente do discador, o sistema bloqueia despausar/voltar a receber até você tabular em 'Chamadas de hoje'.",
      "A seção 'Agendadas' lista os retornos (callbacks) que você marcou — clique para discar ou tabular.",
      "Pausas e logout podem ficar bloqueados enquanto houver tabulação pendente.",
    ],
    glossary: [
      {
        term: "Tabular",
        definition:
          "Registrar o desfecho de uma chamada do discador (resultado do contato).",
      },
      {
        term: "Callback",
        definition: "Retorno agendado para falar com o contato em outro momento.",
      },
    ],
  },
};
```

- [ ] **Step 7: Criar `content/modals.ts` (modal da campanha)**

```ts
/**
 * Ajudas de modais e formulários (chaves "modal:*").
 * @module help/content/modals
 */
import type { HelpRegistry } from "../schema";

export const modalsHelp: HelpRegistry = {
  "modal:campaign-form": {
    key: "modal:campaign-form",
    title: "Campanha do Discador",
    subtitle: "Criar ou editar uma campanha",
    overview:
      "Define como o discador vai trabalhar uma lista de contatos: o tipo de discagem, qual mailing usar, o ritmo (pacing) e a janela de operação. O comportamento muda bastante conforme o tipo escolhido.",
    fields: [
      {
        label: "Nome",
        description: "Identificação da campanha nas listagens e relatórios.",
        required: true,
      },
      {
        label: "Tipo de discagem",
        description:
          "Preditivo (disca em massa e conecta quem atende a um agente livre), Automático (disca e entrega direto, sem fila) ou URA (atende com áudio/menu, sem agente obrigatório).",
        required: true,
      },
      {
        label: "Mailing",
        description: "A lista de contatos que a campanha vai discar.",
        required: true,
      },
      {
        label: "Chamadas simultâneas (pacing)",
        description:
          "Quantas chamadas a campanha mantém em paralelo. Na URA é obrigatório — sem ele a campanha fica ativa mas não disca.",
      },
      {
        label: "Janela de operação",
        description:
          "Vigência (datas de início/fim) e horário/dias em que a campanha pode discar.",
      },
      {
        label: "Intervalo de retry",
        description:
          "Quanto tempo esperar antes de rediscar um contato que não atendeu.",
      },
    ],
    tips: [
      "Prefixo do tronco e DID de saída NÃO ficam mais aqui — viraram configuração global em Configurações → Discador.",
      "Mudar o intervalo de retry não reagenda contatos já pendentes congelados no horário antigo (só vale para os próximos).",
      "URA com agente: só trava/abre tabulação se quem atende for um agente logado no painel.",
    ],
  },
};
```

- [ ] **Step 8: Criar o registro central `src/help/index.ts`**

```ts
/**
 * Registro único da Central de Ajuda — junta o conteúdo de todos os módulos.
 *
 * @module help/index
 */
import type { HelpRegistry } from "./schema";
import { homeHelp } from "./content/home";
import { pbxHelp } from "./content/pbx";
import { callCenterHelp } from "./content/call-center";
import { dialerHelp } from "./content/dialer";
import { queuesHelp } from "./content/queues";
import { monitoringHelp } from "./content/monitoring";
import { recordsHelp } from "./content/records";
import { settingsHelp } from "./content/settings";
import { operatorHelp } from "./content/operator";
import { modalsHelp } from "./content/modals";

export const helpRegistry: HelpRegistry = {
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

export { HELP_EXTERNAL_URL } from "./schema";
```

- [ ] **Step 9: Rodar a verificação e confirmar que passa**

Run: `npx tsx src/help/registry.check.ts`
Expected: imprime `registry.check.ts OK — 6 entradas`.

- [ ] **Step 10: Gate de tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

### Task 4: Renderer `HelpSlideOver` (apresentacional)

**Files:**
- Create: `src/help/help-slideover.tsx`

**Interfaces:**
- Consumes: `HelpEntry`, `HELP_EXTERNAL_URL` de `./schema`; `SlideOver` (default) de `@/components/SlideOver`; `EmptyState` de `@/modules/common`; `Button` de `@/components`.
- Produces: `export function HelpSlideOver(props: { isOpen: boolean; entry: HelpEntry | null; onClose: () => void; onNavigate: (key: string) => void; }): JSX.Element`.

- [ ] **Step 1: Criar o componente**

```tsx
/**
 * Renderer da Central de Ajuda — exibe as seções presentes de um HelpEntry
 * dentro do SlideOver catalogado. Componente apresentacional (sem context).
 *
 * @module help/help-slideover
 */
"use client";

import React from "react";
import { HelpCircle, ExternalLink } from "lucide-react";
import SlideOver from "@/components/SlideOver";
import { Button } from "@/components";
import { EmptyState } from "@/modules/common";
import { type HelpEntry, HELP_EXTERNAL_URL } from "./schema";

interface HelpSlideOverProps {
  isOpen: boolean;
  entry: HelpEntry | null;
  onClose: () => void;
  onNavigate: (key: string) => void;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6">
      <h3 className="text-sm font-semibold text-foreground mb-2">{title}</h3>
      {children}
    </section>
  );
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split("\n")
        .filter(Boolean)
        .map((p, i) => (
          <p
            key={i}
            className="text-sm text-muted-foreground leading-relaxed mb-2"
          >
            {p}
          </p>
        ))}
    </>
  );
}

export function HelpSlideOver({
  isOpen,
  entry,
  onClose,
  onNavigate,
}: HelpSlideOverProps) {
  const externalUrl = entry?.externalUrl ?? HELP_EXTERNAL_URL;

  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      title={entry?.title ?? "Ajuda"}
      subtitle={entry?.subtitle}
      width="lg"
    >
      {!entry ? (
        <EmptyState
          icon={HelpCircle}
          title="Ajuda desta tela em breve"
          description="Ainda não há um guia para esta tela. Você pode consultar a Central de Ajuda completa."
          action={{
            label: "Abrir Central de Ajuda",
            onClick: () =>
              window.open(externalUrl, "_blank", "noopener,noreferrer"),
          }}
        />
      ) : (
        <div>
          <Section title="Visão geral">
            <Paragraphs text={entry.overview} />
          </Section>

          {entry.cards?.length ? (
            <Section title="Cards e indicadores">
              <ul className="space-y-3">
                {entry.cards.map((c) => (
                  <li key={c.label}>
                    <p className="text-sm font-medium text-foreground">
                      {c.label}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {c.description}
                    </p>
                    {c.formula && (
                      <p className="mt-1 text-xs text-muted-foreground/80 font-mono bg-secondary rounded px-2 py-1 inline-block">
                        {c.formula}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {entry.charts?.length ? (
            <Section title="Gráficos">
              <ul className="space-y-3">
                {entry.charts.map((ch) => (
                  <li key={ch.title}>
                    <p className="text-sm font-medium text-foreground">
                      {ch.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {ch.description}
                    </p>
                    {ch.series?.length ? (
                      <ul className="mt-1 space-y-0.5">
                        {ch.series.map((s) => (
                          <li
                            key={s.label}
                            className="text-xs text-muted-foreground"
                          >
                            <span className="font-medium">{s.label}:</span>{" "}
                            {s.meaning}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {entry.filters?.length ? (
            <Section title="Filtros">
              <ul className="space-y-2">
                {entry.filters.map((f) => (
                  <li key={f.label} className="text-sm">
                    <span className="font-medium text-foreground">
                      {f.label}:
                    </span>{" "}
                    <span className="text-muted-foreground">{f.description}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {entry.fields?.length ? (
            <Section title="Campos">
              <ul className="space-y-2">
                {entry.fields.map((f) => (
                  <li key={f.label} className="text-sm">
                    <span className="font-medium text-foreground">
                      {f.label}
                    </span>
                    {f.required && <span className="text-destructive"> *</span>}{" "}
                    <span className="text-muted-foreground">
                      — {f.description}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {entry.glossary?.length ? (
            <Section title="Glossário">
              <dl className="space-y-1.5">
                {entry.glossary.map((g) => (
                  <div key={g.term} className="text-sm">
                    <dt className="inline font-medium text-foreground">
                      {g.term}
                    </dt>
                    <dd className="inline text-muted-foreground">
                      {" "}
                      — {g.definition}
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>
          ) : null}

          {entry.tips?.length ? (
            <Section title="Dicas e nuâncias">
              <ul className="list-disc pl-5 space-y-1.5">
                {entry.tips.map((t, i) => (
                  <li key={i} className="text-sm text-muted-foreground">
                    {t}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {entry.relatedModals?.length ? (
            <Section title="Formulários e modais desta tela">
              <div className="flex flex-wrap gap-2">
                {entry.relatedModals.map((m) => (
                  <Button
                    key={m.key}
                    variant="outline"
                    size="sm"
                    onClick={() => onNavigate(m.key)}
                  >
                    {m.label}
                  </Button>
                ))}
              </div>
            </Section>
          ) : null}

          <div className="mt-8 pt-4 border-t border-border">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            >
              <ExternalLink size={14} /> Ver na Central de Ajuda completa
            </a>
          </div>
        </div>
      )}
    </SlideOver>
  );
}
```

- [ ] **Step 2: Gate de tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

### Task 5: `HelpProvider` + hooks

**Files:**
- Create: `src/help/help-provider.tsx`

**Interfaces:**
- Consumes: `helpRegistry` de `./index`; `matchRouteKey`, `computeActiveKey` de `./resolve`; `HelpSlideOver` de `./help-slideover`; `usePathname` de `next/navigation`.
- Produces:
  - `export function HelpProvider({ children }: { children: React.ReactNode }): JSX.Element`
  - `export function useHelp(): HelpActions` (lança se fora do provider) — `HelpActions = { openHelp(): void; closeHelp(): void; setOverrideKey(key: string|null): void; pushModalKey(key: string): void; popModalKey(key: string): void }`
  - `export function useHelpContext(key: string): void` (no-op se fora do provider — seguro em Storybook)

- [ ] **Step 1: Criar o provider**

```tsx
/**
 * Provedor da Central de Ajuda: estado aberto/fechado, pilha de contexto de
 * modais (o topo vence) e a chave da rota atual. Renderiza o HelpSlideOver.
 *
 * A aba (`?tab=`) é lida de `window.location.search` num efeito — evita
 * `useSearchParams` (que forçaria boundary de Suspense no layout raiz).
 *
 * @module help/help-provider
 */
"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { helpRegistry } from "./index";
import { matchRouteKey, computeActiveKey } from "./resolve";
import { HelpSlideOver } from "./help-slideover";

interface HelpActions {
  openHelp: () => void;
  closeHelp: () => void;
  setOverrideKey: (key: string | null) => void;
  pushModalKey: (key: string) => void;
  popModalKey: (key: string) => void;
}

const HelpActionsCtx = createContext<HelpActions | null>(null);
const REGISTRY_KEYS = Object.keys(helpRegistry);

export function HelpProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [modalStack, setModalStack] = useState<string[]>([]);
  const [overrideKey, setOverrideKey] = useState<string | null>(null);
  const [routeKey, setRouteKey] = useState<string | null>(null);

  // Recalcula a chave da rota quando o pathname muda; reseta a navegação
  // interna da ajuda (overrideKey).
  useEffect(() => {
    const search =
      typeof window !== "undefined" ? window.location.search : "";
    setRouteKey(matchRouteKey(pathname, search, REGISTRY_KEYS));
    setOverrideKey(null);
  }, [pathname]);

  const openHelp = useCallback(() => setIsOpen(true), []);
  const closeHelp = useCallback(() => {
    setIsOpen(false);
    setOverrideKey(null);
  }, []);
  const pushModalKey = useCallback(
    (key: string) => setModalStack((s) => [...s, key]),
    [],
  );
  const popModalKey = useCallback(
    (key: string) =>
      setModalStack((s) => {
        const i = s.lastIndexOf(key);
        return i === -1 ? s : [...s.slice(0, i), ...s.slice(i + 1)];
      }),
    [],
  );

  // Estável entre renders → seguro como dep de efeito em useHelpContext.
  const actions = useMemo<HelpActions>(
    () => ({ openHelp, closeHelp, setOverrideKey, pushModalKey, popModalKey }),
    [openHelp, closeHelp, pushModalKey, popModalKey],
  );

  const activeKey = computeActiveKey(overrideKey, modalStack, routeKey);
  const entry = activeKey ? (helpRegistry[activeKey] ?? null) : null;

  return (
    <HelpActionsCtx.Provider value={actions}>
      {children}
      <HelpSlideOver
        isOpen={isOpen}
        entry={entry}
        onClose={closeHelp}
        onNavigate={setOverrideKey}
      />
    </HelpActionsCtx.Provider>
  );
}

export function useHelp(): HelpActions {
  const ctx = useContext(HelpActionsCtx);
  if (!ctx) throw new Error("useHelp deve ser usado dentro de <HelpProvider>");
  return ctx;
}

/** Registra a chave de ajuda de um modal/form enquanto ele está montado. */
export function useHelpContext(key: string): void {
  const ctx = useContext(HelpActionsCtx);
  useEffect(() => {
    if (!ctx) return; // tolerante: fora do provider (ex.: Storybook) → no-op
    ctx.pushModalKey(key);
    return () => ctx.popModalKey(key);
  }, [key, ctx]);
}
```

- [ ] **Step 2: Gate de tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

---

### Task 6: `HelpTrigger` + montar provider + header admin + remover HelpWidget morto

**Files:**
- Create: `src/help/help-trigger.tsx`
- Modify: `src/app/layout.tsx:65` (envolver `{children}` com `<HelpProvider>`)
- Modify: `src/components/Layout.tsx` (substituir o `<a>` externo ~l.263-278 por `<HelpTrigger>`; remover import `HelpCircle` se ficar sem uso)
- Delete: `src/components/HelpWidget.tsx` (código morto, não montado em lugar nenhum)

**Interfaces:**
- Consumes: `useHelp` de `@/help/help-provider`; `HelpProvider` de `@/help/help-provider`; `Button` de `@/components`.
- Produces: `export function HelpTrigger(props: { className?: string; iconSize?: number; buttonSize?: "icon" | "icon-sm" | "icon-lg" }): JSX.Element`.

- [ ] **Step 1: Criar `src/help/help-trigger.tsx`**

```tsx
/**
 * Botão "?" que abre a Central de Ajuda do contexto atual.
 *
 * @module help/help-trigger
 */
"use client";

import React from "react";
import { HelpCircle } from "lucide-react";
import { Button } from "@/components";
import { useHelp } from "./help-provider";

interface HelpTriggerProps {
  className?: string;
  iconSize?: number;
  buttonSize?: "icon" | "icon-sm" | "icon-lg";
}

export function HelpTrigger({
  className,
  iconSize = 20,
  buttonSize = "icon",
}: HelpTriggerProps) {
  const { openHelp } = useHelp();
  return (
    <Button
      type="button"
      onClick={openHelp}
      variant="ghost"
      size={buttonSize}
      aria-label="Ajuda desta tela"
      className={className}
    >
      <HelpCircle size={iconSize} />
    </Button>
  );
}
```

- [ ] **Step 2: Montar o `HelpProvider` no root layout**

Em `src/app/layout.tsx`, adicionar o import no topo (junto aos outros):
```tsx
import { HelpProvider } from "@/help/help-provider";
```
E trocar a linha 65:
```tsx
          <SWRProvider>{children}</SWRProvider>
```
por:
```tsx
          <SWRProvider>
            <HelpProvider>{children}</HelpProvider>
          </SWRProvider>
```

- [ ] **Step 3: Trocar o botão de ajuda no header admin**

Em `src/components/Layout.tsx`, adicionar o import:
```tsx
import { HelpTrigger } from "@/help/help-trigger";
```
Substituir o bloco do botão externo (atualmente o `<Button asChild>` com o `<a href="https://apps.ezsoft.com.br/ezcall/central-ajuda/">`, ~linhas 263-278) por:
```tsx
                  {/* HELP BUTTON — abre a Central de Ajuda contextual */}
                  <HelpTrigger className="rounded-full hover:bg-primary/10 dark:hover:bg-accent" />
```
Depois remover `HelpCircle` do import de `lucide-react` no topo do arquivo (passa a não ser usado em `Layout.tsx`).

- [ ] **Step 4: Remover o widget morto**

Run: `rm src/components/HelpWidget.tsx`
(Confirmado sem importadores: `grep -rn "HelpWidget" src` deve retornar vazio após a remoção.)

- [ ] **Step 5: Gate de tipos + lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros (lint sem "HelpCircle is defined but never used" em Layout.tsx).

- [ ] **Step 6: Verificação manual (admin)**

Via Playwright (MCP), navegar para `http://localhost:88`, logar (`admin` / `123123`), abrir qualquer tela de Call Center e clicar no `?` do header. Esperado: SlideOver abre com o conteúdo da página (ou estado vazio + link externo se a página não estiver na fatia). Em `/call-center/agents`, deve mostrar "Operadores" com Visão geral + Filtros.

---

### Task 7: Header do operador + instrumentar modal da campanha + verificação E2E

**Files:**
- Modify: `src/modules/operator/operator-dashboard.tsx` (adicionar `<HelpTrigger>` no header, ~l.203-231)
- Modify: `src/modules/dialer/campaigns/campaign-form.tsx` (adicionar `useHelpContext("modal:campaign-form")` no corpo do componente `CampaignForm`, ~l.331)

**Interfaces:**
- Consumes: `HelpTrigger` de `@/help/help-trigger`; `useHelpContext` de `@/help/help-provider`.
- Produces: nada novo (integra os anteriores).

- [ ] **Step 1: Adicionar o `<HelpTrigger>` no header do operador**

Em `src/modules/operator/operator-dashboard.tsx`, adicionar o import:
```tsx
import { HelpTrigger } from "@/help/help-trigger";
```
No container direito do header (`<div className="flex items-center gap-3 flex-wrap">`, ~l.203), inserir o trigger logo após o botão "Lista Telefônica" (o `<button>` com `<BookOpen size={16} />`) e antes do bloco do agente (`<div className="relative flex items-center gap-2" ref={agentMenuRef}>`):
```tsx
            <HelpTrigger
              buttonSize="icon-sm"
              iconSize={16}
              className="border border-border text-foreground hover:bg-secondary"
            />
```

- [ ] **Step 2: Instrumentar o modal da campanha**

Em `src/modules/dialer/campaigns/campaign-form.tsx`, adicionar o import:
```tsx
import { useHelpContext } from "@/help/help-provider";
```
Dentro do componente `CampaignForm` (declarado em `export const CampaignForm = memo(function CampaignForm({ ... })`, ~l.331), adicionar como **primeira** chamada de hook do corpo:
```tsx
  useHelpContext("modal:campaign-form");
```
(O `CampaignForm` só monta quando o modal está aberto, então a chave é empilhada/desempilhada junto com o modal. Como `useHelpContext` é tolerante a ausência de provider, não quebra Storybook/preview.)

- [ ] **Step 3: Gate de tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Verificação E2E (Playwright via MCP)**

Cenário A — página admin com modal:
1. `http://localhost:88` → login `admin` / `123123`.
2. Ir para `/dialer/campaigns`. Clicar no `?` do header → SlideOver "Campanhas do Discador" (overview + filtros + botão "Nova / editar campanha" em "Formulários e modais desta tela"). Fechar.
3. Abrir o modal de nova/editar campanha. Clicar no `?` → SlideOver muda para "Campanha do Discador" (campos + dicas). Fechar o SlideOver e o modal.
4. Com o modal fechado, clicar no `?` → volta para "Campanhas do Discador". (Prova a pilha de contexto.)

Cenário B — navegação interna:
5. Em `/dialer/campaigns`, abrir o `?`, clicar no botão "Nova / editar campanha" → o conteúdo troca para a ajuda do modal sem abrir o modal real (override). Fechar → reabrir `?` mostra de novo a ajuda da página (override resetou).

Cenário C — operador:
6. `http://localhost:88/operator/login` → logar como operador. No header, clicar no `?` → SlideOver "Painel do Operador" (cards + dicas + glossário).

Cenário D — sem conteúdo:
7. Ir para uma tela fora da fatia (ex.: `/pbx/extensions`), clicar no `?` → estado vazio "Ajuda desta tela em breve" + botão "Abrir Central de Ajuda".

Esperado: todos os cenários conforme descrito; sem erros no console.

---

## Self-Review

**1. Spec coverage:**
- Schema tipado por seções → Task 1. ✅
- `src/help/` 1 arquivo/módulo + índice central → Task 3. ✅
- Chaveamento rota→padrão + aba + pilha de modais → Task 2 (rota/pilha) + Task 5 (integração). ✅
- Botão único sensível ao contexto + HelpProvider + `useHelpContext` → Task 5 + Task 6/7. ✅
- Renderer das seções + estado vazio + rodapé externo → Task 4. ✅
- Cobertura admin + operador → Task 6 (admin) + Task 7 (operador). ✅
- Fatia exemplar (dashboard/listagem/relatório/modal/operador) → Task 3 (conteúdo) + Task 7 (instrumentação modal). ✅ (Ajuste vs. spec: o `relatedModals` é demonstrado em `/dialer/campaigns`→`modal:campaign-form`, em vez de na página de Operadores, para não deixar chave pendente sem entry.)
- Testes: resolve + integridade do registro (via `tsx`) + Playwright → Tasks 2, 3, 7. ✅ (Ajuste vs. spec: sem vitest — o frontend não tem runner; usamos `*.check.ts` com `npx tsx`, honrando o ciclo TDD.)
- Remover HelpWidget morto → Task 6. ✅
- Busca textual fora de escopo → não há tarefa (correto). ✅

**2. Placeholder scan:** sem "TBD/TODO/etc." nos passos; todo passo de código mostra o código completo. ✅

**3. Type consistency:** `HelpEntry`/`HelpRegistry` (Task 1) usados igual em 3, 4, 5; `matchRouteKey`/`computeActiveKey` (Task 2) consumidos em 5 com a mesma assinatura; `HelpActions` (Task 5) consumido por `useHelp` em 6/7; props de `HelpSlideOver` (Task 4) batem com o que o provider passa (Task 5); props de `HelpTrigger` (Task 6) batem com o uso no operador (Task 7). ✅
