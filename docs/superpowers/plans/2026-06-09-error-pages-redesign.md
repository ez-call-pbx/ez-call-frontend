# Páginas de erro EzCall + limpeza de CRM — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesenhar a malha de páginas de erro (404 + runtime + catastrófica) com identidade EzCall (logo + card centralizado + marca d'água) e remover os rastros de "CRM".

**Architecture:** Um shell de apresentação compartilhado (`ErrorScreen`) consumido pelo 404 e pelo `error.tsx`; o `global-error.tsx` é independente (estilo/SVG inline, sem Tailwind/barrel/context) porque roda quando o root layout falha.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind, componentes catalogados (`@/components`), `lucide-react`.

> **Verificação (gate do projeto):** este frontend **não tem harness de teste unitário de componente**. O gate canônico (ver `CLAUDE.md` / `AGENTS.md`) é **`npx tsc --noEmit` limpo + validação visual com Playwright via `localhost:88`**. As tasks usam esses dois como verificação. Não introduzir Jest/RTL aqui (YAGNI; foge do padrão do projeto).
>
> **Commits:** os passos de commit estão no plano por convenção, mas neste ambiente **só commitar quando o usuário pedir**. Na execução, agrupe e peça OK antes de `git commit`.

**Spec:** `docs/superpowers/specs/2026-06-09-error-pages-redesign-design.md`

---

## File Structure

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/modules/error/error-screen.tsx` | Criar | Shell visual reutilizável `<ErrorScreen>` (logo + código + título + descrição + ações + marca d'água + rodapé). |
| `src/views/NotFound.tsx` | Editar | View 404: passa conteúdo ao `<ErrorScreen>`. Remove rodapé "CRM". |
| `src/views/AppError.tsx` | Criar | View de erro de runtime (500): consome `<ErrorScreen>`, recebe `{error, reset}`. |
| `src/app/error.tsx` | Criar | Boundary de erro de segmento (Client Component). Renderiza `<AppError>`. |
| `src/app/global-error.tsx` | Criar | Falha catastrófica do root layout. Autossuficiente (inline). |
| `metadata.json` (raiz) | Editar | Remover texto "ez CRM" (arquivo morto, sem imports). |
| `src/config/nav.ts` | Editar | Neutralizar comentário que cita `ezcrm`. |

`src/app/not-found.tsx` **não muda** (já delega para `views/NotFound`).

---

### Task 1: Shell `ErrorScreen`

**Files:**
- Create: `src/modules/error/error-screen.tsx`

- [ ] **Step 1: Criar o componente shell**

```tsx
/**
 * ErrorScreen
 *
 * Shell de apresentação compartilhado pelas telas de erro (404 e runtime).
 * Card/coluna centralizada sobre fundo com gradiente suave, logo EzCall no
 * topo, código grande em gradiente da marca e o headset como marca d'água.
 *
 * NÃO é usado pelo `global-error.tsx` (que precisa ser autossuficiente).
 *
 * @module modules/error/error-screen
 */

"use client";

import React from "react";
import { Button } from "@/components";
import EzCallLogo, { EzCallLogoMark } from "@/components/EzCallLogo";

export interface ErrorScreenAction {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
  icon?: React.ReactNode;
}

export interface ErrorScreenProps {
  code: React.ReactNode;
  title: string;
  description: string;
  actions: ErrorScreenAction[];
  /** Linha mono discreta (ex.: error.digest). Opcional. */
  detail?: string;
}

const ErrorScreen: React.FC<ErrorScreenProps> = ({
  code,
  title,
  description,
  actions,
  detail,
}) => {
  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-secondary via-background to-secondary flex flex-col items-center justify-center p-6 font-sans text-foreground">
      {/* Marca d'água decorativa (headset) */}
      <div
        aria-hidden
        className="pointer-events-none select-none absolute -bottom-16 -right-16 opacity-[0.04]"
      >
        <EzCallLogoMark className="w-[420px] h-auto text-foreground" />
      </div>

      <div className="relative z-10 w-full max-w-md text-center animate-fadeIn">
        <EzCallLogo className="mx-auto mb-10 w-36 h-auto text-foreground" />

        <div className="mb-3 bg-gradient-to-r from-[var(--logo-purple)] to-[var(--logo-cyan)] bg-clip-text text-7xl font-extrabold tracking-tighter text-transparent">
          {code}
        </div>

        <h1 className="mb-3 text-xl font-semibold text-foreground">{title}</h1>
        <p className="mb-10 leading-relaxed text-muted-foreground">
          {description}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          {actions.map((action) => (
            <Button
              key={action.label}
              onClick={action.onClick}
              variant={action.variant ?? "secondary"}
              size="lg"
              className="w-full sm:w-auto"
            >
              {action.icon}
              {action.label}
            </Button>
          ))}
        </div>

        {detail ? (
          <p className="mt-8 font-mono text-xs text-muted-foreground/70 break-all">
            {detail}
          </p>
        ) : null}
      </div>

      <div className="relative z-10 mt-16 text-xs text-muted-foreground">
        EzCall · Plataforma de Atendimento &copy; {new Date().getFullYear()}
      </div>
    </div>
  );
};

export default ErrorScreen;
```

- [ ] **Step 2: Verificar tipos**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros novos referentes a `error-screen.tsx`.
(Atenção: `Button` deve ser exportado pelo barrel `@/components` e aceitar `size="lg"`; `EzCallLogo`/`EzCallLogoMark` aceitam só `className/title/style` — por isso `aria-hidden` fica no `<div>` wrapper, não no SVG.)

- [ ] **Step 3: Commit** (somente após OK do usuário)

```bash
git add src/modules/error/error-screen.tsx
git commit -m "feat(error): add shared ErrorScreen shell component"
```

---

### Task 2: Refatorar `NotFound` (404) + remover rodapé CRM

**Files:**
- Modify: `src/views/NotFound.tsx` (substituir conteúdo inteiro)

- [ ] **Step 1: Reescrever a view usando o shell**

```tsx
/**
 * NotFound Page (404)
 *
 * Página de erro 404 exibida quando uma rota não é encontrada.
 * Oferece voltar à página anterior ou ir ao início. Usa o shell `ErrorScreen`.
 *
 * @module views/NotFound
 */

"use client";

import React, { useCallback } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Home } from "lucide-react";
import ErrorScreen from "@/modules/error/error-screen";

const NotFound = () => {
  const router = useRouter();

  const handleGoBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleGoHome = useCallback(() => {
    router.push("/");
  }, [router]);

  return (
    <ErrorScreen
      code="404"
      title="Página não encontrada"
      description="Não encontramos a página que você procura. Ela pode ter sido movida ou removida."
      actions={[
        {
          label: "Voltar",
          onClick: handleGoBack,
          variant: "secondary",
          icon: <ArrowLeft size={18} />,
        },
        {
          label: "Ir ao início",
          onClick: handleGoHome,
          variant: "primary",
          icon: <Home size={18} />,
        },
      ]}
    />
  );
};

export default NotFound;
```

- [ ] **Step 2: Verificar tipos**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 3: Verificação visual (Playwright)**

Navegar (via `localhost:88`) para uma rota inexistente, ex.: `http://localhost:88/rota-que-nao-existe-xyz`.
Esperado: card centralizado, logo ez.Call no topo, "404" em gradiente roxo→ciano, título/descrição, botões Voltar/Ir ao início, marca d'água do headset, rodapé "EzCall · Plataforma de Atendimento" (sem "CRM"). Screenshot.

- [ ] **Step 4: Commit** (somente após OK do usuário)

```bash
git add src/views/NotFound.tsx
git commit -m "feat(error): redesign 404 with ErrorScreen + drop CRM footer"
```

---

### Task 3: View `AppError` + boundary `error.tsx` (runtime / 500)

**Files:**
- Create: `src/views/AppError.tsx`
- Create: `src/app/error.tsx`

- [ ] **Step 1: Criar a view `AppError`**

```tsx
/**
 * AppError View (erro de runtime / 500)
 *
 * Tela de erro recuperável exibida pelo boundary `app/error.tsx`. Usa o shell
 * `ErrorScreen`. Oferece "Tentar de novo" (reset do segmento) e "Ir ao início".
 *
 * @module views/AppError
 */

"use client";

import React, { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Home } from "lucide-react";
import ErrorScreen from "@/modules/error/error-screen";

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const AppError: React.FC<AppErrorProps> = ({ error, reset }) => {
  const router = useRouter();

  useEffect(() => {
    // Telemetria local (padrão Next para o boundary de erro)
    console.error(error);
  }, [error]);

  const handleGoHome = useCallback(() => {
    router.push("/");
  }, [router]);

  return (
    <ErrorScreen
      code="500"
      title="Algo deu errado"
      description="Ocorreu um erro inesperado. Tente novamente ou volte ao início."
      detail={error?.digest ? `Ref: ${error.digest}` : undefined}
      actions={[
        {
          label: "Tentar de novo",
          onClick: () => reset(),
          variant: "primary",
          icon: <RotateCcw size={18} />,
        },
        {
          label: "Ir ao início",
          onClick: handleGoHome,
          variant: "secondary",
          icon: <Home size={18} />,
        },
      ]}
    />
  );
};

export default AppError;
```

- [ ] **Step 2: Criar o boundary `app/error.tsx`**

```tsx
"use client";

import AppError from "@/views/AppError";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <AppError error={error} reset={reset} />;
}
```

- [ ] **Step 3: Verificar tipos**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Verificação visual (Playwright) — opcional/dev**

Para disparar o boundary, criar temporariamente um Client Component que faz `throw new Error("teste")` numa rota protegida, navegar e capturar a tela (código "500", botão "Tentar de novo"). **Reverter o throw** após o screenshot. Se preferir não mexer em rotas reais, validar só o tipo + inspeção do markup do componente.

- [ ] **Step 5: Commit** (somente após OK do usuário)

```bash
git add src/views/AppError.tsx src/app/error.tsx
git commit -m "feat(error): add runtime error boundary (error.tsx + AppError view)"
```

---

### Task 4: `global-error.tsx` autossuficiente

**Files:**
- Create: `src/app/global-error.tsx`

- [ ] **Step 1: Criar o global-error independente (inline)**

```tsx
/**
 * Global Error (falha catastrófica do root layout)
 *
 * Renderizado pelo Next quando o próprio root layout/providers falham.
 * Por isso é AUTOSSUFICIENTE: renderiza <html>/<body> próprios, estilos inline
 * e SVG do headset inline com cores fixas — NÃO depende de Tailwind, do barrel
 * `@/components`, do tema (CSS vars) nem de context.
 */

"use client";

import React, { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "20px",
          padding: "24px",
          background:
            "linear-gradient(135deg, #f4f5fb 0%, #ffffff 50%, #f4f5fb 100%)",
          color: "#293056",
          fontFamily:
            "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          textAlign: "center",
        }}
      >
        {/* Headset mark inline — cores fixas da marca (light) */}
        <svg
          viewBox="0 22 174 106"
          width="120"
          height="74"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="EzCall"
        >
          <path
            fill="#16efff"
            d="M173.72,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z"
          />
          <path
            fill="#16efff"
            d="M29.39,121.33c0,2.55-2.54,4.61-5.68,4.61h-15.16c-3.14,0-5.68-2.07-5.68-4.61v-30.75c0-2.55,2.54-4.61,5.68-4.61h15.16c3.14,0,5.68,2.07,5.68,4.61v30.75Z"
          />
          <path
            fill="#2921c1"
            d="M164.42,79.22c-3.92-11.52-10.46-22.08-19.32-30.94-15.22-15.23-35.47-23.61-57-23.61s-41.37,8.4-56.37,23.67c-8.61,8.76-15.13,19.31-19.24,30.88h11.21c1.01,0,2,.11,2.95.33,10.61-24.66,34.17-41.63,61.45-41.63s52.06,17.18,62.21,41.54c.83-.16,1.69-.24,2.57-.24h11.54Z"
          />
          <path
            fill="#5738f9"
            fillRule="evenodd"
            d="M64.93,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z"
          />
          <path
            fill="#5738f9"
            fillRule="evenodd"
            d="M97.94,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z"
          />
          <path
            fill="#5738f9"
            fillRule="evenodd"
            d="M130.96,105.18c0,5.33-4.32,9.65-9.65,9.65s-9.65-4.32-9.65-9.65,4.32-9.65,9.65-9.65,9.65,4.32,9.65,9.65Z"
          />
        </svg>

        <h1 style={{ fontSize: "22px", fontWeight: 600, margin: 0 }}>
          Erro inesperado
        </h1>
        <p
          style={{
            margin: 0,
            maxWidth: "420px",
            lineHeight: 1.6,
            color: "#5b6178",
          }}
        >
          Encontramos um problema ao carregar a aplicação. Tente recarregar.
        </p>

        <button
          type="button"
          onClick={() => reset()}
          style={{
            cursor: "pointer",
            border: "none",
            borderRadius: "10px",
            padding: "12px 24px",
            fontSize: "14px",
            fontWeight: 700,
            color: "#ffffff",
            background: "#5738f9",
            boxShadow: "0 2px 8px rgba(87,56,249,0.25)",
          }}
        >
          Recarregar
        </button>
      </body>
    </html>
  );
}
```

- [ ] **Step 2: Verificar tipos**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 3: Verificação**

`global-error` é difícil de disparar naturalmente (exige falha no root layout). Validar por inspeção: o arquivo não importa nada de `@/components`/Tailwind, renderiza `<html>/<body>` próprios e o SVG aparece com cores fixas. (Opcional: forçar throw no root layout em dev, validar, reverter.)

- [ ] **Step 4: Commit** (somente após OK do usuário)

```bash
git add src/app/global-error.tsx
git commit -m "feat(error): add self-contained global-error boundary"
```

---

### Task 5: Limpeza de rastros de CRM

**Files:**
- Modify: `metadata.json` (raiz do `ez-call-frontend`)
- Modify: `src/config/nav.ts` (linha do comentário com `ezcrm`)

- [ ] **Step 1: Reescrever `metadata.json`**

Substituir o conteúdo por:

```json
{
  "name": "EzCall",
  "description": "Plataforma de atendimento: PABX, Call Center, filas e monitoramento em tempo real.",
  "requestFramePermissions": [
    "microphone"
  ]
}
```

- [ ] **Step 2: Neutralizar comentário em `nav.ts`**

Localizar (≈ linha 5):
```
 * um `title` (cabeçalho em caixa-alta, padrão da referência `ezcrm`) ou
```
Trocar por:
```
 * um `title` (cabeçalho em caixa-alta, padrão de referência do design system) ou
```

- [ ] **Step 3: Verificar que não sobrou CRM visível**

Run:
```bash
cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && \
grep -rin "crm" src metadata.json
```
Expected: nenhum match (ou nada visível ao usuário). As pastas `_backup_before_*` ficam fora do escopo.

- [ ] **Step 4: Commit** (somente após OK do usuário)

```bash
git add metadata.json src/config/nav.ts
git commit -m "chore: remove leftover CRM traces (metadata + nav comment)"
```

---

### Task 6: Verificação final

- [ ] **Step 1: Type-check geral**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: limpo.

- [ ] **Step 2: Validação visual final (Playwright)**

Capturar screenshot do 404 redesenhado (`localhost:88/rota-inexistente`) em light e dark, confirmando: logo, código em gradiente, marca d'água, botões, rodapé sem "CRM". (error/global-error conforme Tasks 3/4.)

- [ ] **Step 3: Commit final** (se houver pendências; somente após OK do usuário)

```bash
git add -A
git commit -m "feat(error): error pages redesign + CRM cleanup"
```

---

## Self-Review (preenchido)

**1. Cobertura do spec:**
- 404 redesenhado → Task 2 ✓
- error.tsx (runtime/500) → Task 3 ✓
- global-error autossuficiente → Task 4 ✓
- Shell compartilhado `ErrorScreen` → Task 1 ✓
- Marca d'água + gradiente + logo → Task 1 ✓
- CRM: rodapé → Task 2; metadata.json → Task 5; nav.ts → Task 5 ✓ (`_backup_*` fora de escopo, conforme spec)
- Verificação tsc + Playwright → Tasks 2/3/6 ✓

**2. Placeholders:** nenhum TBD/TODO; todo código completo.

**3. Consistência de tipos:** `ErrorScreenProps`/`ErrorScreenAction` definidos na Task 1 e usados igual nas Tasks 2/3 (`code`, `title`, `description`, `actions[]`, `detail`). `variant` restrito a `"primary" | "secondary"` (compatível com `Button`). `error: Error & { digest?: string }` idêntico em `AppError`, `error.tsx` e `global-error.tsx`.
