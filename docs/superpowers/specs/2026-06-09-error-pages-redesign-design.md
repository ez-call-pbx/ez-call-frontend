# Páginas de erro EzCall (404 / 500 / global) + limpeza de rastros de CRM

**Data:** 2026-06-09
**Serviço:** `ez-call-frontend` (Next.js 14 App Router)
**Status:** aprovado (aguardando revisão do spec)

## Objetivo

Redesenhar a malha de páginas de erro do frontend com uma identidade visual mais
bonita e on-brand (logo EzCall), e remover os rastros remanescentes de "CRM"
herdados do template/base.

Decisões de escopo já fechadas com o usuário:

- **Páginas:** 404 (`not-found`) + erro de runtime (`error.tsx`) + falha catastrófica (`global-error.tsx`).
- **Direção visual:** card centralizado sobre fundo com gradiente suave + headset do logo como marca d'água.
- **CRM:** limpar tudo — rodapé visível, `metadata.json` morto e comentário em `nav.ts`.

## Contexto / estado atual

- App Router em `src/app/`. Hoje existe apenas `src/app/not-found.tsx`, que delega
  para `src/views/NotFound.tsx`. **Não existem** `error.tsx` nem `global-error.tsx`.
- No App Router não há "página 500" dedicada: erros de runtime são cobertos por
  `error.tsx` (boundary de segmento, Client Component, recebe `{ error, reset }`)
  e por `global-error.tsx` (substitui o root layout inteiro quando este quebra).
- Logo disponível em `src/components/EzCallLogo.tsx`:
  - `EzCallLogo` (default) — logo horizontal completo com texto "ez.Call".
  - `EzCallLogoMark` (named) — apenas o headset (barras + arco + 3 círculos).
  - Cores via CSS vars `--logo-purple/--logo-blue/--logo-cyan` definidas em
    `globals.css` (light + dark). Valores:
    - Light: `#5738f9` / `#2921c1` / `#16efff`
    - Dark: `#8a7bff` / `#6a63d8` / `#66e6f0`
- `Button` catalogado tem variants `primary` e `secondary` (entre outros).
- Animação `animate-fadeIn` já existe em `tailwind.config.ts`.

### Rastros de CRM (inventário)

| Local | Conteúdo | Visível? | Ação |
|---|---|---|---|
| `src/views/NotFound.tsx` (rodapé) | `{APP_NAME} CRM &copy; {year}` | Sim | Substituir por `EzCall · Plataforma de Atendimento` (passa para o novo `ErrorScreen`) |
| `metadata.json` (raiz) | `"name": "ez CRM"` + descrição de CRM | Não (arquivo morto; Next lê metadata de `layout.tsx`) | Reescrever para EzCall |
| `src/config/nav.ts:5` | comentário citando `ezcrm` | Não (comentário) | Tornar neutro |
| `_backup_before_*/` | `nexus-crm` em package.json | Não | **Não tocar** (backups) |

## Arquitetura

Abordagem escolhida (A): **shell compartilhado + `global-error` autossuficiente.**

Motivo: `global-error.tsx` roda quando o root layout falhou. Ele não pode confiar
em Tailwind, no barrel `@/components` nem nos providers — qualquer um deles pode ser
a causa da falha. Logo, ele é independente (estilo inline + SVG inline com hex fixos).
As outras duas telas rodam dentro da app normal e reutilizam um shell.

```
src/modules/error/error-screen.tsx   (novo)  ── shell de apresentação reutilizável
        ▲                ▲
        │                │
src/views/NotFound.tsx   src/views/AppError.tsx   (NotFound editado; AppError novo)
        ▲                ▲
        │                │
src/app/not-found.tsx    src/app/error.tsx        (error.tsx novo)

src/app/global-error.tsx (novo)  ── independente, NÃO usa ErrorScreen/Tailwind/barrel
```

### Componentes / contratos

**`src/modules/error/error-screen.tsx` — `<ErrorScreen>` (novo)**

Componente de apresentação puro (sem data-fetch, sem side-effects). Client component
(usa só layout/estilo; marcamos `"use client"` por consistência e porque os
consumidores são client).

```ts
interface ErrorScreenAction {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
  icon?: React.ReactNode;       // ex.: <ArrowLeft/>, <Home/>, <RotateCcw/>
}

interface ErrorScreenProps {
  code: React.ReactNode;        // "404" | "500" — renderizado em gradiente da marca
  title: string;                // ex.: "Página não encontrada"
  description: string;          // texto curto de orientação
  actions: ErrorScreenAction[]; // 1-2 botões
  detail?: string;              // linha mono discreta (ex.: error.digest). Opcional.
}
```

Responsabilidades:
- Container full-screen centralizado (`min-h-screen`, flex center, `font-sans`).
- Fundo: gradiente suave (`bg-gradient-to-br from-secondary via-background to-secondary`).
- Marca d'água: `EzCallLogoMark` absoluto, grande (~`w-[420px]`), `opacity-[0.04]`,
  `pointer-events-none`, `select-none`, `aria-hidden`, posicionado no canto
  inferior-direito.
- Card central (surface) com `animate-fadeIn`: `EzCallLogo` no topo (~`w-36 h-auto`),
  `code` grande em gradiente da marca (`bg-gradient-to-r from-[var(--logo-purple)]
  to-[var(--logo-cyan)] bg-clip-text text-transparent`), título, descrição, botões
  (catalogados, `Button`), `detail` opcional em mono discreto.
- Rodapé: `EzCall · Plataforma de Atendimento © {ano}` (sem "CRM").

**`src/views/NotFound.tsx` (editar)**

Refatorar para consumir `<ErrorScreen>`:
- `code="404"`, `title="Página não encontrada"`,
  `description="Não encontramos a página que você procura. Ela pode ter sido movida ou removida."`
- ações: **Voltar** (`secondary`, `router.back()`, ícone `ArrowLeft`) e
  **Ir ao início** (`primary`, `router.push("/")`, ícone `Home`).
- Remove o rodapé "CRM" atual (passa a vir do `ErrorScreen`).
- `src/app/not-found.tsx` permanece como está (já delega para a view).

**`src/views/AppError.tsx` (novo) + `src/app/error.tsx` (novo)**

- `src/app/error.tsx`: `"use client"`, recebe `{ error, reset }`, renderiza
  `<AppError error={error} reset={reset} />`.
- `AppError` consome `<ErrorScreen>`:
  - `code="500"`, `title="Algo deu errado"`,
    `description="Ocorreu um erro inesperado. Tente novamente ou volte ao início."`
  - ações: **Tentar de novo** (`primary`, `reset()`, ícone `RotateCcw`) e
    **Ir ao início** (`secondary`, `router.push("/")`, ícone `Home`).
  - `detail`: `error.digest` quando presente (linha mono discreta — ajuda suporte).
  - `useEffect` que faz `console.error(error)` (padrão Next para telemetria local).

**`src/app/global-error.tsx` (novo)**

- `"use client"`, recebe `{ error, reset }`.
- Renderiza `<html lang="pt-BR"><body>…</body></html>` próprios.
- **Independente**: estilos inline (style objects) + SVG do headset inline com hex
  fixos (cores claras da marca), sem Tailwind, sem `@/components`, sem context.
- Conteúdo: marca, título "Erro inesperado",
  "Encontramos um problema ao carregar a aplicação.", botão **Recarregar**
  (`onClick={() => reset()}`, com fallback visual simples).
- `useEffect` com `console.error(error)`.

## Acessibilidade

- `code` decorativo combinado com `title` semântico em `<h1>`.
- Marca d'água `aria-hidden`.
- Botões com texto real (não só ícone); ícones com `aria-hidden`.
- Contraste adequado em light/dark (herdado das vars existentes).

## Riscos / pontos de atenção

- **global-error não recebe globals.css garantidamente** → por isso estilos/SVG/cores
  são inline e fixos. Não importar `EzCallLogo`/Tailwind classes nele.
- **`metadata.json` é arquivo morto** — confirmar que nada o importa antes de editar
  (busca rápida por `metadata.json` em imports). Se nada importar, basta reescrever o texto.
- Manter regra do barrel: `NotFound`/`AppError`/`ErrorScreen` importam de `@/components`
  (Button/Card), nunca de `@/components/ui/*`.
- `error.tsx` e `global-error.tsx` **devem** ter `"use client"` (contrato Next).

## Verificação

1. `npx tsc --noEmit` sem erros.
2. Validação visual com Playwright (via `localhost:88`) nas 3 telas:
   - rota inexistente → 404 redesenhado;
   - segmento que lança erro → `error.tsx` (testável forçando throw em dev);
   - global-error é difícil de disparar naturalmente — validar ao menos a renderização
     do componente isolado / inspeção de markup.
3. `grep -rin "crm"` em `src` + `metadata.json` retorna só o comentário neutralizado
   (ou nada visível ao usuário).

## Fora de escopo

- Páginas de erro específicas do painel do operador (`(agent)`/`operator`) — usam a
  mesma malha global; não criamos variação dedicada agora.
- Telemetria externa de erros (Sentry etc.).
- Internacionalização (textos ficam em PT-BR, padrão do projeto).
