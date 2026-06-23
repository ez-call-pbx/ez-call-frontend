# Auditoria de Fidelidade do Mock WebSocket de Monitoramento

> **Status:** Relatório de auditoria (não implementação ainda). Identifica gaps entre o comportamento real do `ez-call-front` e o mock atual em modo apresentação no v2.
>
> **Data:** 2026-05-18
> **Escopo:** apenas o mock WS — não mexer no consumo da UI (já está correto).

---

## 1. Modelo conceitual — 2 status independentes

Cada agente/ramal tem **dois estados que coexistem**:

### a) Status do AGENTE/RAMAL (estado "estático" do recurso)

Vem dos subjects:
- `agent-login` / `agent-logout` → entra/sai de `loggedExtensions`
- `extensions-status` → código SIP do device (`extensionStatusInfo`: 0/1/2/4/8/9/16)
- `extensions-dnd` → toggle DND
- `agent-event-added/update/removed` → pausa (PAUSA, LATE, LOCKED)
- `agents-idle` → segundos de ociosidade

### b) Status da CHAMADA (estado "dinâmico" do canal)

Vem do subject:
- `extensions-calls` → objeto com `status_id` (`callStatusInfo`: 4/5/6) e `duration`/`calleridnum`/`uniqueid`

### Hierarquia de exibição (de mais específico → genérico)

Espelhado em `ez-call-front/src/components/Monitoramento/Agents/index.js:664-712`:

1. **Há call ativa** (`extensionsCalls[ext]` com `status_id ∈ {4,5,6}`) → mostra status da call (Originando/Recebendo/Em ligação)
2. **DND ou device UNAVAILABLE** → "Indisponível" (override máximo)
3. **Está em pausa** (`eventStatus[ext]` existe) → mostra pausa (Em pausa/Atraso/Bloqueado)
4. **É ocioso** (`idlesAgents[ext] >= threshold`) → "Ocioso"
5. **Logged + sem pausa/call/ociosidade** → status do device (Disponível/Em Ligação se SIP=1)
6. **Não logged** → "Offline"

**Implicação:** call ativa **prevalece** sobre pausa na UI. Se um agente pausa enquanto está em ligação, a UI só mostrará a pausa depois do hangup.

---

## 2. Mapas de status canônicos (do ez-call-front/constants.js)

| Mapa | Origem | Códigos relevantes |
|---|---|---|
| `extensionStatusInfo` | `extensions-status` (device SIP) | `0=Disponível, 1=Em Ligação, 2=Ocupado, 4=Indisponível, 8=Recebendo, 9=Originando, 16=Em espera, 17=Em Lig.+Espera` |
| `callStatusInfo` | `extensions-calls.status_id` | `4=Originando, 5=Recebendo, 6=Em ligação` |
| `queueMemberStatusInfo` | membros de fila | `1=Disponível, 2=Em Ligação, 3=Ocupado, 5=Indisponível, 6/7=Em uso` |

**Atenção:** `extensions-status` e `extensions-calls.status_id` usam **códigos diferentes para a mesma situação**. Exemplo: agente em ligação tem `extensions-status="1"` (device INUSE) **E** `extensions-calls[ext].status_id="6"` (call em ligação).

---

## 3. Subjects emitidos pelo backend real

### Canal `/monitoring-panel`

| Subject | Trigger | Payload | Frequência |
|---|---|---|---|
| `initialize` | Conexão estabelecida | snapshot completo (dnd, logged, status, calls, events, idle) | 1× no connect |
| `agent-login` | Operador faz login | `7777` (extension int) | Quando ocorre |
| `agent-logout` | Operador faz logout | `7777` | Quando ocorre |
| `agents-idle` | Inatividade detectada | `{7777: 567}` | Periódico do servidor |
| `extensions-status` | Mudança SIP (AST_DEVICE_*) | `{7777: "0", 1000: "8"}` | Cada change |
| `extensions-calls` | Bridge/hangup de chamada | `{7777: {uniqueid: {status_id, duration, ...}}}` | Cada change |
| `extensions-dnd` | Toggle DND | `[7777, 1002]` | Cada toggle |
| `agent-event-added` | Inicia pausa | `{extension, name, status:"PAUSA"|"ABERTO", eventTime, eventLimit, ...}` | Quando pausa |
| `agent-event-update` | Atualiza pausa | mesmo shape | Periódico + transições LATE/LOCKED |
| `agent-event-removed` | Sai de pausa | `7777` | Quando despausa |
| `device-state-change` | Registra/dessincra SIP | `{extension, state}` | Cada change |
| `unlock-request` | Pedido de desbloqueio | `7777` | Quando solicita |
| `error` | Erro do servidor | `{message, redirect}` | Em erro |

### Canal `/queues`

| Subject | Trigger | Payload | Frequência |
|---|---|---|---|
| `initialize` | Conexão | `{queues, waiting_calls}` | 1× no connect |
| `queues-extensions-calls` | Chamada de fila atribuída | `{queueId: {ext: {uniqueid: callData}}}` | Cada change |
| (outros — provavelmente updates de waiting_calls) | | | |

### Canal `/monitoring-dashboard`

(Dashboard simplificado — agregado por projeto/depto. Não foi totalmente mapeado pelo agente, mas é separado do `/monitoring-panel`.)

---

## 4. Subjects emitidos pelo MOCK ATUAL no v2

### `mock-panel.ts`

| Subject | Frequência atual | Comportamento |
|---|---|---|
| `initialize` | 1× @ +50ms | Snapshot do `buildPanelSeed()` |
| `agents-idle` | 8s, prob 40% | Incrementa cada ramal ocioso em +8s |
| `extensions-status` | 8s, prob 30% | Reenvia o mapa completo (sem mudanças reais) |
| `agent-event-update` | 8s, prob 30% | Incrementa eventTime das pausas e transiciona ABERTO→LATE→LOCKED |

### `mock-queues.ts`

| Subject | Frequência | Comportamento |
|---|---|---|
| `initialize` | 1× @ +50ms, depois reuso a cada 5s/20s | Envelhece `.wait` e adiciona/remove chamadas |

---

## 5. Gaps lado-a-lado (real × mock)

### ❌ Gap 1 — Mock NÃO emite `extensions-calls`

**Real:** quando uma chamada toca/é atendida/encerra, o servidor emite `extensions-calls` com payload `{ext: {uniqueid: {status_id, duration, calleridnum, ...}}}`.

**Mock:** o seed inicial popula `extensionsCalls` (3 entradas em ramais 1004/1005/1008) mas **nunca emite o subject** após o initialize. O resultado: as chamadas iniciais ficam "congeladas" — duração não incrementa, novas chamadas não aparecem, nenhum hangup ocorre.

**Impacto visual:** KPIs "Em Ligação" / "Discando" / "Recebendo" ficam **estáticos** após o initialize. A UI parece "morta".

### ❌ Gap 2 — Códigos de status_id divergem

**Real:** quando há chamada, `extensions-calls[ext].status_id` usa `4/5/6` (callStatusInfo). O **device SIP** em `extensionsStatus` usa códigos diferentes (`1=INUSE` durante chamada, `8=RINGING`, `9=ORIGINATING`).

**Mock:** o seed usa `extensionsStatus["1004"]="1"` (correto para device INUSE), mas o `derive-counts.ts` do Dashboard v2 espera **`"6"` em `extensionsStatus`** para contar "Em Ligação". **Bug de mapeamento real no Dashboard.**

**Impacto:** Dashboard mostra "Em ligação: 0" mesmo com `extensionsStatus["1004"]="1"` (que deveria ser contado como em ligação).

### ❌ Gap 3 — Mock NÃO emite `agent-login`/`agent-logout`

**Real:** quando agente loga/desloga, dispara o subject correspondente para atualizar `loggedExtensions`.

**Mock:** sem ciclo de login/logout. Todos os 15 agentes ficam logados eternamente.

**Impacto baixo (para demo):** o filtro "Mostrar Deslogados" não tem efeito visível porque ninguém deslogou.

### ❌ Gap 4 — Mock não simula `agent-event-added`/`agent-event-removed`

**Real:** quando agente entra em pausa, emite `added`; sai, emite `removed`.

**Mock:** seed cria 4 pausas no `eventStatus` que permanecem para sempre (só transicionam de status interno ABERTO→LATE→LOCKED via `update`).

**Impacto:** UI nunca mostra agente "entrando em pausa" durante a demo.

### ❌ Gap 5 — Mock não simula `extensions-dnd`

**Real:** toggle de DND dispara o subject com array atualizado.

**Mock:** seed põe `[1014]` no DND e nunca muda.

**Impacto baixo.**

### ❌ Gap 6 — Mock de Filas só usa `initialize`

**Real:** servidor emite `queues-extensions-calls` quando chamada de fila é atribuída a agente.

**Mock:** reusa `initialize` para todos os updates (envelhecimento de `.wait`, add/remove de chamadas). Funciona mas é menos fiel à semântica.

**Impacto baixo.**

### ⚠️ Gap 7 — `connectionStatus` sempre "connected"

**Real:** vai por `"connecting"` → `"connected"` → eventualmente `"disconnected"` se cair.

**Mock:** sempre "connected" instantâneo. Sem simulação de jitter de rede.

**Impacto baixo (demo).**

---

## 6. Proposta de simulação fiel

### Refactor do `mock-panel.ts` para simular ciclo de chamada

Adicionar um **state machine por ramal** que simula transições:

```
estado inicial: AVAILABLE (sem call, sem pausa)
  → +random 15-45s → RINGING (emite extensions-status="8" + extensions-calls com status_id=5)
  → +random 2-5s → IN_CALL (extensions-status="1" + extensions-calls.status_id=6)
  → +random 30-180s → HANGUP (extensions-calls remove entrada + extensions-status="0")
  → volta a AVAILABLE

paralelo (independente): chance de entrar em PAUSA (agent-event-added) → fica X min → agent-event-removed
```

**Tick a cada 2s** (mais responsivo que 8s atual). Cada tick:
- Para cada ramal não logado: 10% chance de logar (`agent-login`)
- Para cada ramal logado AVAILABLE: 5% chance de virar RINGING; 2% chance de entrar em pausa
- Para cada ramal RINGING: avança duration; 70% chance de virar IN_CALL após 3s, 30% de cair (HANGUP sem atender)
- Para cada ramal IN_CALL: avança duration; 5% chance/tick de hangup
- Para cada agente em pausa: avança `eventTime` em +2s; em transitions ABERTO→LATE→LOCKED
- Para cada agente sem evento, sem call e sem ser ocioso: avança `agents-idle`

### Refactor do `mock-queues.ts`

Adicionar subject `queues-extensions-calls`:
- Quando uma chamada da fila é atribuída a um membro → emite com a estrutura `{queueId: {ext: {uniqueid: callData}}}`

### Correção do bug em `derive-counts.ts`

O `derive-counts.ts` do Dashboard precisa usar **a soma de duas fontes**:

```ts
// Atual (errado): conta apenas extensionsStatus com "4"/"5"/"6"
// Correto (espelhando ez-call-front):
//  - "Originando" = ramais com extensions-calls.status_id === "4" + extensions-status === "9"
//  - "Recebendo" = ramais com extensions-calls.status_id === "5" + extensions-status === "8"
//  - "Em ligação" = ramais com extensions-calls.status_id === "6" + extensions-status === "1"
//  - "Indisponível" = ramais não logados + DND + extensions-status === "4"
```

Alternativa mais simples: **derivar tudo de `extensionsCalls`** quando existe, fallback para `extensionsStatus`. Essa é a hierarquia que o ez-call-front usa.

### Códigos de status no seed

Alinhar com a semântica do ez-call-front:
- Agente em ligação: `extensionsStatus[ext]="1"` E `extensionsCalls[ext][uniqueid].status_id="6"`
- Agente discando: `extensionsStatus[ext]="9"` E `extensionsCalls[ext][uniqueid].status_id="4"`
- Agente recebendo: `extensionsStatus[ext]="8"` E `extensionsCalls[ext][uniqueid].status_id="5"`

---

## 7. Decisões necessárias antes de codar

1. **Tick global ou per-entity?** Recomendo **1 tick global a cada 2s** que itera sobre o estado e emite só os subjects que mudaram. Mais barato que N timers independentes.

2. **Determinismo vs aleatoriedade?** O seed atual usa `Math.random()`. Para demos repetíveis, posso usar `makeRng(seed)` (já existe). Mas para o efeito "ao vivo", random é melhor — chamadas chegando em horários imprevisíveis.

3. **Densidade de eventos?** Real-world tem **~2-5 chamadas/min em um call center pequeno**. Mock deve simular isso (1 chamada a cada 10-30s)?

4. **`extensions-calls` payload completo?** O `extensions-calls.status_id` é só uma das chaves. Também tem `duration`, `calleridnum`, `uniqueid`, `linkedid`, `channel`, `ringing`. Devo popular tudo ou só o essencial (`status_id` + `duration` + `calleridnum`)?

5. **Corrigir bug do `derive-counts.ts` no mesmo PR?** É um bug separado mas relacionado — se corrigir, o Dashboard vai contar corretamente; se não, mesmo com mock perfeito o Dashboard ficará "errado".

---

## 8. Impacto previsto após implementação

| Tela | Antes (estática) | Depois (dinâmica) |
|---|---|---|
| Dashboard | "Em Ligação: 0" sempre | Sobe e desce conforme chamadas chegam/saem (3-8 range) |
| Agents (tabela) | Status fixo após initialize | Linhas mudam de "Disponível" → "Recebendo" → "Em chamada" → "Disponível" |
| Filas | Wait envelhece, churn de chamadas | + Indicação de qual agente atendeu (queues-extensions-calls) |
| Ramais (grid) | Cards estáticos | Cards mudam de cor + duração incrementa |

---

## 9. Não-objetivos

- Reescrever `useMonitoringPanel`/`useQueuesMonitoring` — eles já estão corretos
- Mudar tipos WS (já espelham o real)
- Simular `device-state-change` (uso interno do front pouco visível)
- Simular `error` (não há demo de erro)
- Persistir state entre reloads (cada reload regenera seed determinístico)
