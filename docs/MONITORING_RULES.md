# Monitoring Rules

> Regras canônicas do módulo `src/modules/monitoring/*`. Leia antes de
> alterar painéis (Dashboard, Agentes, Filas, Ramais) ou o hook
> `useMonitoringPanel`.

Quando esta doc e os arquivos do código divergirem, **o código vence** —
mas atualize a doc na mesma PR.

---

## 1. Fontes de dados

O monitoring combina **3 fontes** que precisam estar alinhadas para o
painel funcionar:

| Fonte | Tipo | Conteúdo | Quando |
|---|---|---|---|
| `ws://.../monitoring-panel` | WebSocket | Status SIP, calls, eventos, DND, idle | Tempo real |
| `GET /panel/agents/active` | HTTP/SWR | Operadores ativos com `project_id` | On mount + cache SWR |
| `GET /panel/extensions/active` | HTTP/SWR | Ramais administrativos com `department_id` | On mount + cache SWR |

**A regra de ouro**: o WS dá o **estado** (o que está acontecendo agora);
as APIs HTTP dão o **escopo** (quem pertence ao callcenter). Sem ambos
o painel fica vazio ou enganoso.

---

## 2. Universo de ramais válidos

O dashboard NÃO computa todos os ramais que aparecem no WS. O universo
válido é:

```
universo = agents/active ∪ extensions/active
```

Ramais que aparecem em `panel.extensionsStatus` ou `panel.extensionsCalls`
mas **não estão em nenhuma das duas APIs** são ignorados. Exemplo:

```
extensionsStatus (WS): {"1000":"0","1001":"4","1002":"4","1003":"4","8888":"4","9999":"4","7777":"0"}
agents/active:         [6666, 7777]
extensions/active:     [1000, 1001]

universo = {1000, 1001, 6666, 7777}
ignorados = {1002, 1003, 8888, 9999}  ← lixo do PABX fora do callcenter
```

**Implementação**: [derive-counts.ts](../src/modules/monitoring/dashboard/derive-counts.ts)
itera apenas `extensionFilter` (Set construído pelo painel a partir das
duas APIs). O parâmetro é **obrigatório** — força o caller a definir o
universo.

**Por quê**: o PABX pode ter ramais administrativos, técnicos ou de teste
que não fazem parte do escopo de projetos/departamentos. Sem essa
restrição, o KPI inclui ruído e perde valor operacional.

---

## 3. Mapeamento ramal → projeto/departamento

| Origem | Campo | Tipo |
|---|---|---|
| `agents/active` | `project_id` | Operador → projeto de callcenter |
| `extensions/active` | `department_id` | Ramal administrativo → departamento |

**Em teoria** ambos endpoints poderiam trazer os dois campos, mas na
prática o backend separa: operadores têm projeto, ramais administrativos
têm departamento. O dashboard agrega os dois sources em `extByProject`
e `extByDepartment` ([dashboard-panel.tsx:104-138](../src/modules/monitoring/dashboard/dashboard-panel.tsx#L104)).

**Coerce obrigatório**: o backend devolve `id` como **number**, mas os
Maps usam keys **string** (`String(id)`). Sem coerce, `Map.get(1) !==
Map.get("1")` e o lookup falha silenciosamente. Aplique `String(value)`
no seed dos filtros e nas keys dos Maps.

---

## 4. Shapes problemáticos do WS

O backend PHP envia **`false`** para "nada para reportar" em campos
tipados como dict/array no front. Sem coerce, o estado vira `false` e
quebra qualquer `Object.values`/`.map`/`.includes`.

**Subjects afetados** (WS `/monitoring-panel` e `/queues`):

| Subject | Tipo esperado | Pode vir como | Tratamento |
|---|---|---|---|
| `extensions-dnd` | `Record<ramal, motivoDnd>` | `false`, `null`, `[]` | `parseDnd(v)` → `{list, types}` (ver §Motivos de DND) |
| `agents-idle` | `Record<string, number>` | `false`, `null` | `asRecord<number>(v)` → `{}` |
| `extensions-calls` | `Record<string, unknown>` | OK (sempre dict) | `asRecord<unknown>(v)` defensivo |
| `extensions-status` | `Record<string, string>` | OK (sempre dict) | `asRecord<string>(v)` defensivo |
| `queues-extensions-dnd` | `Record<ramal, motivoDnd>` (só ramais de fila) | `false`, `null`, `[]` | `parseDnd(v)` → `{list, types}` (ver §Motivos de DND) |
| `queues-extensions-calls` | `Record<string, unknown>` | `false`, nested `{queueId: {ext: call}}` | **achatar** + `asRecord` → `{ext: call}` |
| `queues-info.extension_status` | `Record<queueId, Record<ext, code>>` | entries-array em algumas queues | `asRecord` + ignorar quando `Array.isArray(queueMap)` |
| `queues-info.entries` | `Record<queueId, WaitingEntry[]>` | `false`, `[]` (vazio), shape antigo `{queueId: {callId: entry}}` | `normalizeWaitingByQueue` (`Object.values` no shape antigo) |
| `agent-event-added`, `agent-event-update` | `AgentEventStatus` | objeto inteiro | `setEventStatus(prev → { ...prev, [extNum]: { ...prev[extNum], ...ev } })` |
| `agent-event-removed` | `string` ou `number` (a extensão) | só a ext | `setEventStatus(prev → delete [extNum])` |
| `initialize.idlesAgents` | `Record<...>` | `[]` (array vazio) | `asRecord(...)` normaliza |
| `initialize.eventStatus` | `Record<...>` | `[]` (array vazio) | `asRecord(...)` normaliza |
| `initialize.loggedExtensions` | `number[]` | `[]` ou ausente | `asArray(...)` |
| `initialize.agentsExtensions` | `number[]` ou `Record<>` | dict `{user_id: ramal}` | `normalizeAgentsExtensions` (`Object.values(...).map(parseInt)`) |

Helpers definidos em [use-monitoring.ts](../src/hooks/use-monitoring.ts):

```ts
function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
function asRecord<V = unknown>(v: unknown): Record<string, V> {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, V>;
  }
  return {};
}
```

**Sempre use esses helpers** ao receber payload do WS, mesmo que TS
"garanta" o tipo. O `as` é mentira para o runtime.

## Motivos de DND (catálogo canônico)

`extensions-dnd` / `queues-extensions-dnd` (e os campos `dndExtensions` /
`queuesDndExtensions` do `initialize`) chegam como **mapa `{ramal: motivo}`**
— ex.: `{ "6666": "DIALER-TABULATION", "5555": "LOGOUT-API" }`. O valor é um
MOTIVO de DND, não um booleano. Parse via `parseDnd(v)` (em
[use-monitoring.ts](../src/hooks/use-monitoring.ts)) → `{ list: number[],
types: Record<number,string> }`: `list` alimenta os `Set` de pertinência
(quem está em DND); `types` guarda o motivo cru por ramal.

- **Fonte de verdade do catálogo:** [`ez-call-api/docs/DND_REASONS.md`](../../ez-call-api/docs/DND_REASONS.md) + espelho TS [`src/lib/monitoring/dnd-reasons.ts`](../src/lib/monitoring/dnd-reasons.ts) (`normalizeDndReason`, `dndReasonLabel`). Espelhos backend: PHP `App\Util\DndReason`, Node `ez-call-dialer/src/constants/dndReasons.js`.
- **Códigos (fio):** esquema `BASE-QUALIFICADOR` em **inglês**, UPPER-CASE com hífen. Bases: `LOGOUT · PAUSE · LOGIN · MANUAL · DEVICE · DIALER · SYSTEM` (+ `UNKNOWN`). Ex.: `PAUSE-PRODUCTIVE`/`PAUSE-UNPRODUCTIVE`, `LOGOUT-AGENT`/`LOGOUT-SUPERVISOR`, `LOGIN-LOCKED`/`LOGIN-UNVALIDATED`, `MANUAL-PANEL`, `DIALER-TABULATION`, `DEVICE`. `normalizeDndReason()` casa pela **base**; `dndReasonLabel` é qualifier-aware (catálogo completo em `DND_REASONS.md`).
- **Exibição do label** (sempre via `dndReasonLabel(reason, { fallbackToRaw: true })` → "Em DND — {label}"): tooltip do bullet/badge DND em **Agentes** (`agent-table`), **Ramais** (`extension-card-compact`) e **Filas** (`queue-member-row`), e a linha "Ativado — {label}" no **SlideOver** (`agent-profile-sheet`). O motivo é threadado via `panel.extensionsDndTypes` / `queuesState.extensionDndTypes`.
- O estado em `use-monitoring.ts` expõe `extensionsDndTypes` (painel) e `extensionDndTypes` (filas) **ao lado** de `extensionsDnd`/`extensionDnd` (a lista de pertinência, intacta para os consumidores que só checam "está em DND?").

### Pausa ⟹ DND (DND efetivo derivado)

Um ramal **em pausa** está, por construção, em DND no PBX — o backend `doPauseIn` chama `agentCallUnavailable($ext, DndReason::pause($type))` (`putDnd` + `queuePauseMember`) com motivo `PAUSE-PRODUCTIVE`/`PAUSE-UNPRODUCTIVE`. Mas o evento de pausa chega num subject WS (`agent-event-added`) e o DND em outro (`extensions-dnd`), que pode **atrasar**.

Por isso `useMonitoringPanel` e `useQueuesMonitoring` **derivam** (via `useMemo`) um **DND efetivo** no retorno: `extensionsDnd`/`extensionsDndTypes` (e os singulares nas filas) passam a ser **a lista bruta do WS ∪ ramais com `eventStatus`** (pausa/LATE/LOCKED — `eventStatus` já exclui `isLogin`). Regras:

- **Broadcast vence:** se o ramal já veio no DND do WS, mantém-se o motivo do broadcast; só completamos o gap dos pausados ainda ausentes.
- **Motivo derivado:** `PAUSE-PRODUCTIVE`/`PAUSE-UNPRODUCTIVE` por `event.isProductive` (ou `PAUSE` genérico se indefinido).
- **À prova de flicker:** é derivação pura — um broadcast `extensions-dnd` atrasado não "apaga" o DND da pausa; quando a pausa sai (`agent-event-removed` / unpause otimista), o evento some e o DND derivado some junto.
- **O estado bruto NÃO muda:** setters/handlers WS/`applyActionPatch` continuam escrevendo o cru; só os **valores retornados** são efetivos (copy-on-write preserva refs quando nada é adicionado). Consumidores não precisam de mudança — herdam o DND efetivo. Implicação: o switch de DND no sheet de um agente em pausa aparece ON e só "desliga" quando a pausa termina.

> O `applyActionPatch` citado acima faz parte do padrão de **eventos otimistas**
> (ação do `AgentProfileSheet` → patch imediato no estado, WS reconcilia).
> Doc canônica desse mecanismo: [`OPTIMISTIC_EVENTS.md`](OPTIMISTIC_EVENTS.md).

---

## 5. Cascata de status

### 5.1. Dashboard — `derive-counts.countByStatus`

Para cada ramal no universo:

```
1. Call ativa em extensionsCalls[ext][uniqueid] → status_id:
     "4" → Originando
     "5" → Recebendo
     "6" → Em ligação
2. Sem call, sipCode === "4" OU dndSet.has(ext) → Indisponível
3. Outros estados → não contam (foco do dashboard é chamadas + indisponibilidade)
```

**Importante**: a regra de Indisponível **não** usa `loggedExtensions`.
O backend pode entregar essa lista vazia mesmo com ramais funcionais —
usar `!logged` como sinal gerava falso positivo. Só `sipCode === "4"`
(UNAVAILABLE no PJSIP/Asterisk) ou DND ativo definem indisponibilidade.

### 5.2. Painel de Agentes — `deriveAgentStatus` (agent-first)

Premissa diferente: estamos olhando o **operador**, não o device.

```
1. !logged                       → offline
2. DND ou SIP "4"/"5"            → indisponivel
3. Call ativa (extensionsCalls)  → originando/recebendo/emuso
4. Pausa (eventStatus)           → bloqueado/atraso/pausa_(in)produtiva
5. SIP "1"/"2"/"3" fallback      → emuso
6. Ocioso (idle ≥ threshold)     → ocioso (só se idleEnabled)
7. Fallback                      → disponivel
```

Aqui `!logged → offline` faz sentido porque o painel mede operadores.
Usado em [agent-utils.ts](../src/modules/monitoring/agents/agent-utils.ts).

**Coluna Tempo e KPI "Ociosos" amarrados ao status (2026-06-10).** O
servidor reporta `idlesAgents[ext]` **independente** do switch "Considerar
ociosos", então a exibição de ociosidade tem que ser gated pelo status
derivado — senão o contador vaza para linhas "Disponível":

- **Coluna Tempo** ([agent-table.tsx](../src/modules/monitoring/agents/agent-table.tsx)):
  `showIdleTempo = cell.mode === "idle" && derived.status === "ocioso"`.
  Mesma regra do painel de Filas (§5.4.3). Sem isso o contador de
  ociosidade aparecia em agentes "Disponível".
- **KPI "Ociosos"** ([agent-kpi-derive.ts](../src/modules/monitoring/agents/agent-kpi-derive.ts)):
  conta `deriveAgentStatus(...).status === "ocioso"` (mesma cascata da
  listagem), **não** `idlesAgents >= threshold`. Switch OFF → 0. Isso
  também exclui `idle` stale de quem já está em chamada/pausa/DND. O KPI é
  panel-wide (todos os logados), não o subconjunto filtrado da tela.

### 5.3. Painel de Ramais — `resolveStatusSlug` (também agent-first hoje)

Mesma cascata do Agente, mas para o card visual. Hoje retorna "offline"
quando `!logged` mesmo com call ativa — é uma incoerência conhecida
com a premissa device-first do legado, **não corrigida** por escolha
explícita (sai do escopo de "regras do dashboard").

**Ociosidade respeita o threshold (2026-06-10).** O card recebe
`idleEnabled`/`idleMinutes` e só classifica `"ocioso"` via
`cellMode === "idle" && isIdle` (`isIdle = idleEnabled && idle >= idleMinutes*60`).
Antes ignorava o limite (mostrava "Ocioso" abaixo dos minutos). A coluna
Tempo segue o slug resolvido: `showIdleTempo = cell.mode === "idle" && slug === "ocioso"`.

Ver [extension-card-compact.tsx](../src/modules/monitoring/extensions/extension-card-compact.tsx) `resolveStatusSlug`.

### 5.4. Painel de Filas — `deriveQueueMemberStatus` (device-first)

Cascata **sem** o gate `!logged`. Espelha `parseStatusObject` +
`extensionStatusInfo` do ez-call-front legado, com adições do v2:

```
1. Call ativa em queueExtensionsCalls[ext]
     "4" → originando
     "5" → recebendo
     "6" → emuso
2. Pausa em eventStatus[extNum]
     ABERTO → pausa_produtiva | pausa_improdutiva (classifyPause)
     LATE   → atraso
     LOCKED → bloqueado
3. Indisponível claro: sipCode === 4 || sipCode === 5 || dndSet.has(ext)
     → indisponivel
4. Ocioso (NOVO v2):
     idleEnabled && idleSeconds >= idleMinutes*60 && sipCode === 1
     → ocioso (com idleSeconds preservado)
     Guard `sipCode === 1`: idle só conta quando ramal realmente
     disponível. Defesa contra idle stale do backend.
5. sipCode → slug pelo mapa QueueMemberStatus (5.4.1)
6. Fallback → indisponivel
```

**Por que diferente do painel de Agentes**: member de fila não tem
conceito de "logado/offline" — quem está na fila está lá pelo cadastro
estático. O backend pode popular ou não `loggedExtensions` no WS
`/queues` dependendo do estado (ex: `[7777]` quando agente logou).
Não use `!logged` para classificar status do member.

**Pausa vence DND**: ordem da cascata é proposital — se há `event`
de pausa, mostra o nome da pausa mesmo que o ramal esteja em DND
(o backend tipicamente marca DND automaticamente durante pausa).

Usado em [queue-member-utils.ts](../src/modules/monitoring/queues/queue-member-utils.ts).

#### 5.4.1. Mapa sipCode → slug (QueueMemberStatus do Asterisk)

⚠️ **Importante**: o `queueExtensionStatus[queueId][ext]` usa
**QueueMemberStatus** do Asterisk (eventos AMI `QueueMember`),
**NÃO** o PJSIP ExtensionStatus do legado `extensionStatusInfo`.
Os códigos são diferentes:

| Code | Slug | Significado (QueueMemberStatus) |
| --- | --- | --- |
| 1 | `disponivel` | AST_DEVICE_NOT_INUSE (disponível) |
| 2 | `emuso` | AST_DEVICE_INUSE (em chamada) |
| 3 | `emuso` | AST_DEVICE_BUSY |
| 4 | `indisponivel` | AST_DEVICE_INVALID |
| 5 | `indisponivel` | AST_DEVICE_UNAVAILABLE |
| 6 | `recebendo` | AST_DEVICE_RINGING |
| 7 | `emuso` | AST_DEVICE_RINGINUSE |
| 8 | `emuso` | AST_DEVICE_ONHOLD |

⚠️ **NÃO confunda com o mapa do ez-call-front legado** (PJSIP
ExtensionStatus, onde `1 = INUSE = Em Ligação`). No WS `/queues` do
backend atual, o `extension_status` é Asterisk QueueMemberStatus,
onde `1 = NOT_INUSE = Disponível`. Errar isso significa marcar
todos os members em "Disponível" como "Em chamada".

#### 5.4.2. Badge com nome da pausa

Quando `derived.event` existe (member em pausa), `<AgentStatusBadge
label={derived.event.name} status={derived.status} />` mostra o nome
real da pausa (ex: "Almoço", "Banheiro", "Teste 1min (Produtiva)")
mantendo a cor derivada do slug (`atraso`/`bloqueado`/etc).

Espelha `<ExtensionPause>` do legado que renderiza `{pause.name}`
no badge. O `AgentStatusBadge` aplica `truncate` + tooltip nativo
(`title={text}`) para nomes longos.

#### 5.4.3. Regra do campo Tempo

Tempo (`<sec2time>`) só aparece quando há algo concreto a medir:

| Status | Tempo exibido |
| --- | --- |
| Em chamada (call ativa) | duração da call (`call.duration`) |
| Em pausa | tempo de pausa (`pauseSeconds(event)`) |
| Ocioso (com flag ON) | tempo de ociosidade (`idleSeconds` tickado) |
| **Disponível** | **`—`** (vazio) |
| Indisponível / Offline | `—` |

Member "Disponível" **não** mostra tempo idle na coluna, mesmo que o
backend envie `idle: 100`. Lógica em
[queue-member-row.tsx](../src/modules/monitoring/queues/queue-member-row.tsx):

```ts
const showIdleTempo =
  cell.mode === "idle" && derived.status === "ocioso";
const showTempo =
  cell.mode === "call" || cell.mode === "pause" || showIdleTempo;
```

Esta é a **regra canônica do campo Tempo nos 3 painéis** (Agentes §5.2,
Ramais §5.3, Filas aqui): tempo de ociosidade só aparece quando o status
derivado é `"ocioso"`. `deriveCellState` sozinho marca `mode:"idle"` sempre
que `logged && idle > 0` (ignora o switch) — por isso a amarração ao status
é obrigatória em cada superfície.

---

## 6. Códigos SIP (referência)

O `panel.extensionsStatus[ext]` armazena códigos do PJSIP/Asterisk
ExtensionStatus. Subset usado pelo monitoring:

| Código | Slug | Significado |
|---|---|---|
| `"0"` | `NOT_INUSE` | Disponível (livre) |
| `"1"` | `INUSE` | Em uso (call ativa, fallback) |
| `"2"` | `BUSY` | Ocupado |
| `"4"` | `UNAVAILABLE` | Indisponível (device não registrado) |
| `"5"` | (variável) | Tratado como indisponível em alguns contextos |
| `"8"` | `RINGINUSE` | Recebendo (fallback quando não há call) |
| `"9"` | (custom) | Originando (fallback) |
| `"16"` | `ONHOLD` | Em espera |

**`extensionsCalls` é a fonte canônica de chamada ativa**, não
`extensionsStatus`. Códigos SIP servem como fallback ou para
indisponibilidade.

### 6.1. Feature codes de supervisão (Escutar / Sussurro)

O `AgentProfileSheet` ("Ações do Operador") tem um **split button de
supervisão** (`ListenButton`, em
[`agent-profile-sheet.tsx`](../src/modules/monitoring/agents/agent-profile-sheet.tsx)),
espelhando o `EscutarButton` do `ez-call-front` legado. Ele dispara
ChanSpy do Asterisk acionando o **softphone** via URI `sip:`:

| Ação | Feature code | Comportamento | Como dispara |
|---|---|---|---|
| **Escutar** (botão principal, ícone fone) | `*6848498` | ChanSpy silencioso (só ouve) | `window.open("sip:*6848498<ramal>", "_self")` |
| **Sussurro** (item do dropdown, ícone `Ear`) | `*8489485` | Fala só com o agente (whisper) | `window.open("sip:*8489485<ramal>", "_self")` |

Notas:

- Os dois lados habilitam **apenas com chamada ativa** (`canListen = hasCall`).
- Códigos ficam em constantes nomeadas (`LISTEN_FEATURE_CODE` /
  `WHISPER_FEATURE_CODE`) no topo do componente — **confirmar por ambiente**
  se o dialplan de produção usar outros códigos de ChanSpy.
- `sip:` é entregue ao handler de protocolo do SO (ex.: `ez-call-softphone`);
  **a página não navega** (esquema não-HTTP). Sem handler registrado, o clique
  não faz nada visível — não quebra a tela.
- **Não** é evento otimista: a ação não muda estado do agente, então fica fora
  do canal `onActionApplied`/`applyActionPatch` (nada para o WS reconciliar).
- Como o sheet é reusado pelos painéis de **Agentes** e **Filas**, o botão
  aparece nos dois automaticamente.

---

## 7. Performance — Sets/Maps obrigatórios

`panel.loggedExtensions` e `panel.extensionsDnd` são `number[]` no hook.
Consumir com `.includes(num)` por linha em filter/sort/render é O(n²).

**Regra**: em qualquer painel que itera ramais (Agents, Queues,
Extensions, Dashboard), construa Sets memoizados a partir do panel:

```ts
const loggedSet = useMemo(
  () => new Set(Array.isArray(panel.loggedExtensions) ? panel.loggedExtensions : []),
  [panel.loggedExtensions],
);
const dndSet = useMemo(
  () => new Set(Array.isArray(panel.extensionsDnd) ? panel.extensionsDnd : []),
  [panel.extensionsDnd],
);
```

Use `.has(num)` no lugar de `.includes(num)`. Passe os Sets para
`deriveAgentStatus` via `loggedSet`/`dndSet` opcionais para evitar
recálculo dentro da função.

`Array.isArray(...)` defende contra o `false` do backend descrito na
seção 4.

---

## 8. Modo apresentação (mock WS)

`isPresentationActive()` (de [gate.ts](../src/lib/presentation/gate.ts))
controla se o hook usa WS real ou mock in-process. Toggle salvo em
`localStorage["ezcall_presentation_mode"]`.

O mock vive em [presentation/monitoring-ws/](../src/lib/presentation/monitoring-ws/)
e emite mensagens com o **mesmo formato do WS real**, exceto:

- Nunca emite `false` para `agents-idle`/`extensions-dnd` (envia dict/array)
- Sempre popula `loggedExtensions` corretamente
- Inclui ramais sintéticos consistentes com os mocks de `agents/active`
  e `extensions/active`

**Em produção real, esses detalhes podem divergir** — mantenha as
defenses (`Array.isArray`, `asArray`, `asRecord`) sempre ativas, mesmo
em código que "só roda no mock".

---

## 9. Filas — composição híbrida HTTP + WS

**Premissa crítica 1**: o painel de Filas usa **APENAS** o WS `/queues`.
Nunca chame `useMonitoringPanel` aqui — esse hook é do painel de Ramais
(WS `/monitoring-panel`) e traz dados de outro contexto (todo o PABX,
não só as filas). Misturar gera inconsistência. O legado (ez-call-front
`Queues/index.js:49`) usa um único `useWebSocket` em `/queues`.

**Premissa crítica 2**: o WS `/queues` **NÃO envia filas prontas**. Envia
peças soltas. O front monta `QueueMonitoringState` combinando:

| Fonte | Conteúdo | Para que serve |
| --- | --- | --- |
| `GET /queues/list/` (SWR no painel) | `[{value, label}]` de cada fila | Popular MultiSelect de seleção |
| `GET /queues/{id}/members/list/` (SWR no Card) | `[{value: ext, label: nome}]` | Lista estática de members daquela fila |
| WS `/queues` `initialize` | peças soltas (ver tabela abaixo) | Estado inicial |
| WS `/queues` updates | mesmo shape do `initialize` | Estado em tempo real |

⚠️ Endpoints **`/list/`** (rotas que terminam com barra final) seguem
convenção do projeto: devolvem apenas `{value, label}`. **NÃO** confunda
com endpoints `/show/{id}/` ou `/{id}/members/` (sem `/list/`) que devolvem
shape rico do Asterisk. Para o painel de monitoramento, **só os `/list/`
interessam** — estado dinâmico vem do WS.

### `useQueuesMonitoring` — peças expostas

Cada campo é populado pelos subjects abaixo. **Todos** passam pelos
helpers `asArray`/`asRecord` (ou `normalizeWaitingByQueue` para
entries), garantindo defesa contra `false`/`null`/shape inesperado:

| Campo | Subjects WS que atualizam | Tipo |
| --- | --- | --- |
| `queueExtensionStatus` | `initialize.queuesInfo.extension_status`, `queues-info.extension_status`, `queues-extensions-status` | `Record<queueId, Record<ext, sipCode>>` |
| `waitingByQueue` | `initialize.queuesInfo.entries`, `queues-info.entries` | `Record<queueId, WaitingEntry[]>` |
| `queueExtensionsCalls` | `queues-extensions-calls` | `Record<ext, callObj>` (**achatado** do nested `{queueId: {ext: call}}`) |
| `agentsExtensions` | `initialize.agentsExtensions` (dict `{userId: ramal}`), `agents-active-list` (array) | `number[]` achatado |
| `extensionDnd` | `initialize.queuesDndExtensions`, `queues-extensions-dnd` | `number[]` |
| `loggedExtensions` | `initialize.loggedExtensions` | `number[]` |
| `idlesAgents` | `initialize.idlesAgents`, `agents-idle` | `Record<ext, seconds>` |
| `eventStatus` | `initialize.eventStatus`, `agents-event-status`, `agent-event-added`, `agent-event-update`, `agent-event-removed` | `Record<extNum, AgentEventStatus>` (filtra `isLogin`) |
| `unlockedRequests` | `initialize.unlockedRequests` | `number[]` |

⚠️ **Subjects que precisam ser tratados individualmente** (descoberto
em produção — backend NÃO envia tudo via `agents-event-status`):

- `agent-event-added` — agente entrou em pausa (merge em `eventStatus`)
- `agent-event-update` — pausa mudou status (ABERTO → LATE → LOCKED) (merge)
- `agent-event-removed` — pausa terminou (delete `eventStatus[ext]`)

Sem esses 3 cases, o `eventStatus` fica vazio e members em pausa
caem na cascata como "Indisponível" (via DND que o backend ativa
automaticamente durante pausa).

### Shapes problemáticos do backend (capturados em produção)

**`queues-extensions-calls`** vem nested por queue:

```jsonc
{ "101": { "1000": { "uniqueid": "...", "status_id": "6", ... } } }
```

O hook **achata** para `Record<ext, callObj>` (sem queueId), porque
um ramal só pode estar em uma call ativa por vez (mesmo que apareça
em múltiplas filas). Helper inline no case `queues-extensions-calls`:

```ts
const flat: Record<string, unknown> = {};
for (const queueId of Object.keys(nested)) {
  const queueCalls = asRecord(nested[queueId]);
  for (const ext of Object.keys(queueCalls)) flat[ext] = queueCalls[ext];
}
setQueueExtensionsCalls(flat);
```

**`queuesInfo.entries`** vem nested por queue:

```jsonc
"entries": {
  "101": [{"calleridnum": "34991922846", "position": "1", "duration": "4"}]
}
```

O hook armazena como **`Record<queueId, WaitingEntry[]>`** via
`normalizeWaitingByQueue`, que também aceita shape antigo
`{queueId: {callId: WaitingEntry}}` (achata via `Object.values`).
Cada `<QueueCard>` consome `queuesState.waitingByQueue[queueId] ?? []`.

**`extension_status`** pode ter entries-array (não dict):

```jsonc
"100": {"7777": 1, "8888": 1},
"9000901": [1]   // ← array, não dict!
```

O achatamento defensivo do `flatExtensionsStatus` no painel ignora
entries que não são `Record` (via `Array.isArray(queueMap)` check).

### `QueueCard` — composição final

Cada `QueueCard` recebe `queueId` + `queueLabel` + `queuesState` +
`idleEnabled` + `idleMinutes`:

1. `useSWR` em `/queues/{id}/members/list/` → array `{value, label}`
2. Para cada member: `extension = value`, `name = label`,
   `isAgent = agentsExtensions.includes(ext)`
3. Status do member: `deriveQueueMemberStatus(...)` (ver 5.4) — recebe
   `queueExtensionStatusForQueue` (slice por queueId), `queueExtensionsCalls`
   (já achatado), `eventStatus`, `dndSet`, `idleEnabled`, `idleMinutes`,
   `idleSeconds`. O resultado é cacheado em `derivedByExt` (Map) usado
   tanto no sort quanto no render (sem recálculo N log N).
4. `waitingCalls`: `queuesState.waitingByQueue[queueId] ?? []` direto

**Sem batch endpoint**: 1 fila = 1 SWR. Limite máximo de 5 filas no
MultiSelect → no máximo 5 requests, deduplicados pelo SWR.

### O que NÃO vem do WS

- **Nome do member**: vem só do HTTP `/queues/{id}/members/list/`.
- **Lista de filas disponíveis**: vem do HTTP `/queues/list/`.
- **`paused` flag e `callstaken` per-member**: não vêm do `/list/`. O
  badge "Em pausa" vem via `eventStatus[extNum]` (subjects
  `agent-event-*`), não do HTTP.

### Reconciliação de filas órfãs em `localStorage`

Padrão one-shot no `queues-panel.tsx`: após `/queues/list/` carregar,
filtra `filters.queueIds` removendo IDs que não existem mais no
backend (filas deletadas que ainda estão em `localStorage`):

```ts
const reconciledRef = useRef(false);
useEffect(() => {
  if (reconciledRef.current) return;
  if (queueOptions.length === 0) return; // ainda carregando
  reconciledRef.current = true;
  const validIds = new Set(queueOptions.map((o) => o.value));
  const filtered = filters.queueIds.filter((id) => validIds.has(id));
  if (filtered.length !== filters.queueIds.length) {
    setFilters((f) => ({ ...f, queueIds: filtered }));
    setPending((p) => ({ ...p, queueIds: filtered }));
  }
}, [queueOptions, filters.queueIds]);
```

Sem isso, IDs órfãos contam contra o limite de 5 e bloqueiam o
MultiSelect.

---

## 10. Onde mexer

| Mudança | Arquivo |
|---|---|
| Nova regra de Indisponível no Dashboard | `dashboard/derive-counts.ts` |
| Nova cascata de status para Agente | `agents/agent-utils.ts` |
| Novo subject do WS monitoring-panel | `hooks/use-monitoring.ts` (`processPanelMessage`) |
| Novo subject do WS queues | `hooks/use-monitoring.ts` (`processQueuesMessage`) |
| Coerce de shape inesperado | helpers `asArray`/`asRecord` no hook |
| Universo de ramais no Dashboard | `dashboard/dashboard-panel.tsx` (Maps `extByX`) |
| Composição de uma fila | `queues/queue-card.tsx` (members + waiting) |
| Performance (Sets) | qualquer painel iterando ramais — ver seção 7 |

---

## 11. Premissas que NÃO foram alteradas (e por quê)

- **`agent-table.tsx`** e **`queue-member-row.tsx`** mantêm `!logged →
  offline` na cascata. Premissa correta para painéis agent-first.
- **`extension-card-compact.tsx`** também faz `!logged → offline` no
  card. Incoerente com legado (que é device-first), mas mantido para
  não regredir comportamento visível do v2.
- **`extensionStatus`** continua sendo o WS broadcast bruto (todos os
  ramais do PABX). O front filtra pelo universo — backend não precisa
  mudar.
