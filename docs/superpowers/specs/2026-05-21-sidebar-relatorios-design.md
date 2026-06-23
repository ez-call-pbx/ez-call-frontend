# Sidebar: item "Relatórios" em PABX e Call Center

**Data:** 2026-05-21
**Escopo:** `ez-call-frontend` (Next.js 14)
**Status:** spec aprovado pelo user — pronto para `writing-plans`

## Contexto

Hoje os relatórios do EzCall (`/pbx/relatorios/*`, `/call-center/relatorios/*`) são acessados via um botão `<ReportsDropdown>` colocado no `actions` do `<PageHeader>` de páginas operacionais (Dashboard, Departamentos, Ramais, Projetos, Pausas, Operadores) e dos próprios relatórios. A convenção está documentada em `src/config/nav.ts`:

> "Itens de relatórios **não** entram em `items` — ficam disponíveis via `<Dropdown>` 'Relatórios' no `actions` do `<PageHeader>` de cada view do módulo."

O dropdown está espalhado em 9 views. Não é descoberto naturalmente (depende do usuário estar numa página operacional para perceber que existem relatórios), e cria assimetria entre módulos com e sem relatórios.

## Objetivo

1. Adicionar um item "Relatórios" no sidebar, dentro dos grupos PABX e Call Center, como **pai expansível (acordeon inline)** cujos filhos são os relatórios já existentes.
2. Remover o `<ReportsDropdown>` de todas as 9 views que o consomem (operacionais + Sintético/Analítico do CC).
3. Deletar `ReportsDropdown.tsx` e o mapa `moduleReports` — não terão mais consumidores.

A navegação entre relatórios passa a ser feita inteiramente pelo sidebar (decisão "Remover de tudo (só sidebar)" do brainstorming).

## Inventário do que muda

### Arquivos editados (4)
- `src/config/nav.ts` — adiciona item "Relatórios" com `children` em PABX e Call Center; remove `adminNavItems` (legado) e `moduleReports`; atualiza JSDoc.
- `src/components/Sidebar.tsx` — passa a renderizar pai com `children` como acordeon inline (expandido) ou flyout no modo colapsado.
- `src/components/index.ts` — remove o export `ReportsDropdown`.
- `src/views/StyleGuide.tsx` — atualizar/remover as 2 menções a "Relatórios" se forem exemplos do dropdown.

### Arquivos com 1 import + 1 uso a remover (9 views)
- `src/views/Pbx.tsx`
- `src/views/PbxDepartamentos.tsx`
- `src/views/PbxRamais.tsx`
- `src/views/CallCenter.tsx`
- `src/views/CallCenterProjetos.tsx`
- `src/views/CallCenterPausas.tsx`
- `src/views/CallCenterOperadores.tsx`
- `src/views/CallCenterRelatorioAnalitico.tsx`
- `src/views/CallCenterRelatorioSintetico.tsx`

### Arquivos deletados (1)
- `src/components/ReportsDropdown.tsx`

### Arquivos NÃO tocados (confirmado)
- `src/views/PbxRelatorioAnalitico.tsx`, `PbxRelatorioSintetico.tsx`, `CallCenterRelatorioPausas.tsx`, `CallCenterRelatorioDesbloqueios.tsx` — já não usam `ReportsDropdown` (verificado em 2026-05-21).

## Design

### 1. `src/config/nav.ts`

#### 1.1 Tipo `NavItem` — `children` deixa de ser legado

`children?: NavItem[]` continua existindo, mas o JSDoc muda de "legado — mantido para compat" para algo como:

> Submenu inline exibido sob o item-pai. Quando presente, clicar no pai apenas alterna expand/collapse do submenu (não navega). A rota `href` do pai é usada apenas como chave de preferência e para o `startsWith` de "ativo".

#### 1.2 Novos itens no `adminNavGroups`

No grupo PABX, depois de "Ramais":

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

No grupo Call Center, depois de "Operadores":

```ts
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
```

`FileBarChart` vem de `lucide-react` (já é o ícone usado dentro do `ReportsDropdown`, mantém continuidade visual).

#### 1.3 `getVisibleNavGroups` — filtragem de `children`

`isItemVisible` passa a ser aplicado recursivamente:

- Se o item tem `children`, filtra `children` por `isItemVisible`.
- Se após o filtro o item tiver `children: []`, o **item-pai some** (ninguém pode ver um pai sem filhos visíveis).
- Se o pai tiver `children` original (não-vazio) mas o usuário passar `requires` no pai, a regra do pai vale primeiro (item some inteiro). Como na nossa config os filhos copiam `requires: "reports"` do pai, na prática só uma checagem importa, mas a recursividade fica correta para o futuro.

#### 1.4 Limpeza

- Apagar `adminNavItems` (estrutura achatada legada — confirmar via grep que não tem consumidor externo no `src/`).
- Apagar `ModuleReport` e `moduleReports`.
- Atualizar o JSDoc do topo do arquivo: remover a frase sobre "Itens de relatórios não entram em `items`". Documentar o novo padrão (children = acordeon).

### 2. `src/components/Sidebar.tsx`

#### 2.1 Estado de expansão

Cada pai com `children` tem um estado expanded/collapsed. Persistido com `usePreference`:

```ts
const [expanded, setExpanded] = usePreference(
  `ui.sidebar.expanded.${item.href}`,
  false,
);
```

Namespace `pref.u_<jwt-uid>.ui.sidebar.expanded./pbx/relatorios` etc. (segue padrão da memória `reference_preferences_system.md`).

#### 2.2 Auto-expand quando a rota filha está ativa

Independente da preferência salva, se `pathname` bate em qualquer `child.href` via `isItemActive`, o submenu **deve aparecer aberto**. Para isso, no render do pai:

```ts
const hasActiveChild = item.children?.some((c) => isItemActive(c.href)) ?? false;
const isOpen = expanded || hasActiveChild;
```

Não escrever na preferência durante auto-open — só quando o usuário clica explicitamente. Assim, sair da rota filha não fecha o submenu se o usuário tinha aberto manualmente.

#### 2.3 Clique no pai

Pai com `children`: `onClick` **alterna** `expanded` (não chama `router.push`). Não navega. Visualmente o cursor continua sendo `pointer`.

Pai sem `children` (caso normal): comportamento atual — `router.push(item.href)`.

#### 2.4 Render — sidebar expandido

```
[ícone] Relatórios            [chevron]
        └─ Analítico
        └─ Sintético
        └─ Pausas
        └─ Desbloqueios
```

- Chevron à direita: `<ChevronRight>` rotacionado 90° quando aberto (`className={isOpen ? "rotate-90" : ""}` com `transition-transform`).
- Submenu: `<div className="mt-0.5 ml-7 space-y-0.5">` com cada filho como `<Button>` em `text-sm` sem ícone, padding menor (`px-3 py-1.5`).
- Filho ativo: mesma estratégia visual do item ativo existente (background `hsl(var(--primary) / 0.10)` inline + cor de texto `hsl(var(--sidebar-text))`). Reusar a lógica do botão já implementado — não inventar classe nova.
- Pai com filho ativo: cor de texto `sidebar-text` (não muted), **sem** background. Evita "dupla seleção" visual entre pai e filho ativo.

#### 2.5 Render — sidebar colapsado (80px)

Decisão simplificadora: **clicar no ícone do pai colapsado expande o sidebar** (chama `toggleCollapse` se estiver colapsado) **e** abre o acordeon. Sem flyout-popover novo.

Justificativa: o flyout clicável exige construir um popover real (o tooltip atual é `pointer-events-none`). Expandir o sidebar é coerente — o usuário já optou por colapsar para ganhar espaço; quando precisa de relatórios, expande temporariamente. Custo de implementação muito menor, comportamento previsível.

Tooltip do pai colapsado: continua mostrando "Relatórios" (não os filhos). Mantém o padrão atual.

#### 2.6 Regra de "ativo" do pai

`isItemActive(parent.href)` para pai com children:
- Não usa o `pathname === href` direto (rota `/pbx/relatorios` não tem página — é apenas o "container").
- Retorna `true` se `pathname.startsWith(parent.href + "/")` — ou seja, está em qualquer rota filha.

Implementação: incluir uma checagem `if (item.children?.length)` no início do `isItemActive` que usa apenas `startsWith`.

### 3. Remoção do `ReportsDropdown`

#### 3.1 Padrão de edição por view

Para cada uma das 9 views:

1. Remover `import { ReportsDropdown } from "@/components";` (ou da entrada combinada `import { ..., ReportsDropdown, ... }`).
2. Remover o JSX `<ReportsDropdown module="..." />`.
3. Se a remoção deixar o `<ActionBar>` com **um único filho**, **manter** o `<ActionBar>` mesmo assim (consistência com outras views).
4. Se a remoção deixar o `actions` **vazio**, remover a prop `actions` inteira do `<PageHeader>`.

Casos específicos:
- `Pbx.tsx` e `CallCenter.tsx`: `actions={<ReportsDropdown ... />}` único → remover `actions` inteiro.
- `PbxDepartamentos.tsx`, `PbxRamais.tsx`, `CallCenterProjetos.tsx`, `CallCenterPausas.tsx`, `CallCenterOperadores.tsx`: `<ActionBar>` com botão "Novo" + filtros + `ReportsDropdown` — só tirar o `ReportsDropdown`.
- `CallCenterRelatorioAnalitico.tsx`, `CallCenterRelatorioSintetico.tsx`: `<ActionBar>` com `ReportsDropdown` + "Baixar" + filtros — só tirar o `ReportsDropdown`.

#### 3.2 Deletar componente e exports

- `rm src/components/ReportsDropdown.tsx`.
- Em `src/components/index.ts`: remover a linha `export { ReportsDropdown, type ReportsDropdownProps } from "./ReportsDropdown";`.

#### 3.3 Limpar `nav.ts`

- Remover `export interface ModuleReport`.
- Remover `export const moduleReports`.
- Remover o trecho do JSDoc do arquivo que descrevia esse mapa.

#### 3.4 Verificação final

```bash
grep -rn "ReportsDropdown\|moduleReports\|ModuleReport" src
```

Deve voltar vazio. Se sobrar match em `StyleGuide.tsx`, decidir caso a caso (provavelmente é demonstração — atualizar para exemplificar item de sidebar com children ou apagar a seção).

### 4. Permissões

Catálogo de permissões em `src/lib/permissions.ts` já tem `reports`. O gating é feito via:

- `requires: "reports"` no item-pai → o pai não aparece para quem não tem.
- `requires: "reports"` em cada filho → blindagem dupla (caso futuramente um filho mude para outra permissão sem o pai mudar).

Não há mudança no middleware backend nem no catálogo de permissões — apenas consumo.

### 5. Riscos / pontos de atenção

| Risco | Mitigação |
|---|---|
| `adminNavItems` (legado) pode ter consumidor fora do `Sidebar.tsx` | Grep antes de remover. Se houver, manter atualizado em vez de deletar. |
| StyleGuide menciona "Relatórios" em 2 linhas — pode ser exemplo do dropdown | Conferir e ajustar/remover; não bloqueia o resto. |
| `usePreference` cria entrada nova no Redis para cada usuário ao expandir | Custo baixo (string boolean), padrão do projeto. |
| Sidebar colapsado: expandir o sidebar inteiro ao clicar no pai pode surpreender | Decisão consciente (alternativa ao flyout). Aceito. Se virar problema, dá pra trocar por popover catalogado depois sem mudar o `nav.ts`. |
| Pai sem rota navegável quebra a expectativa "clicar = ir pra algum lugar" | Padrão comum em sidebars (VSCode, Linear). Chevron + auto-expand mitigam — usuário entende rapidamente. |

## Verificação

### TypeScript
- `npx tsc --noEmit` limpo.

### ESLint
- `npm run lint` sem warnings novos (memória `project_eslint_warnings_to_fix.md` — repo está em zero warnings).

### Smoke manual (Playwright em `localhost:88`)
1. Login admin com permissão `reports + pbx + callcenter` → sidebar mostra "Relatórios" sob PABX e Call Center.
2. Clicar no pai "Relatórios" do PABX → acordeon abre. Os filhos "Analítico" e "Sintético" aparecem indentados.
3. Clicar em "Analítico" → navega para `/pbx/relatorios/analitico`. Filho destacado, pai com texto-foreground (mas sem background).
4. Recarregar página → submenu continua aberto (auto-expand pelo `hasActiveChild`).
5. Navegar para `/pbx` (Dashboard) → o submenu **continua aberto** (preferência salvou `true`).
6. Clicar no chevron do pai → submenu fecha. Recarregar → continua fechado (preferência `false`).
7. Header das 9 views editadas (Dashboard PBX, Departamentos, Ramais, Dashboard CC, Projetos, Pausas, Operadores, Relatório Analítico CC, Relatório Sintético CC): NÃO existe mais o botão "Relatórios".
8. Login com permissão `callcenter` mas SEM `reports` → o item "Relatórios" NÃO aparece sob Call Center. Outros itens aparecem.
9. Colapsar sidebar → ícone "Relatórios" sozinho com tooltip "Relatórios" no hover. Clicar → sidebar expande e acordeon abre.

### Grep gate
```bash
grep -rn "ReportsDropdown\|moduleReports\|ModuleReport" src
# saída esperada: vazia
```
