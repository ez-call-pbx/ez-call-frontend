# Header unificado do Monitoramento — Design

> **Data:** 2026-06-09
> **Escopo:** layout `/monitoring/*` (admin). **NÃO** toca `Layout`/`Sidebar` admin nem o painel do operador.
> **Status:** aprovado para virar plano de implementação.

## 1. Problema

Hoje o monitoramento tem **duas barras empilhadas**:

1. **Barra do shell** — [`src/components/MonitoringShell.tsx`](../../../src/components/MonitoringShell.tsx), `grid-cols-3`:
   - Esquerda: voltar + logo
   - Centro: dropdown trocador de painel (`Dashboard ▾` → Dashboard / Agentes / Filas / Ramais)
   - Direita: **botão de tema avulso** (Sol/Lua) + dropdown do usuário (email · Modo apresentação · Sair)
2. **Barra do painel** — [`src/modules/monitoring/_shared/panel-header.tsx`](../../../src/modules/monitoring/_shared/panel-header.tsx), renderizada **dentro de cada painel** (sticky):
   - Esquerda: `ConnectionIndicator` (●) + título + "atualizado às…"
   - Centro/abaixo: `KpiStrip` (faixa de KPIs, opcional)
   - Direita (`trailing`): `KpiToggleButton` + `FullscreenButton` + `<X>OptionsSheet`

Os 4 painéis (`agents`, `queues`, `extensions`, `dashboard`) montam o `<PanelHeader>` com **assinatura idêntica**:

```tsx
<PanelHeader
  title="…"
  connectionStatus={panel.connectionStatus}
  lastUpdate={panel.lastUpdate}
  kpi={kpiVisible ? <KpiStrip … /> : undefined}
  trailing={<><KpiToggleButton …/><FullscreenButton/><XOptionsSheet …/></>}
/>
```

**Objetivo:** fundir as duas barras numa só — a barra de cima do `MonitoringShell` — para que todos os painéis compartilhem um header único. Além disso, ajustar o dropdown do usuário (paridade com o Sidebar).

## 2. Requisitos

### 2.1 Layout da barra unificada

Decisão tomada na brainstorm: **nome do painel aparece à esquerda E no trocador central** (redundância aceita, fiel ao print de referência).

```
← logo │ ●Conectado · Dashboard de Monitoramento · 13:47 │ [Dashboard ▾] │ ▦ ⛶ ▽Opções② · 👤Admin▾
        └── slot ESQUERDO (projetado pelo painel) ──┘   └ trocador ┘   └─ slot DIREITO (painel) ─┘ └ user
```

- **Esquerda** (depois do logo): `ConnectionIndicator` + título do painel + "atualizado às HH:MM:SS".
- **Centro:** trocador de painel (inalterado).
- **Direita** (antes do dropdown do usuário): `KpiToggleButton` + `FullscreenButton` + `<X>OptionsSheet` (com badge de contagem de filtros).

### 2.2 Dropdown do usuário (paridade com Sidebar)

Espelhar [`src/components/Sidebar.tsx:557-634`](../../../src/components/Sidebar.tsx):

- **Adicionar** item **"Minha conta"** (ícone `User`) → abre `ProfileDialog` de `@/modules/profile`.
- **Adicionar** item **"Alterar tema"** (ícone `Sun`/`Moon` conforme tema) → `toggleTheme()`.
- **Remover** o botão de tema avulso do topo direito (libera espaço para os controles do painel).
- **Manter** `PresentationToggle` (Modo apresentação) e **Sair** como já estão.

Ordem final do dropdown:
```
┌───────────────────────────┐
│ admin@ezsoft.com.br        │  (email, já existe)
├───────────────────────────┤
│ 👤 Minha conta             │  ← novo
│ ☾  Alterar tema            │  ← novo (era botão avulso)
├───────────────────────────┤
│ ▷  Modo apresentação       │  (PresentationToggle, já existe)
├───────────────────────────┤
│ ⏻  Sair                    │  (já existe)
└───────────────────────────┘
```

### 2.3 KpiStrip

**Sem mudança de posição.** A `KpiStrip` continua renderizada **in-flow no topo do corpo do painel** (exatamente onde está hoje), controlada pelo `KpiToggleButton` — que agora mora no topo. Não é projetada para a barra (altura incompatível com a barra de 56px).

### 2.4 Escopo / não-objetivos

- Mudança restrita ao layout `/monitoring/*`.
- **Não** alterar `Layout`/`Sidebar` admin nem o painel do operador.
- **Não** alterar a assinatura pública de `<PanelHeader>` → os 4 painéis ficam intactos.
- **Não** mexer no banner do Modo Apresentação nem na lógica de `PresentationToggle`.

## 3. Arquitetura

### 3.1 Por que portal via Context (e não registry de estado)

O `MonitoringShell` envolve os painéis como `children` — não conhece o estado interno deles (`connectionStatus`, `lastUpdate`, `kpiVisible`, filtros `pending`). Para os controles subirem para a barra, o painel precisa **projetar** seu conteúdo.

Escolha: **`createPortal` para slots DOM do shell, com os nós dos slots distribuídos via React Context.**

- Os controles capturam estado vivo (status do WS que muda ~1×/s, `kpiVisible`, filtros). Com portal, esses nós continuam renderizando **na árvore React do painel** (closures e estado intactos) e apenas **aparecem no DOM do shell**. Não há re-render do shell por tick do WS.
- Um registry de estado (painel publica `{title,…,controls}` em `useState` do context) forçaria re-render do shell a cada mudança e exigiria memoização frágil. Rejeitado.

> **Distinção do precedente:** [`src/lib/slideover-portal-registry.ts`](../../../src/lib/slideover-portal-registry.ts) usa singleton DOM (não-context) **porque lá o Dialog é frequentemente sibling do SlideOver**, não descendente. Aqui o `PanelHeader` **é descendente** do `MonitoringShell`, então React Context é a escolha natural e correta — o provider guarda os nós dos slots em `state` (via callback ref) e o `PanelHeader` re-renderiza quando os slots passam de `null` → elemento.

### 3.2 Componentes

| Arquivo | Tipo | Responsabilidade |
|---|---|---|
| `src/modules/monitoring/_shared/monitoring-header-slot.tsx` | **novo** | Context dos 2 slots (esquerda/direita). Provider guarda `leftEl`/`rightEl` em `state` via callback ref. Expõe `<MonitoringHeaderSlots.Provider>`, `<LeftSlot/>`/`<RightSlot/>` (ou refs) e o hook `useMonitoringHeaderSlots()` → `{ leftEl, rightEl }`. |
| `src/components/MonitoringShell.tsx` | alterado | (a) Envolve o conteúdo no Provider; (b) renderiza os `<div>` slot esquerdo (após o logo) e direito (antes do dropdown do usuário); (c) remove botão de tema avulso; (d) dropdown ganha "Minha conta" (`ProfileDialog`) + "Alterar tema". |
| `src/modules/monitoring/_shared/panel-header.tsx` | reescrito | Faz `createPortal` do cluster esquerdo → `leftEl`, e de `trailing` → `rightEl`. Renderiza `kpi` in-flow. Assinatura pública **inalterada**. |
| `agents/`, `queues/`, `extensions/`, `dashboard/` panels | **inalterados** | Continuam chamando `<PanelHeader …>` igual. |

### 3.3 Contrato do novo context

```tsx
// monitoring-header-slot.tsx (esboço)
interface HeaderSlots { leftEl: HTMLElement | null; rightEl: HTMLElement | null; }
const Ctx = createContext<HeaderSlots>({ leftEl: null, rightEl: null });

export function MonitoringHeaderSlotsProvider({ children }) {
  const [leftEl, setLeftEl]   = useState<HTMLElement | null>(null);
  const [rightEl, setRightEl] = useState<HTMLElement | null>(null);
  return (
    <Ctx.Provider value={{ leftEl, rightEl }}>
      {/* o shell usa setLeftEl/setRightEl como callback ref nos <div> dos slots */}
      {children}
    </Ctx.Provider>
  );
}
export const useMonitoringHeaderSlots = () => useContext(Ctx);
```

> O provider precisa expor os setters de ref para o shell. Duas opções de API equivalentes: (a) o provider **renderiza** os slots e o context entrega só `{leftEl,rightEl}` aos consumidores; ou (b) o context entrega `{registerLeft, registerRight, leftEl, rightEl}` e o shell coloca os slots onde quiser na barra. **Escolha (b)** — dá ao shell controle do posicionamento exato dentro do `grid-cols-3`, mantendo o provider agnóstico de layout. Decidido para evitar acoplar o provider à estrutura da barra.

### 3.4 PanelHeader reescrito (esboço)

```tsx
export function PanelHeader({ title, connectionStatus, lastUpdate, kpi, trailing }: PanelHeaderProps) {
  const { leftEl, rightEl } = useMonitoringHeaderSlots();
  return (
    <>
      {leftEl && createPortal(
        <div className="flex items-center gap-3 min-w-0">
          <ConnectionIndicator status={connectionStatus} />
          <h1 className="text-base font-semibold text-foreground truncate">{title}</h1>
          {lastUpdate && (
            <span className="text-xs text-muted-foreground hidden md:inline">
              atualizado às {formatTime(lastUpdate)}
            </span>
          )}
        </div>, leftEl)}
      {rightEl && trailing && createPortal(
        <div className="flex items-center gap-2">{trailing}</div>, rightEl)}
      {kpi && <div className="px-6 pt-4">{kpi}</div>}
    </>
  );
}
```

> Nota: o wrapper sticky/`-mx-6 px-6 py-4 border-b` atual sai do `PanelHeader` (a barra agora é a do shell). A `kpi` herda o padding-x do corpo do painel — ajuste fino de classe a validar visualmente (os painéis já envolvem em `px-6`).

### 3.5 Fluxo de dados

```
Painel (dono do estado: connectionStatus, lastUpdate, kpiVisible, filtros pending)
  └─ <PanelHeader title status lastUpdate kpi={KpiStrip} trailing={Toggle+Fullscreen+OptionsSheet}>
        ├─ createPortal( ●status + título + hora )      → slot ESQUERDO do shell
        ├─ createPortal( Toggle + Fullscreen + Opções ) → slot DIREITO do shell
        └─ render in-flow( KpiStrip )                    → topo do corpo do painel
```

## 4. Robustez e casos de borda

- **Slot `null` no 1º paint:** como `leftEl`/`rightEl` começam `null` e viram elemento via callback ref (state), o `PanelHeader` re-renderiza quando o slot existe e só então faz portal — sem flicker, sem portal para `null`.
- **Troca de painel:** ao navegar `/monitoring/agents` → `/monitoring/queues`, o `PanelHeader` antigo desmonta (React remove os nós portados automaticamente) e o novo monta e re-porta. Sem vazamento de DOM.
- **Responsivo:** preservar `hidden md:inline` em "atualizado às" e no nome do usuário; no mobile manter ícones de controle e esconder labels textuais. A barra `grid-cols-3` deve degradar para os controles essenciais — validar em viewport estreito.
- **Modo apresentação:** banner e `PresentationToggle` inalterados; barra sticky `top-0 z-40` continua respeitando o padding-top do banner.
- **z-index do `OptionsSheet`:** o sheet de filtros abre em portal próprio (Radix) — já elevado por regra global; subir o gatilho para a barra não muda isso. Validar que o badge de contagem aparece.

## 5. Plano de verificação

1. `npx tsc --noEmit` limpo (gate obrigatório do projeto).
2. Playwright / visual nos 4 painéis (Dashboard, Agentes, Filas, Ramais), acessando via `http://localhost:88/monitoring` (porta 88, não 3000):
   - Barra única com status + nome + hora à esquerda; trocador no centro; controles à direita.
   - KpiToggle liga/desliga a `KpiStrip` (que continua no topo do corpo).
   - Fullscreen e `OptionsSheet` (com badge) funcionam a partir da barra.
   - Trocar de painel re-popula a barra corretamente.
3. Dropdown do usuário: "Minha conta" abre `ProfileDialog`; "Alterar tema" alterna; botão avulso some; Modo apresentação e Sair intactos.
4. Confirmar que `Layout`/`Sidebar` admin e painel do operador **não** mudaram.

## 6. Arquivos tocados (resumo)

- **novo:** `src/modules/monitoring/_shared/monitoring-header-slot.tsx`
- **alterado:** `src/components/MonitoringShell.tsx`
- **reescrito:** `src/modules/monitoring/_shared/panel-header.tsx`
- **inalterados (validar):** os 4 panels — `agents/agents-panel.tsx`, `queues/queues-panel.tsx`, `extensions/extensions-panel.tsx`, `dashboard/dashboard-panel.tsx`

## 7. Riscos

- Ajuste fino de padding/altura da `KpiStrip` ao perder o wrapper sticky do `PanelHeader` (baixo; validável visualmente).
- Aperto horizontal na barra com muitos controles + nome longo em telas médias (mitigado por `truncate` no título e `hidden md:inline` na hora).
- Nenhuma mudança de contrato de dados/WS/API — risco de regressão concentrado no visual.
