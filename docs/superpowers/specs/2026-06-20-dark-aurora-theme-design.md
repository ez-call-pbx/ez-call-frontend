# Dark Aurora — tema alternativo (skin) admin-only

**Data:** 2026-06-20
**Projeto:** `ez-call-frontend`
**Escopo:** frontend-only. Workspace não-git → não commitado (convenção do projeto).

## Resumo

Adicionar um terceiro visual ao app — **Dark Aurora** — uma paleta grafite/lavanda
inspirada no dark theme do `ezflow/flowbuilder` (`#1a1b1e` de fundo, surfaces um tom
acima, accent roxo-lavanda `#8b8fdc`). Diferente do dark atual (preto puro `#080808` +
indigo), Dark Aurora é uma **skin independente**, ligada/desligada por um **toggle em
`/settings` visível só para admin**, persistida em `localStorage`, aplicada ao
**navegador inteiro** e que **força o visual escuro** (ignora o toggle claro/escuro do
header enquanto estiver ligada).

**Escopo v1: somente cores.** Sem mudar radius, fontes, espaçamentos ou tokens de
gráfico.

## Decisões (tomadas com o usuário)

1. **Skin independente (on/off)** — chave `localStorage` própria + arquivo CSS próprio.
   **Não** toca no `ThemeProvider` existente nem no toggle claro/escuro do header.
2. **Abrangência: o navegador inteiro** — aplicada no `<html>`, cobre área admin **e**
   painel do operador no mesmo browser. (O *controle* é admin-only; o *efeito* é global.)
3. **Força Dark Aurora escuro** — quando ligada, o toggle claro/escuro do header não tem
   efeito visível; volta a valer ao desligar.
4. **Controle só no admin** — o toggle vive em `/settings` sob `<Can perm="admin">`.
5. **Nome: Dark Aurora.** A paleta vem do flowbuilder; só o nome é Dark Aurora.

## Contexto do código atual (fatos verificados)

- **Tema atual** = classe `.dark` no `<html>` + tokens HSL shadcn em
  `src/app/globals.css` (`:root` = light, `.dark` = dark preto puro). Tokens:
  `--background --foreground --card --card-foreground --popover --popover-foreground
  --primary --primary-foreground --secondary --secondary-foreground --muted
  --muted-foreground --accent --accent-foreground --destructive --destructive-foreground
  --border --input --ring`. Extras fora do shadcn: `--sidebar-bg --sidebar-text
  --sidebar-text-muted --main-bg --color-primary --color-primary-dark --logo-*`.
- **`ThemeProvider`** (`src/providers/ThemeProvider.tsx`) — lê/grava
  `localStorage["ezcall_theme"]` (`light|dark`) e, num `useEffect`, faz
  `root.classList.toggle("dark", theme === "dark")`. Roda na montagem e a cada mudança
  de `theme`.
- **Anti-FOUC** (`src/app/layout.tsx` l.72-104) — script inline que aplica `.dark`
  **antes** do React montar, lendo `localStorage["ezcall_theme"]`. `<html>` já tem
  `suppressHydrationWarning`.
- **Transição suave** — `globals.css` aplica `transition` de cor/fundo em `html *`
  (0.3s) → trocar a skin já anima de graça.
- **848 utilitários `dark:`** hardcoded em 99 arquivos (`dark:text-emerald-400`,
  `dark:bg-red-900/30`, badges de status, etc.). **Só renderizam certo com `.dark`
  presente** → Dark Aurora precisa co-aplicar `.dark`, não basta sobrescrever tokens.
- **`Settings.tsx`** — renderiza as seções num `<Card>`; já tem um bloco
  `<Can perm="admin">` (envolve `ProcessingHealthSection`). É o ponto de entrada do
  toggle. Módulos da tela ficam em `src/modules/settings/` (barrel `index.ts`).

## Arquitetura

Três peças novas + duas fiações mínimas:

| Peça | Caminho | Papel |
|---|---|---|
| **CSS do tema** (separado) | `src/styles/theme-dark-aurora.css` | Override **unlayered** dos tokens sob `html[data-skin="dark-aurora"]` com a paleta flowbuilder. |
| **Lógica/provider** | `src/providers/DarkAuroraProvider.tsx` | Estado `enabled`, aplica `data-skin` + `.dark`, `MutationObserver` que re-afirma `.dark`. Expõe `useDarkAurora()`. |
| **Constantes/util** | `src/lib/dark-aurora.ts` | `DARK_AURORA_KEY="ezcall_skin"`, valor `"dark-aurora"`, `applyDarkAurora(on)`, `resolveBaseDark()`. |
| **UI do toggle** | `src/modules/settings/dark-aurora-section.tsx` (+ export no barrel) | Seção "Aparência" com `Switch`. |
| Fiação 1 | edita `src/app/layout.tsx` | `import "@/styles/theme-dark-aurora.css"` (após globals) + estender script anti-FOUC + montar `<DarkAuroraProvider>`. |
| Fiação 2 | edita `src/views/Settings.tsx` | Render `<DarkAuroraSection>` dentro de `<Can perm="admin">`. |

### Mecanismo (como "vence" e força escuro)

1. **Override unlayered** — `theme-dark-aurora.css` define os tokens em
   `html[data-skin="dark-aurora"] { ... }` **fora de qualquer `@layer`**, importado
   **depois** de `globals.css`. Regras unlayered ganham de `@layer base` na cascata →
   batem `:root` e `.dark` de forma determinística (sem `!important`).
2. **Co-aplicar `.dark`** — ligar a skin também adiciona a classe `.dark` no `<html>`,
   para os 848 utilitários `dark:` dispararem (badges/status coloridos). O override
   re-tinta só os tokens semânticos; os utilitários `dark:` (cores fixas do Tailwind,
   ex. `emerald-400`) ficam legíveis sobre o grafite.
3. **Self-healing `.dark`** — enquanto a skin está ligada, um `MutationObserver` em
   `document.documentElement` (filtro `class`) re-adiciona `.dark` caso o `ThemeProvider`
   a remova (ele faz isso na montagem e quando o usuário usa o toggle do header). Isso
   honra "ignora o header / sempre escuro" **sem editar o `ThemeProvider`**.
4. **Ao desligar** — remove `data-skin`, desconecta o observer e reconcilia `.dark` com
   o tema base real via `resolveBaseDark()` (espelha a lógica do `ThemeProvider`: lê
   `ezcall_theme`; `dark`→mantém `.dark`, `light`→remove, ausente→`prefers-color-scheme`).
5. **Anti-FOUC** — snippet inline novo em `layout.tsx`: lê `localStorage["ezcall_skin"]`;
   se `"dark-aurora"`, adiciona `data-skin="dark-aurora"` **e** `.dark` antes da
   hidratação, evitando flash do tema antigo.

### Persistência (segue o padrão do tema, não o `usePreference`)

`localStorage["ezcall_skin"]` = `"dark-aurora"` | ausente/`"default"`, **direto no
localStorage** (como `ezcall_theme`). Decisão consciente de **não** usar `usePreference`:
a skin precisa aplicar **antes da hidratação** (anti-FOUC) e vale **por navegador** (não
por `uid` do JWT) — o precedente correto é o do tema, não o das preferências por usuário.

## Paleta (flowbuilder → tokens EzCall)

Valores HSL iniciais (verificar contraste no Playwright; ajustar se necessário):

```css
/* src/styles/theme-dark-aurora.css — unlayered, importado após globals.css */
html[data-skin="dark-aurora"] {
  /* superfícies */
  --background: 225 7% 11%;        /* #1a1b1e ez-bg */
  --card: 228 8% 13%;             /* #1e1f23 ez-surface */
  --popover: 228 8% 13%;          /* #1e1f23 */
  --secondary: 224 8% 16%;        /* #26282c ez-surface-hover */
  --muted: 224 8% 16%;            /* #26282c */
  --accent: 224 8% 16%;           /* #26282c (hover) */
  --main-bg: 220 7% 8%;           /* #131416 ez-canvas (área de conteúdo) */
  --sidebar-bg: 228 8% 13%;       /* surface */

  /* texto */
  --foreground: 218 11% 92%;      /* #e8eaed ez-text-primary */
  --card-foreground: 218 11% 92%;
  --popover-foreground: 218 11% 92%;
  --secondary-foreground: 218 11% 92%;
  --accent-foreground: 218 11% 92%;
  --muted-foreground: 210 5% 52%; /* #80868b ez-text-muted */
  --sidebar-text: 218 11% 92%;
  --sidebar-text-muted: 210 5% 52%;

  /* bordas */
  --border: 225 7% 24%;           /* #3a3c42 ez-border */
  --input: 225 7% 24%;

  /* accent / brand (roxo-lavanda do flowbuilder) */
  --primary: 237 54% 70%;         /* #8b8fdc ez-accent */
  --primary-foreground: 222 14% 10%; /* texto escuro sobre lavanda claro */
  --ring: 237 54% 70%;
  --color-primary: #8b8fdc;
  --color-primary-dark: #6f73c9;

  color-scheme: dark;
}
```

**Notas de paleta:**
- **`--primary` → lavanda `#8b8fdc`** muda todos os botões primários e o foco/ring para
  o lavanda do flowbuilder (bate com o botão "Salvar" e as linhas de conexão da
  referência). `--primary-foreground` vira escuro para legibilidade sobre o lavanda
  claro — **confirmar no Playwright** (pode virar branco se o render pedir).
- **`--destructive` NÃO é mapeado para o `#f28b82` do flowbuilder.** Lá `--ez-danger` é
  cor de **texto** (com `--ez-danger-bg` escuro atrás); no EzCall `--destructive` é
  **fundo** de botão destrutivo com texto branco. Mapear direto quebraria contraste →
  Dark Aurora mantém um vermelho de botão legível (herdado do `.dark`, podendo ser
  suavizado se destoar). Decisão de v1.
- **Logo (`--logo-*`) e tokens de gráfico** ficam como estão (já dessaturados/escuros e
  legíveis sobre grafite). Fora do escopo v1.
- **Status coloridos** (`dark:text-emerald-400` etc.) vêm dos 848 utilitários `dark:` —
  cobertos por co-aplicar `.dark`, sem override.

## API dos módulos novos

```ts
// src/lib/dark-aurora.ts
export const DARK_AURORA_KEY = "ezcall_skin";
export const DARK_AURORA_VALUE = "dark-aurora";
export function applyDarkAurora(on: boolean): void; // seta/limpa data-skin + .dark
export function resolveBaseDark(): boolean;          // lê ezcall_theme p/ reconciliar .dark
```

```tsx
// src/providers/DarkAuroraProvider.tsx
export function useDarkAurora(): {
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  toggle: () => void;
};
export const DarkAuroraProvider: React.FC<{ children: React.ReactNode }>;
```

A seção de Settings usa o **mesmo `Switch`** que o `SettingsSectionCard` usa nos toggles
de `module`, para consistência visual. Copy: título **"Dark Aurora"**, descrição curta
("Visual escuro alternativo, inspirado no flowbuilder. Vale só neste navegador.").

## Componentes / unidades e responsabilidades

- `dark-aurora.ts` — **estado em DOM/localStorage**: lê/escreve a chave, aplica
  atributo+classe, resolve o tema base. Sem React. Testável isolado.
- `DarkAuroraProvider.tsx` — **ponte React**: espelha o estado, expõe hook, gerencia o
  `MutationObserver`. Depende de `dark-aurora.ts`.
- `theme-dark-aurora.css` — **só apresentação**: os tokens. Sem JS.
- `dark-aurora-section.tsx` — **só UI**: consome `useDarkAurora()` + `Switch`. Gated por
  `<Can perm="admin">` no caller.
- `layout.tsx` / `Settings.tsx` — **fiação**: import, provider, anti-FOUC, render.

## Fluxo de dados

```
[Settings toggle] --useDarkAurora().toggle()--> [DarkAuroraProvider]
    -> applyDarkAurora(on) -> localStorage["ezcall_skin"] + <html data-skin> + .dark
    -> (on) MutationObserver re-afirma .dark se removido
    -> (off) resolveBaseDark() reconcilia .dark com ezcall_theme
[reload] -> script anti-FOUC lê localStorage["ezcall_skin"] -> aplica antes da hidratação
CSS: html[data-skin="dark-aurora"] (unlayered) sobrescreve tokens > :root/.dark
```

## Tratamento de erros / borda

- `localStorage` indisponível (modo privado) → `try/catch`, tolera (igual ao
  `ThemeProvider`). Skin simplesmente não persiste.
- SSR → sem `window`; provider inicia `enabled=false`, anti-FOUC + efeito reconciliam no
  cliente.
- Header em **light** com skin **ligada** → `MutationObserver` re-afirma `.dark`; tokens
  ficam grafite de qualquer forma (override vence). Honra "ignora o header".
- Operador no mesmo browser → herda a skin (decisão 2). Esperado.

## Plano de verificação

- `npx tsc --noEmit` limpo (gate obrigatório do projeto).
- Playwright:
  1. `/settings` como admin → seção "Aparência" visível; como não-admin → ausente.
  2. Ligar → app fica grafite/lavanda; recarregar → persiste sem flash (anti-FOUC).
  3. Com skin ligada, usar o toggle claro/escuro do header → **sem efeito visível**
     (`.dark` re-afirmado; tokens grafite).
  4. Abrir um `Dialog`/`Popover` (portal no body) → herda a paleta (prova do `<html>`).
  5. Conferir um badge de status colorido (ex. relatório) → cores `dark:` corretas.
  6. Desligar → volta ao tema base (claro/escuro) do usuário.
  7. Contraste do botão primário (lavanda) e foreground → ajustar HSL se preciso.

## Fora de escopo (v1 / YAGNI)

- Radius (6/8/12px) e fonte (Inter) do flowbuilder — só cores nesta versão.
- Tokens de gráfico e logo.
- Mapear `#f28b82` para `--destructive`.
- Seletor de múltiplos temas / 3ª opção no header (foi descartado em favor do skin
  independente).
- Persistência por usuário (`usePreference`) / sync entre dispositivos.

## Addendum 2026-06-20 (ajustes do usuário durante a implementação)

1. **Accent = indigo vivo do tema dark, não a lavanda do flowbuilder.** `--primary`/`--ring`
   = `239 84% 67%` (`#4f46e5`), `--primary-foreground` = `0 0% 100%` (branco),
   `--color-primary`/`--color-primary-dark` = `#4f46e5`/`#4338ca`. As superfícies grafite
   permanecem do flowbuilder; só o accent passou a ser o indigo do EzCall (mais vivo).
   (O `--border` foi a `225 7% 18%` por ajuste fino.)
2. **Esconder o toggle "Alterar tema" enquanto a skin estiver ligada.** Como a skin força
   o escuro, o toggle claro/escuro não tem efeito → fica oculto. Implementado nos 3 pontos
   que renderizam o toggle, gateados por `useDarkAurora().enabled`:
   `components/Sidebar.tsx` (menu admin), `components/MonitoringShell.tsx` (monitoramento),
   `modules/operator/operator-dashboard.tsx` (operador). Reaparece ao desligar a skin.
   Isso torna o `MutationObserver` (re-afirma `.dark`) uma defesa secundária em vez do
   caminho principal — o toggle some, então o usuário não tem mais como mexer no tema base
   enquanto a skin está ativa.

3. **Bordas: gerais 18% × campos de formulário 24%.** `--border` = `225 7% 18%` (cards,
   divisores, painéis) e `--input` = `225 7% 24%` (mais visível nos campos). **Descoberta
   importante:** neste código os campos NÃO consumiam `--input` — (a) os `<input>`/
   `<textarea>`/`<select>` nativos têm o `border-color` cravado por regras base de alta
   especificidade em `globals.css` (`input:not([checkbox])...` e `.dark input:not(...)`),
   e (b) os componentes de formulário (input/Select/Combobox/MultiSelect/DatePicker/
   Checkbox/RadioGroup) usavam a classe `border-border`. Para "tudo do form = `--input`"
   (decisão do usuário 2026-06-20) foram feitas duas mudanças que valem para TODOS os temas
   (impacto desprezível em claro/escuro — `--border`/`--input` diferem ~1-2% de luminância
   lá):
   - **`globals.css`** (regras base): `@apply border-border` → `@apply border-input` nos
     blocos de `input/select` e `textarea`; e `.dark input/select/textarea { border-color:
     hsl(var(--border)) }` → `hsl(var(--input))`. Mantidos: `:hover`/`:focus` (`--primary`)
     e `[readonly]` (`--border`, neutro).
   - **Componentes** (`border-border` → `border-input` apenas no gatilho/controle): `ui/
     input.tsx`, `Form/Fields/{Select(×2),Combobox,ComboboxMultiple,MultiSelect(×2),
     DatePicker(×2),Checkbox(×2),RadioGroup(×2)}`. Mantidos `border-border` (são superfície,
     não campo): painel do `TimePicker` e o chip do `ui/multi-select`.

Validado ao vivo (Playwright): **Dark Aurora** — admin vê o toggle; ligar → grafite
(`body rgb(26,27,30)`, main canvas, sidebar grafite) com `.dark` forçado sobre base light;
primary indigo `rgb(100,103,242)`; campos de form (input nativo + gatilho Radix combobox)
`rgb(57,59,65)` = 24% × cards/divisores `rgb(43,44,49)` = 18%; toggle de tema oculto quando
ligado / volta quando desligado; desligar → reverte para light. **Tema claro** — sem
regressão: input `rgb(226,232,240)` (`--input`) × card `rgb(233,237,244)` (`--border`).

4. **Tema dark NORMAL (pretão) — bordas dos campos tornadas visíveis (decisão do usuário).**
   **Gotcha/regressão:** ao padronizar os campos para `--input` (item 3), o tema dark quebrou —
   no `.dark` o `--input` era `0 0% 12%`, **idêntico ao `--secondary` (12%, o fundo do campo)**,
   então a borda do campo ficou da mesma cor do fundo e **sumiu**. (Light e Dark Aurora não
   sofreram: lá `--input` ≠ fundo do campo.) **Fix de raiz:** tornar `--input` distinto do
   `--secondary` no bloco `.dark` do `globals.css`. O usuário ajustou o valor ao vivo e fixou em
   **`--input: 0 0% 16%`** (`#292929`) — borda visível mas suave, sobre o fundo `--secondary 12%`,
   com as bordas gerais (`--border 0 0% 11%`) mantidas discretas. Efeito colateral aceito: o
   trilho do switch *desligado* (`bg-input`) no dark ficou levemente mais claro (12%→16%).
   Único arquivo: `globals.css` `.dark` (linha do `--input`). Light (`--input` 91.4%) e Dark
   Aurora (`--input` 24%, override próprio) intactos.
```
