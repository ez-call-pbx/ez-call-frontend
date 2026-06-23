# Player + download de gravação na timeline do Lead 360 — Design

**Data:** 2026-06-17
**Escopo:** admin (Lead 360 → aba Histórico). NÃO inclui o painel do operador.
**Status:** design aprovado; pendente plano de implementação.

## Problema

No detalhe da campanha do discador (admin), clicar num lead abre o SlideOver **Lead 360**.
A aba **Histórico** ([`lead-history-tab.tsx`](../../../src/modules/dialer/campaign-detail/lead-history-tab.tsx))
mostra a timeline das tentativas de chamada do lead (mais recente no topo, agrupada por
rodada de reciclagem). Hoje cada item mostra data, status, telefone, agente, desfecho e
duração — **mas não há como ouvir nem baixar a gravação** da chamada.

Os relatórios (Registros e analíticos) já têm esse player + download. Queremos a mesma
capacidade na timeline do lead.

## Premissa que torna isto viável

A tabela `dialer_campaign_call_attempts` **já armazena** os identificadores Asterisk da
chamada, escritos pelo `ez-call-dialer` (Node) quando a `OriginateResponse` chega
(`CallAttemptRepository.attachAsterisk`):

- coluna `asterisk_uniqueid` (STRING 80, nullable)
- coluna `asterisk_linkedid` (STRING 80, nullable)

(ver [`ez-call-dialer/src/models/CampaignCallAttempt.js`](../../../../ez-call-dialer/src/models/CampaignCallAttempt.js))

Toda tentativa que chegou a virar canal no Asterisk tem esses IDs; originate que falhou
sem canal (→ `NO_ANSWER`) os mantém `null`. Desde 2026-06-17 o discador origina com
**CallerID limpo + `CDR(userfield)=DISC`**, então a chamada do discador gera CDR e
gravação **iguais a qualquer chamada normal** — o mesmo endpoint `/files/convert-record/:fileId`
resolve a gravação.

O componente de player/download já é reusável e recebe apenas um `fileId` string:

- `AudioPlayButton` / `AudioDownloadButton` em [`@/modules/common`](../../../src/modules/common/)
  (props `fileId` + `disabled`).
- Convenção do `fileId` (idêntica a Registros/analíticos): `` `${uniqueid}|${linkedid}` ``.
- O backend `/files/convert-record/:fileId` é o árbitro real de "existe gravação?".

O **único gap** é que esses IDs existem no banco mas não trafegam até a tela.

## Abordagem escolhida

**Expor os IDs que já existem e plugar o componente pronto** — espelha exatamente o que
[`cc-analytic-table.tsx`](../../../src/modules/call-center/reports/cc-analytic-table.tsx) e
[`call-record-table.tsx`](../../../src/modules/call-records/call-record-table.tsx) já fazem.

Alternativas descartadas:

- **Backend monta o `file_id` / checa existência de gravação.** Acoplaria o backend à
  convenção `uniqueid|linkedid` (hoje é o frontend que a possui) e o check de existência é
  caro — o `/files/convert-record` já decide. Rejeitada.
- **Endpoint dedicado de gravação por attempt.** Duplicaria `/files/*`. YAGNI.

## Mudanças (3 arquivos)

### 1. Backend — `DialerCampaignLeadController::attempts`

[`ez-call-api/App/Controller/DialerCampaignLeadController.php`](../../../../ez-call-api/App/Controller/DialerCampaignLeadController.php),
método `attempts()` (~linha 412). Adicionar 2 colunas ao `->select([...])`, com alias para
o contrato do frontend:

```php
'asterisk_uniqueid as uniqueid',
'asterisk_linkedid as linkedid',
```

Aditivo — não altera nenhum campo existente do contrato.

### 2. Tipo TS — `DialerLeadAttempt`

[`ez-call-frontend/src/types/dialer.ts`](../../../src/types/dialer.ts) (~linha 818).
Adicionar dois campos:

```ts
uniqueid: string | null;
linkedid: string | null;
```

### 3. UI — `TimelineItem` em `lead-history-tab.tsx`

[`ez-call-frontend/src/modules/dialer/campaign-detail/lead-history-tab.tsx`](../../../src/modules/dialer/campaign-detail/lead-history-tab.tsx).

- Importar `AudioPlayButton` + `AudioDownloadButton` do barrel `@/modules/common`.
- Montar o `fileId` (mesma fórmula dos Registros):

```tsx
const fileId = attempt.uniqueid && attempt.linkedid
  ? `${attempt.uniqueid}|${attempt.linkedid}`
  : null;
```

- Renderizar o par `[▶ ouvir] [⬇ baixar]` **alinhado à direita da linha de metadados**
  (a mesma linha que já mostra agente · desfecho · duração).

#### Layout do card

```
┌─────────────────────────────────────────────────┐
│ 17/06 14:32                          [Atendida]   │  header (data + status)
│ 34 99876-5432                                     │  telefone
│ Ana Silva (1001) · Sucesso · fala 2m13s   [▶][⬇] │  metadados + botões à direita
└─────────────────────────────────────────────────┘
```

#### Regra de habilitação

- **Habilitado** quando `answered_at != null` (atendida → tem gravação).
- **Desabilitado** (cinza + tooltip) quando não atendida **ou** sem `uniqueid`/`linkedid`.
  Reusa a prop `disabled` que os componentes já têm.
- Se uma atendida não tiver gravação por algum motivo, o `convert-record` falha e o
  `AudioPlayButton` mostra toast — degradação graciosa, sem quebrar a tela.

## Risco a validar ao vivo

A mecânica de resolução da gravação é idêntica à dos Registros, mas o discador tem **3
topologias** de chamada:

- **Preditivo** — `Local/<num>@EZSOFT` → fila (chamada bridged agente+cliente).
- **Automático** — `SIP/<ramal>` toca primeiro.
- **URA** — tronco direto → `ivr-N,s` (sem agente).

Validar ao vivo que o `asterisk_uniqueid|asterisk_linkedid` capturado pelo Node casa com o
arquivo de gravação real **em pelo menos um caso atendido** (Preditivo é o mais provável de
ter gravação bridged). Não há risco de contrato: se não casar para algum tipo, o estado
desabilitado/toast já cobre.

## Testes

- `npx tsc --noEmit` limpo (gate obrigatório do frontend).
- `php -l` no controller alterado.
- Playwright e2e:
  - lead com tentativa **atendida** → botões ativos; tocar e baixar funcionam.
  - lead só com **NO_ANSWER** → botões desabilitados com tooltip.

## Fora de escopo

- Painel do operador (timeline `disposition_history` no `TabulationModal`). Pode ganhar o
  mesmo player numa iteração futura — é uma 2ª integração independente.
- Qualquer mudança no `ez-call-dialer` (Node) — ele já é o dono e escritor dos IDs.
- Qualquer mudança nos endpoints `/files/*`.
