# Sidebar — Item "Relatórios" em PABX e Call Center — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar item "Relatórios" como pai expansível (acordeon inline) dentro dos grupos PABX e Call Center do sidebar do EzCall, e remover o `<ReportsDropdown>` de todas as 9 views que o consomem.

**Architecture:** O `NavItem.children` deixa de ser legado e passa a ser consumido pelo `Sidebar.tsx` como acordeon inline com persistência de estado via `usePreference` (chave por usuário). O componente `ReportsDropdown` e o mapa `moduleReports` são deletados — não há mais consumidores depois da limpeza. Permissão `reports` gateia o item pai e os filhos.

**Tech Stack:** Next.js 14 App Router · React 19 · TypeScript · Tailwind · `lucide-react` · `usePreference` (`@/lib/preferences`) · sem suíte de testes automatizados — validação por `npx tsc --noEmit`, `npm run lint` e smoke via Playwright em `http://localhost:88`.

**Spec:** [docs/superpowers/specs/2026-05-21-sidebar-relatorios-design.md](../specs/2026-05-21-sidebar-relatorios-design.md)

---

## File Structure

### Arquivos editados (estruturais)
- `src/config/nav.ts` — adiciona "Relatórios" com `children` em PABX e Call Center; remove `adminNavItems`, `getVisibleNavItems`, `moduleReports`, `ModuleReport`; atualiza JSDoc; permite `isItemVisible` recursivo em filhos.
- `src/components/Sidebar.tsx` — passa a renderizar pai com `children` como acordeon inline; clique no pai colapsado expande o sidebar e abre o acordeon.
- `src/components/index.ts` — remove o export `ReportsDropdown`.

### Arquivos editados (9 views — remoção mecânica)
- `src/views/Pbx.tsx`, `src/views/PbxDepartamentos.tsx`, `src/views/PbxRamais.tsx`
- `src/views/CallCenter.tsx`, `src/views/CallCenterProjetos.tsx`, `src/views/CallCenterPausas.tsx`, `src/views/CallCenterOperadores.tsx`
- `src/views/CallCenterRelatorioAnalitico.tsx`, `src/views/CallCenterRelatorioSintetico.tsx`

### Arquivo deletado
- `src/components/ReportsDropdown.tsx`

### Arquivo opcional
- `src/views/StyleGuide.tsx` — checar 2 menções a "Relatórios" e ajustar/remover se forem exemplo do dropdown removido.

---

## Convenções deste plano

- **Sem TDD** — repositório não tem `vitest`/`jest`. Cada tarefa termina com `npx tsc --noEmit` (gate obrigatório) e, quando muda UI, com um smoke manual descrito.
- **Sem `git commit` automático** — o usuário tem regra "não criar commits sem pedido". Cada tarefa termina com `git status` para o user revisar antes de commitar manualmente.
- **Imports do barrel** — sempre `from "@/components"`, nunca de `@/components/ui/*` (CLAUDE.md do frontend).
- **Acesso em dev** — sempre via `http://localhost:88` (não `:3000`).

---

## Task 1: Estender `nav.ts` — children, "Relatórios" e filtragem recursiva

**Files:**
- Modify: `src/config/nav.ts`

Esta tarefa transforma `NavItem.children` em campo de primeira classe, acrescenta o item "Relatórios" nos dois grupos, ensina `getVisibleNavGroups` a filtrar filhos por permissão, e remove o código morto (`adminNavItems`, `getVisibleNavItems`, `moduleReports`, `ModuleReport`).

- [ ] **Step 1: Adicionar `FileBarChart` aos imports**

Em `src/config/nav.ts`, na lista de imports de `lucide-react` (linhas 17-36), adicionar `FileBarChart` em ordem alfabética (entre `Briefcase` e `Headphones`):

```ts
import {
  Home,
  LayoutDashboard,
  Building2,
  PhoneCall,
  Headphones,
  Briefcase,
  FileBarChart,
  Pause,
  UserCog,
  List,
  Target,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneForwarded,
  Activity,
  Users,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
```

- [ ] **Step 2: Atualizar JSDoc do `NavItem.children`**

Localizar (linhas 43-44):

```ts
  /** Submenus exibidos quando o item-pai está ativo (legado — mantido para compat). */
  children?: NavItem[];
```

Substituir por:

```ts
  /**
   * Submenu inline (acordeon) exibido sob o item-pai no Sidebar.
   * Quando presente, clicar no pai apenas alterna expand/collapse — não navega.
   * A rota `href` do pai é usada como chave de preferência (`ui.sidebar.expanded.<href>`)
   * e para a regra de "ativo" via `startsWith`.
   */
  children?: NavItem[];
```

- [ ] **Step 3: Reescrever o JSDoc do topo do arquivo**

Localizar o bloco JSDoc no topo (linhas 1-14) e substituí-lo por:

```ts
/**
 * Configuração da navegação principal do EzCall.
 *
 * O sidebar é organizado em **grupos** (um por módulo). Cada grupo pode ter
 * um `title` (cabeçalho em caixa-alta, padrão da referência `ezcrm`) ou
 * nenhum (`title: null`) — neste caso os itens ficam soltos no topo, sem
 * header.
 *
 * Itens com `children` viram **acordeon inline** no Sidebar: clicar no pai
 * alterna expand/collapse (sem navegar); o estado é persistido por usuário
 * via `usePreference` com chave `ui.sidebar.expanded.<href>`. Filtros de
 * permissão (`requires`) são aplicados recursivamente — um pai sem filhos
 * visíveis desaparece.
 *
 * @module config/nav
 */
```

- [ ] **Step 4: Adicionar "Relatórios" no grupo PABX**

Localizar o grupo PABX (linhas ~81-89). Após o item "Ramais", acrescentar:

```ts
      {
        label: "Relatórios",
        href: "/pbx/relatorios",
        icon: FileBarChart,
        requires: "reports",
        children: [
          { label: "Analítico", href: "/pbx/relatorios/analitico", requires: "reports" },
          { label: "Sintético", href: "/pbx/relatorios/sintetico", requires: "reports" },
        ],
      },
```

Grupo PABX inteiro deve ficar:

```ts
  {
    title: "PABX",
    module: "pbx",
    requires: "pbx",
    items: [
      { label: "Dashboard", href: "/pbx", icon: LayoutDashboard },
      { label: "Departamentos", href: "/pbx/departamentos", icon: Building2 },
      { label: "Ramais", href: "/pbx/ramais", icon: PhoneCall },
      {
        label: "Relatórios",
        href: "/pbx/relatorios",
        icon: FileBarChart,
        requires: "reports",
        children: [
          { label: "Analítico", href: "/pbx/relatorios/analitico", requires: "reports" },
          { label: "Sintético", href: "/pbx/relatorios/sintetico", requires: "reports" },
        ],
      },
    ],
  },
```

- [ ] **Step 5: Adicionar "Relatórios" no grupo Call Center**

Localizar o grupo Call Center (linhas ~90-100). Após o item "Operadores", acrescentar análogo:

```ts
  {
    title: "Call Center",
    module: "callcenter",
    requires: "callcenter",
    items: [
      { label: "Dashboard", href: "/call-center", icon: LayoutDashboard },
      { label: "Projetos", href: "/call-center/projetos", icon: Briefcase },
      { label: "Pausas", href: "/call-center/pausas", icon: Pause },
      { label: "Operadores", href: "/call-center/operadores", icon: UserCog },
      {
        label: "Relatórios",
        href: "/call-center/relatorios",
        icon: FileBarChart,
        requires: "reports",
        children: [
          { label: "Analítico",    href: "/call-center/relatorios/analitico",    requires: "reports" },
          { label: "Sintético",    href: "/call-center/relatorios/sintetico",    requires: "reports" },
          { label: "Pausas",       href: "/call-center/relatorios/pausas",       requires: "reports" },
          { label: "Desbloqueios", href: "/call-center/relatorios/desbloqueios", requires: "reports" },
        ],
      },
    ],
  },
```

- [ ] **Step 6: Tornar `isItemVisible` recursivo nos filhos**

Localizar (linhas ~231-235):

```ts
function isItemVisible(item: NavItem, user: AdminUser): boolean {
  if (item.adminOnly && user.role !== "ADMIN") return false;
  if (item.requires && !userHasAny(user, item.requires)) return false;
  return true;
}
```

Não alterar o corpo dessa função — ela continua válida para um item isolado. A filtragem recursiva é responsabilidade de `getVisibleNavGroups`.

Localizar `getVisibleNavGroups` (linhas ~251-259) e substituir por:

```ts
/**
 * Resolve grupos visíveis para o usuário corrente, já com itens filtrados
 * por `adminOnly`, `requires` (permissão) e `module` (feature flag).
 *
 * Para itens com `children`, filhos também passam por `isItemVisible`. Se um
 * item-pai termina sem filhos visíveis após o filtro, ele é removido (não
 * faz sentido mostrar um pai vazio que não navega).
 *
 * Grupos sem itens visíveis são removidos.
 */
export function getVisibleNavGroups(user: AdminUser): NavGroup[] {
  return adminNavGroups
    .filter((group) => isGroupVisible(group, user))
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => isItemVisible(item, user))
        .map((item) => {
          if (!item.children) return item;
          const visibleChildren = item.children.filter((c) => isItemVisible(c, user));
          return { ...item, children: visibleChildren };
        })
        .filter((item) => !item.children || item.children.length > 0),
    }))
    .filter((group) => group.items.length > 0);
}
```

- [ ] **Step 7: Remover código morto — `adminNavItems`, `getVisibleNavItems`, `ModuleReport`, `moduleReports`**

Remover do arquivo (em ordem de aparição):

1. O bloco `export const adminNavItems: NavItem[] = [ ... ];` inteiro (linhas ~138-200).
2. O comentário JSDoc imediatamente acima dele que diz "Lista achatada legada — mantida para compatibilidade...".
3. A interface `export interface ModuleReport { ... }` e a const `export const moduleReports: Record<string, ModuleReport[]> = { ... };` (linhas ~206-222), incluindo o JSDoc acima.
4. A função `export function getVisibleNavItems(user: AdminUser): NavItem[] { ... }` no final (linhas ~262-269).

Após a remoção, o arquivo deve terminar em `getVisibleNavGroups`. Verifique que não há referências internas pendentes — buscar no próprio arquivo por `adminNavItems`, `moduleReports`, `ModuleReport`, `getVisibleNavItems`.

- [ ] **Step 8: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: zero erros.

Se reclamar de import não usado (por exemplo, algum ícone que só era usado em `adminNavItems`), removê-lo da lista de imports do `lucide-react`.

- [ ] **Step 9: Verificar que ninguém consumia o código removido**

Run:
```bash
grep -rn "adminNavItems\|getVisibleNavItems\|moduleReports\|ModuleReport" src
```
Expected: vazio. Se houver match no `ReportsDropdown.tsx` ou views, **deixar por enquanto** — vamos limpar nas Tasks 4 e 5. Qualquer outro match (que não seja `ReportsDropdown.tsx`) é blocker — pare e investigue.

- [ ] **Step 10: `git status` para inspeção do user**

Run: `git status`
Expected: 1 arquivo modificado (`src/config/nav.ts`).

---

## Task 2: Sidebar renderiza acordeon (modo expandido)

**Files:**
- Modify: `src/components/Sidebar.tsx`

Esta tarefa adiciona o render de pai com `children` no sidebar **expandido**. O modo colapsado (80px) fica para a Task 3.

- [ ] **Step 1: Adicionar imports**

No topo de `src/components/Sidebar.tsx` (linhas 3-15), localizar a importação de `lucide-react` e acrescentar `ChevronRight` se ainda não estiver presente (já está em uso para o toggle de collapse), e importar `usePreference`:

```ts
import { usePreference } from "@/lib/preferences";
```

`ChevronRight` já é importado (linha 9) — confirmar e não duplicar.

- [ ] **Step 2: Atualizar `isItemActive` para pai com children**

Localizar a função `isItemActive` (linhas 77-85) e substituir por:

```ts
  /**
   * Item está ativo se:
   * - `/` (Home) → pathname exato.
   * - Pai com `children` (ex.: `/pbx/relatorios`) → pathname começa com `href + "/"`
   *   (a própria rota `/pbx/relatorios` não tem página).
   * - Dashboard de módulo (ex.: `/pbx`) → pathname exato.
   * - Demais → pathname exato OU pathname começa com `href + "/"`.
   */
  const isItemActive = (href: string, hasChildren = false) => {
    if (!pathname) return false;
    if (href === "/") return pathname === "/";
    if (hasChildren) return pathname.startsWith(href + "/");
    const isModuleDashboard = href.split("/").length === 2;
    if (isModuleDashboard) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  };
```

Notar: o segundo parâmetro `hasChildren` é opcional (default `false`) — não quebra chamadas existentes.

- [ ] **Step 3: Extrair um componente `NavItemButton` para a folha (refactor)**

Antes de adicionar acordeon, extrair o bloco de render do botão de item (linhas atuais ~192-275) para uma função local componível. Dentro de `Sidebar.tsx`, **acima** do `return (` do componente principal, criar:

```tsx
  const renderLeafItem = (item: NavItem, depth: 0 | 1 = 0) => {
    const active = isItemActive(item.href);
    const sizeClasses = depth === 1
      ? "!justify-start px-3 py-1.5 text-sm"
      : isCollapsed
        ? "justify-center p-3"
        : "!justify-start px-3 py-2.5";
    return (
      <div key={item.href} className="relative group">
        <Button
          onClick={() => handleNavigation(item.href)}
          variant="ghost"
          className={`w-full rounded-lg transition-all duration-200 relative ${sizeClasses} hover:bg-foreground/5`}
          style={{
            backgroundColor: active ? "hsl(var(--primary) / 0.10)" : "transparent",
            color: active ? "hsl(var(--sidebar-text))" : "hsl(var(--sidebar-text-muted))",
          }}
        >
          {!isCollapsed && (
            <>
              {depth === 0 && item.icon && (
                <item.icon
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0"
                  style={{
                    color: active ? "hsl(var(--sidebar-text))" : "hsl(var(--sidebar-text-muted))",
                  }}
                />
              )}
              <span
                className="text-sm font-medium leading-tight text-left flex-1 min-w-0 truncate"
                style={{
                  color: active ? "hsl(var(--sidebar-text))" : "hsl(var(--sidebar-text-muted))",
                }}
              >
                {item.label}
              </span>
            </>
          )}

          {isCollapsed && depth === 0 &&
            (item.icon ? (
              <item.icon
                size={20}
                strokeWidth={1.75}
                style={{
                  color: active ? "hsl(var(--sidebar-text))" : "hsl(var(--sidebar-text-muted))",
                }}
              />
            ) : (
              <span
                className="text-xs font-bold"
                style={{
                  color: active ? "hsl(var(--sidebar-text))" : "hsl(var(--sidebar-text-muted))",
                }}
              >
                {item.label.slice(0, 2)}
              </span>
            ))}
        </Button>

        {isCollapsed && depth === 0 && (
          <div
            className="absolute left-full top-1.5 ml-2 px-2 py-1 text-xs rounded font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-[110] pointer-events-none border shadow-xl"
            style={{
              backgroundColor: "hsl(var(--sidebar-bg))",
              color: "hsl(var(--sidebar-text))",
              borderColor: "rgba(255, 255, 255, 0.2)",
            }}
          >
            {item.label}
          </div>
        )}
      </div>
    );
  };
```

Notar: `depth: 0 | 1` — `0` é o item raiz (com ícone, comportamento atual), `1` é filho dentro do submenu (sem ícone, padding menor, texto menor; nunca aparece no modo colapsado porque o submenu inteiro fica escondido lá — modo colapsado é a Task 3).

`NavItem` precisa estar importado do `@/config/nav`. Verificar imports no topo do arquivo. Se não estiver, adicionar:
```ts
import { getVisibleNavGroups, type NavItem } from "@/config/nav";
```
(linha 19 atualmente importa só `getVisibleNavGroups`).

- [ ] **Step 4: Criar `renderParentWithChildren`**

Logo abaixo de `renderLeafItem`, adicionar:

```tsx
  const renderParentWithChildren = (item: NavItem) => {
    const [expanded, setExpanded] = usePreference<boolean>(
      `ui.sidebar.expanded.${item.href}`,
      false,
    );
    const children = item.children ?? [];
    const hasActiveChild = children.some((c) => isItemActive(c.href));
    const isOpen = expanded || hasActiveChild;
    const parentActive = isItemActive(item.href, true);

    return (
      <div key={item.href} className="relative group">
        <Button
          onClick={() => {
            if (isCollapsed) {
              // No colapsado: expande o sidebar inteiro E abre o acordeon.
              toggleCollapse();
              setExpanded(true);
              return;
            }
            setExpanded(!expanded);
          }}
          variant="ghost"
          className={`w-full rounded-lg transition-all duration-200 relative ${
            isCollapsed ? "justify-center p-3" : "!justify-start px-3 py-2.5"
          } hover:bg-foreground/5`}
          style={{
            backgroundColor: "transparent",
            color: parentActive
              ? "hsl(var(--sidebar-text))"
              : "hsl(var(--sidebar-text-muted))",
          }}
        >
          {!isCollapsed && (
            <>
              {item.icon && (
                <item.icon
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0"
                  style={{
                    color: parentActive
                      ? "hsl(var(--sidebar-text))"
                      : "hsl(var(--sidebar-text-muted))",
                  }}
                />
              )}
              <span
                className="text-sm font-medium leading-tight text-left flex-1 min-w-0 truncate"
                style={{
                  color: parentActive
                    ? "hsl(var(--sidebar-text))"
                    : "hsl(var(--sidebar-text-muted))",
                }}
              >
                {item.label}
              </span>
              <ChevronRight
                size={14}
                strokeWidth={1.75}
                className={`shrink-0 transition-transform duration-200 ${
                  isOpen ? "rotate-90" : ""
                }`}
                style={{
                  color: "hsl(var(--sidebar-text-muted))",
                }}
              />
            </>
          )}
          {isCollapsed && item.icon && (
            <item.icon
              size={20}
              strokeWidth={1.75}
              style={{
                color: parentActive
                  ? "hsl(var(--sidebar-text))"
                  : "hsl(var(--sidebar-text-muted))",
              }}
            />
          )}
        </Button>

        {isCollapsed && (
          <div
            className="absolute left-full top-1.5 ml-2 px-2 py-1 text-xs rounded font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-[110] pointer-events-none border shadow-xl"
            style={{
              backgroundColor: "hsl(var(--sidebar-bg))",
              color: "hsl(var(--sidebar-text))",
              borderColor: "rgba(255, 255, 255, 0.2)",
            }}
          >
            {item.label}
          </div>
        )}

        {!isCollapsed && isOpen && (
          <div className="ml-7 mt-0.5 space-y-0.5">
            {children.map((child) => renderLeafItem(child, 1))}
          </div>
        )}
      </div>
    );
  };
```

- [ ] **Step 5: Substituir o `.map(item => ...)` do navGroups**

Localizar o bloco que itera `group.items` (atualmente em volta da linha 190):

```tsx
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isItemActive(item.href);
                  return (
                    <div key={item.href} className="relative group">
                      <Button ...>
                        ...
                      </Button>
                      ...
                    </div>
                  );
                })}
              </div>
```

Substituir por:

```tsx
              <div className="space-y-0.5">
                {group.items.map((item) =>
                  item.children && item.children.length > 0
                    ? renderParentWithChildren(item)
                    : renderLeafItem(item, 0),
                )}
              </div>
```

Remover o `const active = isItemActive(item.href);` antigo (agora vive dentro de `renderLeafItem`).

- [ ] **Step 6: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: zero erros.

Erros prováveis e como tratar:
- `NavItem` não importado → adicionar ao import do `@/config/nav` (já indicado no Step 3).
- `usePreference` retornando tipo errado → garantir que a chamada é `usePreference<boolean>(...)` com generic explícito.

- [ ] **Step 7: Verificar ESLint**

Run: `npm run lint`
Expected: zero warnings novos (repositório está em zero warnings — memória do projeto).

Atenção: `renderParentWithChildren` chama `usePreference` dentro de uma função — ESLint pode reclamar de "regras de hooks" porque hooks devem ser chamados no top-level de um componente, **não** dentro de funções auxiliares chamadas dentro do JSX. **Isso é um problema real**, não cosmético. Se o lint reclamar de `react-hooks/rules-of-hooks`, vá para o Step 8.

- [ ] **Step 8: Se o lint reclamar de `rules-of-hooks`, extrair `renderParentWithChildren` para componente**

Se o Step 7 falhar com `react-hooks/rules-of-hooks`, transformar `renderParentWithChildren` em um **componente** real (não closure), porque hooks só podem ser chamados de componentes/hooks.

Acima do componente `Sidebar`, criar:

```tsx
interface ParentWithChildrenProps {
  item: NavItem;
  isCollapsed: boolean;
  toggleCollapse: () => void;
  isItemActive: (href: string, hasChildren?: boolean) => boolean;
  renderLeafItem: (item: NavItem, depth: 0 | 1) => React.ReactNode;
}

const ParentWithChildren: React.FC<ParentWithChildrenProps> = ({
  item,
  isCollapsed,
  toggleCollapse,
  isItemActive,
  renderLeafItem,
}) => {
  const [expanded, setExpanded] = usePreference<boolean>(
    `ui.sidebar.expanded.${item.href}`,
    false,
  );
  // ... mesmo corpo da função `renderParentWithChildren` do Step 4,
  // sem o key={item.href} no return (componente externo aplica key)
  ...
};
```

E no Step 5, mudar a chamada:

```tsx
{group.items.map((item) =>
  item.children && item.children.length > 0 ? (
    <ParentWithChildren
      key={item.href}
      item={item}
      isCollapsed={isCollapsed}
      toggleCollapse={toggleCollapse}
      isItemActive={isItemActive}
      renderLeafItem={renderLeafItem}
    />
  ) : (
    renderLeafItem(item, 0)
  ),
)}
```

Re-rodar `npm run lint` — deve passar.

- [ ] **Step 9: Smoke manual — sidebar expandido**

Garantir que o frontend está rodando (já está, conforme CLAUDE.md). Abrir `http://localhost:88` no Chrome:

1. Login como admin com permissão `reports + pbx + callcenter`.
2. Sidebar mostra **"Relatórios"** sob PABX (entre "Ramais" e o próximo grupo) e sob Call Center (depois de "Operadores").
3. Clicar em "Relatórios" do PABX → o submenu abre com indentação, mostrando "Analítico" e "Sintético". Chevron rotaciona 90°.
4. Clicar em "Analítico" → navega para `/pbx/relatorios/analitico`. "Analítico" recebe background `primary/0.10`; pai "Relatórios" fica com texto claro mas sem background.
5. Recarregar página → o submenu **continua aberto** (auto-expand pelo `hasActiveChild`).
6. Voltar para `/pbx` (Dashboard) clicando em "Dashboard" → o submenu **continua aberto** (preferência salvou `true`).
7. Clicar no chevron de "Relatórios" → fecha. Recarregar → continua fechado.
8. Repetir 3-7 com Call Center (4 filhos: Analítico, Sintético, Pausas, Desbloqueios).

Se algo divergir, voltar e ajustar. Não prossiga sem o smoke passar.

- [ ] **Step 10: `git status` para inspeção do user**

Run: `git status`
Expected: 1 arquivo modificado (`src/components/Sidebar.tsx`).

---

## Task 3: Sidebar — modo colapsado para pai com children

**Files:**
- Modify: `src/components/Sidebar.tsx`

Já implementado na Task 2 (Step 4): clicar no pai colapsado chama `toggleCollapse()` e `setExpanded(true)`. Esta task é só a verificação dedicada do comportamento colapsado.

- [ ] **Step 1: Smoke manual — sidebar colapsado**

1. Estando em qualquer página com sidebar visível, clicar no botão de colapsar (chevron inferior).
2. Sidebar fica em 80px. O item "Relatórios" aparece apenas como ícone `FileBarChart`.
3. Hover no ícone → tooltip "Relatórios" aparece à direita (padrão do sidebar colapsado).
4. **Clicar no ícone "Relatórios" do PABX** → sidebar expande para 280px **E** o acordeon abre, mostrando Analítico/Sintético.
5. Mesma checagem com Call Center.

- [ ] **Step 2: Smoke — gating por permissão**

Logout. Logar com usuário que tem módulo `callcenter` mas **NÃO** tem permissão `reports`:

1. Sidebar mostra Call Center, mas **sem** o item "Relatórios".
2. Outros itens (Dashboard, Projetos, Pausas, Operadores) aparecem normalmente.

Se o item aparecer mesmo sem `reports`, há bug em `getVisibleNavGroups` (Task 1 Step 6) — voltar e corrigir.

> Se não houver usuário de teste com esse perfil, criar um via UI de Users (`/users`) ou pedir ao user para validar com conta existente.

- [ ] **Step 3: `git status` — deve estar igual ao Task 2 Step 10 (nada novo)**

Run: `git status`
Expected: nada além do que já estava modificado.

---

## Task 4: Deletar `ReportsDropdown` (componente + export)

**Files:**
- Delete: `src/components/ReportsDropdown.tsx`
- Modify: `src/components/index.ts`

**Pré-condição:** Esta tarefa quebra o TypeScript temporariamente porque 9 views ainda importam `ReportsDropdown`. A Task 5 conserta. Faça Tasks 4 e 5 em sequência sem rodar `tsc` no meio — ou inverta a ordem (5 antes de 4) se preferir o build sempre verde. Recomendado: **Task 5 antes, depois Task 4**. Vou seguir nessa ordem na lista, mas mantendo as Task 4/5 numeradas como estão (a Task 5 só remove imports/usos; tirar o arquivo depois é mais limpo cognitivamente).

- [ ] **Step 1: Confirmar que nenhuma view ainda importa `ReportsDropdown`**

Esta task assume que a Task 5 já rodou. Verifique:

Run:
```bash
grep -rn "ReportsDropdown" src
```
Expected: matches apenas em `src/components/ReportsDropdown.tsx` e `src/components/index.ts`. **Nenhum em `src/views/*`**.

Se houver match em views, **voltar para Task 5** antes de continuar.

- [ ] **Step 2: Remover export do barrel**

Em `src/components/index.ts`, localizar e remover:

```ts
export { ReportsDropdown, type ReportsDropdownProps } from "./ReportsDropdown";
```

Não deixar linha em branco extra.

- [ ] **Step 3: Deletar o arquivo**

Run: `rm src/components/ReportsDropdown.tsx`

- [ ] **Step 4: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: zero erros.

Se reclamar de import órfão em alguma view, é porque Task 5 não removeu tudo — voltar.

- [ ] **Step 5: Verificar grep final**

Run:
```bash
grep -rn "ReportsDropdown\|moduleReports\|ModuleReport" src
```
Expected: **vazio**.

Se sobrar match em `src/views/StyleGuide.tsx`, ir para a Task 6.

- [ ] **Step 6: `git status`**

Run: `git status`
Expected: 1 arquivo deletado (`src/components/ReportsDropdown.tsx`) + 1 modificado (`src/components/index.ts`).

---

## Task 5: Remover `<ReportsDropdown>` das 9 views

**Files:**
- Modify (9): `src/views/Pbx.tsx`, `src/views/PbxDepartamentos.tsx`, `src/views/PbxRamais.tsx`, `src/views/CallCenter.tsx`, `src/views/CallCenterProjetos.tsx`, `src/views/CallCenterPausas.tsx`, `src/views/CallCenterOperadores.tsx`, `src/views/CallCenterRelatorioAnalitico.tsx`, `src/views/CallCenterRelatorioSintetico.tsx`

> **Esta task é executada ANTES da Task 4** para manter o `tsc` verde no meio do caminho. O número da task reflete a ordem lógica (delete depois de limpar consumidores), mas a ordem de execução recomendada é: **Task 5 → Task 4**.

Cada arquivo tem o mesmo padrão de edição. Vou listar dois sub-padrões: views onde `ReportsDropdown` está como filho único de `actions` (remove o `actions` inteiro), e views onde está dentro de `<ActionBar>` com irmãos (só tira a tag).

### Sub-padrão A — `actions` único: `Pbx.tsx` e `CallCenter.tsx`

- [ ] **Step 1: `src/views/Pbx.tsx`**

Localizar o import (linha ~32, dentro do import combinado de `@/components`):

```tsx
import {
  ...
  ReportsDropdown,
  ...
} from "@/components";
```

Remover apenas a linha `ReportsDropdown,` (preservar o resto).

Localizar o `<PageHeader>` (linha ~83):

```tsx
      <PageHeader title="PABX" actions={<ReportsDropdown module="pbx" />} />
```

Substituir por:

```tsx
      <PageHeader title="PABX" />
```

- [ ] **Step 2: `src/views/CallCenter.tsx`**

Mesmo padrão. Import (linha ~33):

```tsx
import {
  ...
  ReportsDropdown,
  ...
} from "@/components";
```

Remover a linha `ReportsDropdown,`.

JSX (linha ~85):

```tsx
        actions={<ReportsDropdown module="call-center" />}
```

Remover essa prop do `<PageHeader>` inteiramente (incluindo a linha). O componente continua sendo `<Layout ...>` ou `<PageHeader ...>` sem `actions`.

### Sub-padrão B — `<ActionBar>` com irmãos: 7 views restantes

Em cada view abaixo, o `<ReportsDropdown>` está dentro de um `<ActionBar>` com outros filhos (botões + filtros). A edição é **idêntica** em cada uma: remover o import e a tag, deixando o `<ActionBar>` com os outros filhos intactos.

- [ ] **Step 3: `src/views/PbxDepartamentos.tsx`**

Linha 21:
```tsx
import { ReportsDropdown } from "@/components";
```
Remover essa linha inteira.

Linha ~86 (dentro de `<ActionBar>`):
```tsx
            <ReportsDropdown module="pbx" />
```
Remover essa linha. Se for a primeira filha do `<ActionBar>`, conferir que o que vem depois ainda tem indentação correta.

- [ ] **Step 4: `src/views/PbxRamais.tsx`**

Mesmo padrão. Linha 21 `import { ReportsDropdown } from "@/components";` → remover. Linha ~87 `<ReportsDropdown module="pbx" />` → remover.

- [ ] **Step 5: `src/views/CallCenterProjetos.tsx`**

Linha 21 import + linha ~86 tag → remover ambos. `module="call-center"`.

- [ ] **Step 6: `src/views/CallCenterPausas.tsx`**

Linha 21 import + linha ~86 tag → remover ambos. `module="call-center"`.

- [ ] **Step 7: `src/views/CallCenterOperadores.tsx`**

Linha 21 import + linha ~86 tag → remover ambos. `module="call-center"`.

- [ ] **Step 8: `src/views/CallCenterRelatorioAnalitico.tsx`**

Linha 20 import + linha ~60 tag → remover ambos. `module="call-center"`.

- [ ] **Step 9: `src/views/CallCenterRelatorioSintetico.tsx`**

Linha 20 import + linha ~60 tag → remover ambos. `module="call-center"`.

### Verificação consolidada

- [ ] **Step 10: Verificar grep**

Run:
```bash
grep -rn "ReportsDropdown" src/views
```
Expected: **vazio**.

Se houver match, voltar e corrigir o arquivo faltante.

- [ ] **Step 11: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: zero erros.

Se reclamar de `ReportsDropdown` não importado em algum lugar, foi removido o uso mas o import sobrou. Se reclamar de import vazio (`import {} from "@/components";`), o arquivo só importava `ReportsDropdown` — remover a linha de import inteira (caso de `PbxDepartamentos`/`PbxRamais`/etc. acima já trataram isso).

- [ ] **Step 12: Verificar ESLint**

Run: `npm run lint`
Expected: zero warnings novos.

- [ ] **Step 13: Smoke manual — headers limpos**

Em `http://localhost:88`, visitar cada uma das 9 rotas e confirmar que **não há** o botão "Relatórios" no header:

1. `/pbx` — Dashboard PBX
2. `/pbx/departamentos`
3. `/pbx/ramais`
4. `/call-center` — Dashboard CC
5. `/call-center/projetos`
6. `/call-center/pausas`
7. `/call-center/operadores`
8. `/call-center/relatorios/analitico`
9. `/call-center/relatorios/sintetico`

Em todas: cabeçalho mantém os outros botões (Novo / Baixar / filtros) — apenas o "Relatórios" desapareceu. Nada mais quebrado visualmente.

- [ ] **Step 14: `git status`**

Run: `git status`
Expected: 9 arquivos modificados.

---

## Task 6: StyleGuide — checar menções residuais

**Files:**
- Modify (opcional): `src/views/StyleGuide.tsx`

- [ ] **Step 1: Localizar as 2 menções**

Run:
```bash
grep -n "Relatórios" src/views/StyleGuide.tsx
```
Expected: 2 linhas (originalmente 2037 e 2458).

- [ ] **Step 2: Inspecionar o contexto**

Para cada linha encontrada, abrir o arquivo e ler 10 linhas acima e 10 linhas abaixo. Decidir caso a caso:

- **Se for exemplo do `<ReportsDropdown>`** (visualizando o componente removido) → **apagar** a seção inteira (a demo + qualquer cabeçalho/descrição da seção).
- **Se for label arbitrária num exemplo genérico** (ex.: um `<DropdownMenuItem>` mostrando que dropdowns funcionam, sem usar o `ReportsDropdown` específico) → **manter** sem alteração.

- [ ] **Step 3: Verificar TypeScript se algo foi alterado**

Run: `npx tsc --noEmit`
Expected: zero erros.

- [ ] **Step 4: `git status`**

Run: `git status`
Expected: 0 ou 1 arquivo modificado (`src/views/StyleGuide.tsx`), dependendo do Step 2.

---

## Task 7: Verificação final e handoff

**Files:** nenhum a editar.

- [ ] **Step 1: Grep gate final**

Run:
```bash
grep -rn "ReportsDropdown\|moduleReports\|ModuleReport\|adminNavItems\|getVisibleNavItems" src
```
Expected: **vazio**.

Se houver match, voltar para a task correspondente.

- [ ] **Step 2: Build limpo**

Run: `npx tsc --noEmit`
Expected: zero erros.

- [ ] **Step 3: Lint limpo**

Run: `npm run lint`
Expected: zero warnings.

- [ ] **Step 4: Smoke E2E em `http://localhost:88`**

Repetir os smokes da Task 2 Step 9 + Task 3 Steps 1-2 + Task 5 Step 13. Tudo deve passar em sequência:

1. Login admin → sidebar com "Relatórios" sob PABX e Call Center.
2. Acordeon abre/fecha, persiste preferência, auto-expand quando rota filha ativa.
3. Filhos navegam para as rotas certas; pai sem background; filho com background.
4. Sidebar colapsado: clicar no pai expande o sidebar + abre o acordeon.
5. Usuário sem `reports`: o item não aparece.
6. 9 views: header sem botão "Relatórios", resto do header intacto.

- [ ] **Step 5: `git status` final**

Run: `git status`

Resultado esperado:
- **Modified:** `src/config/nav.ts`, `src/components/Sidebar.tsx`, `src/components/index.ts`, mais as 9 views.
- **Deleted:** `src/components/ReportsDropdown.tsx`.
- **(Opcional) modified:** `src/views/StyleGuide.tsx`.

Total: 11-12 arquivos alterados, 1 deletado.

- [ ] **Step 6: Resumo para o user**

Reportar:
- Arquivos alterados (lista acima).
- O que foi feito (1 frase por task).
- Como validar (login + navegar entre Relatórios; conferir os 9 headers).
- Risco aberto: nenhum — todos os smokes passaram.
- Próximo passo: commit (a critério do user).
