# Eventos Otimistas no Monitoramento

> Doc canônica do padrão de **eventos otimistas** do módulo `src/modules/monitoring/*`
> + hooks `src/hooks/use-monitoring.ts`. Leia antes de mexer em ações do
> `AgentProfileSheet`, no estado dos painéis ou no indicador de DND.
>
> Quando esta doc e o código divergirem, **o código vence** — atualize a doc na
> mesma mudança. Ver também [`MONITORING_RULES.md`](MONITORING_RULES.md).

---

## 1. Conceito

Um **evento otimista** é uma ação do supervisor no `AgentProfileSheet` (DND,
despausar, deslogar, desligar chamada, desbloquear) cujo **resultado do 200 é
aplicado imediatamente no estado do painel** — o switch do sheet, a linha da
tabela, os cards de ramais e os contadores atualizam **na hora**, sem esperar o
broadcast do WebSocket (que pode atrasar "alguns segundos"). O WS continua sendo
a **fonte de verdade** e **reconcilia** logo em seguida.

**Por que funciona com tão pouco código:** a UI do monitoramento é uma **função
pura do estado dos hooks**. O `selectedAgent` (sheet), as linhas e os cards são
derivados (`useMemo`) de `panel.extensionsDnd` / `eventStatus` / `loggedExtensions`
/ `extensionsCalls`. Logo, **escrever nesses campos reflete em todas as
superfícies de uma vez** — não se toca componente por componente.

Antes dos eventos otimistas a única escrita nesse estado vinha do WS; o próprio
sheet exibe o banner "As atualizações podem demorar alguns segundos". Os eventos
otimistas eliminam esse delay para a ação que o supervisor acabou de executar.

## 2. Arquitetura

```
AgentProfileSheet (ação) ──200──► onActionApplied(patch: ActionPatch)
                                          │
            cada painel fia ao SEU hook   ▼
   agents-panel  → panel.applyActionPatch(patch)        (useMonitoringPanel)
   queues-panel  → queuesState.applyActionPatch(patch)  (useQueuesMonitoring)
                                          │
                          patch otimista no estado bruto
                                          │
                          UI deriva tudo do estado ► reflete na hora
                                          │
                          broadcast WS chega ► reconcilia (mesmo shape, sem flicker)
```

- **Canal único:** o sheet emite `onActionApplied(patch)`; o painel passa direto
  o patcher do seu hook (`onActionApplied={panel.applyActionPatch}`).
- **`ActionPatch`** (união discriminada, exportada de `use-monitoring.ts`):
  ```ts
  type ActionPatch =
    | { type: "dnd"; ext: number; dnd: boolean; reason: string | null }
    | { type: "unpause"; ext: number }
    | { type: "logout"; ext: number }
    | { type: "hangup"; ext: number }
    | { type: "unlock"; ext: number };
  ```
- **Dois hooks, duas instâncias:** `useMonitoringPanel` serve Agentes/Ramais/
  Dashboard (WS `/monitoring-panel`); `useQueuesMonitoring` serve Filas (WS
  `/queues`). São montados em rotas separadas → o patch reflete no painel aberto;
  a outra superfície reconcilia pelo próprio WS. Não há estado compartilhado.
- **Aplica só no sucesso:** o patch roda quando há `res.data`/sem `res.error`.
  Em erro, nada é patcheado (sem rollback). Em modo apresentação, a mutação é
  bloqueada e não há `data` → sem patch.
- **`unlock` tem fluxo próprio:** não passa pelo `doAction` do sheet — é o
  `UnlockModal` (motivo obrigatório, mín. 20 chars) que faz o request. O modal
  ganhou `onUnlocked?()`, e o sheet passa
  `onUnlocked={() => onActionApplied?.({ type: "unlock", ext: Number(agent.extension) })}`.

## 3. Catálogo de patches por ação ("Completo" — espelha o backend)

A cascata de status tem precedência (`!logged → call → event → DND → idle →
available`). Por isso cada patch limpa **todas** as fatias necessárias para o
status re-derivar corretamente, não só a primária.

| Ação | Fatias de estado atualizadas | Backend |
|---|---|---|
| **dnd** | add/remove em `extensionsDnd` + set/delete `extensionsDndTypes` | `toggleDND` (ver §4) |
| **unpause** | apaga `eventStatus[ext]` **+ limpa DND** (senão cai em `indisponível` pela cascata) + limpa `unlockedRequests[ext]` | só o 200 (já retorna o evento) |
| **logout** | remove de `loggedExtensions` (→ `offline`) + apaga `eventStatus`/chamada/DND/banner do ramal | só o 200 |
| **hangup** | apaga a entrada de chamada do ramal | só o 200 |
| **unlock** | limpa só `unlockedRequests[ext]` (o banner) — **NÃO** apaga o evento (o agente pode seguir em pausa; LOCKED→ABERTO reconcilia pelo WS) | só o 200 |

`listen` (Escutar) é no-op (não tem backend) — nada a refletir.

## 4. Contrato com o backend

**Apenas o DND exigiu mudança de backend.** `EventController::toggleDND`
([ez-call-api](../../ez-call-api/App/Controller/EventController.php)) passou a
devolver `{ extension, dnd, reason }` em vez de um booleano cru:

- `reason` é o **código cru** do motivo (`"MANUAL-PANEL"` ao ligar, `null` ao
  desligar) — o frontend rotula via `dndReasonLabel()`. Mesma convenção do WS
  (manda código, a UI traduz).

As demais ações (`unpause`/`logout`/`hangup`/`unlock`) **não exigiram backend**:
o sheet já conhece `extension` + tipo de ação, e a confirmação do 200 basta para
disparar o patch local.

## 5. Regra complementar — DND efetivo derivado (pausa ⟹ DND)

Distinta dos eventos otimistas (que são disparados por **ação**), mas serve ao
mesmo objetivo (estado reflete a realidade sem esperar o WS). Um ramal **em
pausa** está, por construção, em DND no PBX. Os hooks **derivam** (`useMemo`) um
**DND efetivo** no retorno = `extensionsDnd` bruto **∪** ramais com `eventStatus`.

Detalhe canônico em [`MONITORING_RULES.md`](MONITORING_RULES.md) §"Pausa ⟹ DND".
Resumo: broadcast vence; motivo via `event.isProductive`; à prova de flicker;
o estado bruto não muda (só os valores retornados). Compõe com o patch `unpause`:
ao despausar, o evento sai e o DND derivado some junto.

## 6. Reconciliação e flicker

- Patch aplicado **no 200**, não antes. O backend escreve o estado real (AstDB,
  evento, etc.) **antes** de responder, então o broadcast WS subsequente bate com
  o estado otimista → sem reversão visível.
- Janela de corrida residual: um broadcast computado **antes** da ação chegando
  logo após o patch reverteria por um tick e se autocorrigiria no seguinte. É
  **aceita** no estado atual. Escalada (se aparecer em produção): guard de TTL
  curto que ignora o broadcast para o ramal por ~2s após o patch.
- O **DND derivado** (§5) é imune a isso (deriva do evento, não do broadcast).

## 7. Gotchas (não repita os erros)

- **`MonitoringPanelState` é shape de dados PURO.** Não adicione `applyActionPatch`
  à interface — `queues-panel.tsx` constrói um **literal** desse tipo (adapter
  para reusar `deriveAgentStatus`) e quebraria o `tsc`. Exponha o patcher por
  **interseção no retorno do hook**: `): MonitoringPanelState & { applyActionPatch: ActionPatcher }`.
  (`QueuesMonitoringState` pode receber o campo direto — não há literal externo.)
- **Nomes de campo divergem por hook:** painel = `extensionsDnd`/`extensionsDndTypes`/
  `extensionsCalls` + chama `setLastUpdate`; filas = SINGULAR `extensionDnd`/
  `extensionDndTypes`, usa `queueExtensionsCalls`, **sem** `setLastUpdate`. Copiar
  o patcher de um hook para o outro sem trocar os nomes é bug.
- **Chamadas são keyed por STRING:** `extensionsCalls`/`queueExtensionsCalls` usam
  `ext` string. Como o patch carrega `ext: number`, delete com `String(ext)`.
- **Guard `Number.isNaN(ext)`** no topo do patcher (simetria com os handlers do WS,
  que já guardam `isNaN`).
- **Imutabilidade:** todo update retorna uma nova referência de array/objeto
  (spread + delete/filter) — senão o React não re-renderiza.

## 8. Como adicionar uma ação nova

1. Adicione o caso à união `ActionPatch` em `use-monitoring.ts`.
2. Trate o caso no `switch` do `applyActionPatch` dos **dois** hooks (atenção aos
   nomes de campo de cada um).
3. No `AgentProfileSheet`, emita `onActionApplied({ type: "...", ext })` no sucesso
   da ação (em `doAction`, ou via callback se a ação tiver modal próprio como o
   `unlock`).
4. Os painéis não mudam (já passam `onActionApplied={...applyActionPatch}`).
5. Reuse a lógica do handler de subject do WS correspondente como referência do
   shape (`agent-event-removed`, `agent-logout`, etc.).

## 9. Arquivos

| Arquivo | Papel |
|---|---|
| `src/hooks/use-monitoring.ts` | `ActionPatch`/`ActionPatcher`, `applyActionPatch` nos 2 hooks, DND efetivo derivado |
| `src/modules/monitoring/agents/agent-profile-sheet.tsx` | emite `onActionApplied` no sucesso de cada ação |
| `src/modules/monitoring/agents/unlock-modal.tsx` | `onUnlocked` (dispara o patch de `unlock`) |
| `src/modules/monitoring/agents/agents-panel.tsx` | fia `onActionApplied={panel.applyActionPatch}` |
| `src/modules/monitoring/queues/queues-panel.tsx` | fia `onActionApplied={queuesState.applyActionPatch}` |
| `ez-call-api/App/Controller/EventController.php` | `toggleDND` → `{ extension, dnd, reason }` |

## 10. Validação

Gate automatizado: `npx tsc --noEmit` limpo. Validação E2E é manual (mexe no PBX
real via AMI):

- **DND:** alternar no sheet → switch + linha mudam na hora; "DND manual" no label.
- **Despausar:** some o badge de pausa e o ramal **não** fica "indisponível"
  (DND de pausa limpo junto).
- **Deslogar:** vira "offline" na hora.
- **Desligar chamada:** status de chamada some na hora.
- **Desbloquear:** o banner âmbar some na hora (o status LOCKED reconcilia pelo WS).
- **Pausa ⟹ DND:** pôr um agente em pausa → DND aparece ON imediatamente, mesmo
  antes do broadcast `extensions-dnd`.
- Em todos os casos: aguardar o broadcast WS → **sem flicker** (otimista ==
  reconciliado).

## 11. Histórico

- **2026-06-05** — Fase 1 (DND), Fase 2 (unpause/logout/hangup/unlock, canal
  `onActionApplied`) e regra derivada pausa ⟹ DND. Spec/plano em
  `../docs/superpowers/{specs,plans}/2026-06-05-monitoring-dnd-optimistic-state*`.
