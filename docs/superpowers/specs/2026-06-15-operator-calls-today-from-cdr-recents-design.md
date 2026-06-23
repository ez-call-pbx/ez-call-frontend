# Painel do Operador — dados de chamada frescos via `cdr_recents` (lista + resumo)

> **Data:** 2026-06-15 · **Status:** design aprovado (aguardando revisão do spec) · **Repo:** `ez-call-api` (backend) + 1 linha de tipo no `ez-call-frontend`

## Problema

O endpoint `GET /painel-agentes/calls/today` (`AgentPanelController::callsToday`, criado na Fase 2) lê de `call_processed`, que é repovoado pelo `ez-call-report-generate` a cada ~10 min. No **painel do operador** isso é ruim: o agente acabou de fazer/receber uma chamada e ela **não aparece por até 10 minutos** → o agente questiona "cadê minha ligação?". O painel do operador precisa de dados **frescos** (diferente do painel admin, onde o lag de relatório é aceitável).

## Objetivo

Tornar o **painel do operador inteiro** fresco e internamente coerente, trocando a fonte dos dados de chamada de `call_processed` (lag ~10 min do tick) para **`cdr_recents`** (CDR vivo do dia), **sem** mudar o contrato visto pelo frontend. Dois métodos do `AgentPanelController` alimentam o painel:

- **`callsToday`** — a LISTA "Chamadas de hoje" (Parte A).
- **`getLastCalls`** (`/painel-agentes/last-calls/`) — alimenta as OUTRAS três seções de chamada do painel: os KPIs do topo ("Ligações hoje", "Tempo em ligação"), o "Resumo do dia" (gráfico + KPIs) e o `callSecondsByHour` da "Jornada" (Parte B).

Migrar só a lista deixaria essas três seções desalinhadas com ela (a chamada apareceria na lista mas não nos contadores por ~10 min) — pior que o atraso uniforme de hoje. Por isso **os dois migram juntos**, da mesma fonte, garantindo coerência interna.

**Escopo desta entrega:** `callsToday` + `getLastCalls`. **NÃO** toca no painel admin (ver "Decisão arquitetural" abaixo). Demais métodos da classe ficam para temas futuros.

## Descoberta que define a arquitetura

`cdr_recents` vive na conexão **`asterisk_db_server`** (host `ASTERISK_SERVER_DB_HOST` — o MySQL do Asterisk, potencialmente **remoto**). `dialer_campaign_call_attempts` vive na conexão **`default`/`ezcall`** (host `EZCALL_DB_HOST`, MySQL local). São **servidores MySQL distintos** em produção.

Consequência: o `EXISTS ... FROM ezcall.dialer_campaign_call_attempts` que o `callsToday` usa hoje (viável só porque `call_processed`/`data_reports` e `ezcall` são o **mesmo** servidor) **não sobrevive** à troca — MySQL não resolve subquery/join entre dois servidores. O flag de discador precisa ser resolvido fora do SQL.

## Parte A — Lista de chamadas (`callsToday`)

### 1. Fonte e classificação — reusar as strategies homologadas

Em vez de query crua sobre `cdr_recents` (que não tem coluna `type` — a classificação é derivada de regras complexas de `dcontext`/`lastapp`/`devices`), **reusar as strategies `App\Model\Call\*` via `CdrRecent`**, exatamente como `App\Model\AsteriskCdr\CallSummaryQuery::daySummary` já faz para o resumo do agente.

Montar `unionAll` das 5 strategies que envolvem um ramal de agente:

- `CdrRecent::getIncomingCalls($options)` → `INCOMING`
- `CdrRecent::getAnsweredCallsInQueue($options)` → `ANSWEREDINQUEUE`
- `CdrRecent::getOutgoingCalls($options)` → `OUTGOING`
- `CdrRecent::getInternalInCalls($options)` → `INTERNALIN`
- `CdrRecent::getInternalOutCalls($options)` → `INTERNALOUT`

(NÃO incluir `AbandonedInQueue`/`AbandonedInIvr`: `extension = NULL`, sem agente — igual ao `callsToday` atual.)

`$options = ['extension' => $extension, 'date_start' => $today, 'date_end' => $today]`. Envolver a união numa subquery e filtrar pelo ramal (padrão `CallSummaryQuery`):

```php
DB::connection('asterisk_db_server')->query()
  ->fromSub($union, 'calls')
  ->where('extension', $extension)
  ->orderByDesc('calldate')
  ->limit(self::TODAY_CALLS_CAP) // teto de segurança
  ->get();
```

**Shape uniforme das strategies** (todas expõem os mesmos aliases): `type, uniqueid, linkedid, queue_id, calldate, src, dst, extension, answered, disposition, duration, billsec`. O `extension` é o ramal do agente em todos os tipos; o **`dst` é sempre o número do outro lado (peer)** (as strategies já invertem src/dst conforme a direção) — então `peer_number = row.dst` uniformemente.

### 2. Flag de discador — 2ª query no `ezcall` + merge em PHP

Depois de obter as chamadas (passo 1), coletar `uniqueid` + `linkedid` e fazer **uma** query na conexão local:

```php
DB::connection('default')->table('dialer_campaign_call_attempts as a')
  ->leftJoin('dialer_campaigns as c', 'c.id', '=', 'a.campaign_id')
  ->leftJoin('dialer_campaign_leads as l', 'l.id', '=', 'a.lead_id')
  ->where(function ($q) use ($uniqueids, $linkedids) {
    $q->whereIn('a.asterisk_uniqueid', $uniqueids)
      ->orWhereIn('a.asterisk_linkedid', $linkedids);
  })
  ->orderBy('a.id') // ASC → o de maior id sobrescreve no mapa (mais recente vence)
  ->get([
    'a.id as attempt_id', 'a.asterisk_uniqueid', 'a.asterisk_linkedid',
    'a.disposition_id', 'a.status', 'c.name as campaign_name', 'l.name as lead_name',
  ]);
```

Montar dois mapas (`byUniqueid`, `byLinkedid`). No merge, casar cada chamada **primeiro por `uniqueid`, senão por `linkedid`**. Campos derivados:

- `from_dialer` = casou
- `campaign_name` / `lead_name` / `attempt_id` = do attempt casado
- `needs_tabulation` = `disposition_id === null && status ∈ {ANSWERED, FINISHED}`

Listas vazias de id → pula a query 2 (todas `from_dialer = false`).

### 3. Filtro `origin` + paginação em PHP

Como `from_dialer` só existe após o merge (cross-server), o filtro `?origin=all|dialer|manual` e a paginação acontecem **em PHP**, sobre a coleção já mergeada:

- `dialer` → mantém só `from_dialer === true`; `manual` → só `false`; `all` → tudo.
- Ordenação por `calldate` desc já vem do SQL.
- Paginação: `array_slice` por `(page-1)*limit`, e montar a resposta via `new \Illuminate\Pagination\LengthAwarePaginator($slice, $total, $limit, $page)` → `Paginate::shape(...)` (mesmo shape `{data, pagination}` de hoje).

O volume é de **1 agente / 1 dia** (dezenas, no máximo poucas centenas) → carregar tudo e paginar em memória é barato. `TODAY_CALLS_CAP` (ex.: 1000) é só um teto de segurança; se for atingido, logar (não deve acontecer no uso real).

### 4. Shape de resposta (compatível com o frontend)

Idêntico ao atual, com **uma** mudança: `id`. `call_processed` tinha PK numérica; `cdr_recents` agrupado não tem → **`id` passa a ser o `uniqueid` (string)**, que também serve de `key` no React.

```jsonc
{
  "id": "1718…-abc",          // ERA number (call_processed.id) → AGORA string (uniqueid)
  "type": "INCOMING",
  "direction": "in",          // in: INCOMING/ANSWEREDINQUEUE/INTERNALIN ; out: OUTGOING/INTERNALOUT
  "calldate": "2026-06-15 09:12:30",
  "peer_number": "1199…",     // = row.dst (uniforme entre tipos)
  "duration": 95,
  "billsec": 42,
  "disposition": "ANSWERED",
  "from_dialer": true,
  "campaign_name": "Cobrança Maio",
  "lead_name": "João Silva",
  "attempt_id": 123,
  "needs_tabulation": false,
  "recording_file_id": "1718…-abc"  // uniqueid ?: linkedid
}
```

**Mudança no frontend:** `OperatorTodayCall.id: number` → `id: string` em `src/types/dialer.ts`. `OperatorTodayCallRow`/Dialog usam `key={c.id}` (string é válido); o adaptador de tabulação no dashboard usa `attempt_id` (number, inalterado). Nenhuma outra mudança de frontend.

## Parte B — Resumo / KPIs / Jornada (`getLastCalls`)

Hoje `getLastCalls` chama `DashboardReportService::extensionPerformanceAggregatedFromCallProcessed(...)`, que devolve um shape aninhado **`[ts][type]{total_calls, total_answered_calls, total_no_answered_calls, sum_billsec, sum_duration}`** (baldes de 10 min × tipo). O frontend (`useLastCalls`) **deriva tudo** desse shape cru: os KPIs, as séries por hora do "Resumo do dia" e o `callSecondsByHour`.

**Princípio: preservar o shape, trocar só a fonte.** Se o backend devolver o **mesmo** `[ts][type]{...}` calculado de `cdr_recents`, o frontend **não muda uma linha**. A migração fica encapsulada no backend.

**Como produzir `[ts][type]` de `cdr_recents`:** novo método **`CallSummaryQuery::performanceBuckets($extension, $date): array`** que reusa as **mesmas 5 strategies** da Parte A (`unionAll` de Incoming/AnsweredInQueue/Outgoing/InternalIn/InternalOut), envolve numa subquery, filtra `extension` e agrega por `(balde, type)`:

```sql
SELECT
  UNIX_TIMESTAMP(calldate) DIV 600 * 600  AS bucket,  -- balde 10 min (espelha o BUCKET do call_processed)
  type,
  COUNT(*)                                 AS total_calls,
  SUM(answered)                            AS total_answered_calls,
  SUM(1 - answered)                        AS total_no_answered_calls,
  SUM(billsec)                             AS sum_billsec,
  SUM(duration)                            AS sum_duration
FROM (<union das 5 strategies>) calls
WHERE extension = :extension
GROUP BY bucket, type
```

Montar `[bucket][type] = {total_calls, total_answered_calls, total_no_answered_calls, sum_billsec, sum_duration}` — **byte-compatível** com o retorno do `extensionPerformanceAggregatedFromCallProcessed`. `getLastCalls` passa a chamar `CallSummaryQuery::performanceBuckets($extension, $today)`. As strategies já expõem `answered` (0/1), `billsec`, `duration`, `type`, `calldate` — todos os campos necessários.

**Coerência garantida:** a lista (Parte A) e os contadores (Parte B) passam a sair das **mesmas 5 strategies sobre `cdr_recents`** → contam exatamente a mesma coisa. Fim da divergência interna.

**Cache por contexto:** o `getLastCalls` hoje cacheia 120 s (`AgentPanel:last-calls:...`). Para "fresco" isso é demais — **reduzir para ~10–15 s** (curto o bastante para o agente não questionar; longo o bastante para não martelar o MySQL remoto do Asterisk a cada refresh de 30 s do SWR). O `callsToday` segue sem cache (ou TTL igualmente curto — decidir no plano). Esse cache é **exclusivo do operador**, não compartilhado com o admin.

## Decisão arquitetural — por que NÃO unificar operador ↔ admin

Considerou-se uma **fonte/cache/serviço único** para os dois painéis. **Rejeitado** — a divergência operador↔admin é **desenho, não defeito**:

- **Requisitos opostos:** o operador precisa de *frescor* (segundos → `cdr_recents`); o admin precisa de *consistência com os dashboards/relatórios* (que são `call_processed`; a F6/2026-06-12 migrou o resumo do admin para `call_processed` exatamente por isso). Fonte única ou desalinha o admin dos dashboards (reabrindo o que a F6 fechou), ou devolve o lag ao operador.
- **Admin já tem tempo real onde precisa:** o Monitoramento (AMI, ao vivo) cobre "agora" para o supervisor; o resumo do agente no admin é "fechamento do dia" → `call_processed` é a fonte certa lá.
- **Cache compartilhado é antipadrão aqui:** TTLs/semânticas opostas; cache cruzado entre contextos é fonte clássica de bug ("salvou mas não atualizou"). Cache é **por contexto**.
- **Serviço compartilhado:** o reuso legítimo (lógica de classificação) **já existe** — as strategies `App\Model\Call\*` são o motor comum (usado por `CdrLog`/`call_processed` e por `CdrRecent`). Unificar os dois *agregadores* (`EntitySummaryService` × `CallSummaryQuery`) num motor único parametrizado pela fonte é um refactor saudável, mas **fica como follow-up** (YAGNI; não bloqueia esta entrega).

**Conclusão:** fontes separadas de propósito — operador (`cdr_recents`, fresco) e admin (`call_processed`, consistente). A divergência de até ~10 min entre eles é esperada e aceitável.

## Arquivos

- `ez-call-api/App/Model/AsteriskCdr/CallSummaryQuery.php` — **novo método `performanceBuckets($extension, $date): array`** (`[ts][type]{...}` de `cdr_recents`, reusando o `unionAll` das 5 strategies já montado na classe).
- `ez-call-api/App/Controller/AgentPanelController.php`:
  - **`callsToday`** (Parte A) — reescrever o corpo: `DB::connection('asterisk_db_server')` (lista via strategies `CdrRecent`) + `DB::connection('default')` (lookup dialer) + merge/paginação em PHP. Adicionar `use App\Model\AsteriskCdr\CdrRecent;` / `LengthAwarePaginator` se faltarem; `DB`/`Paginate` continuam. Constante `TODAY_CALLS_CAP`.
  - **`getLastCalls`** (Parte B) — trocar `DashboardReportService::extensionPerformanceAggregatedFromCallProcessed(...)` por `CallSummaryQuery::performanceBuckets($extension, $today)`. Reduzir o TTL do cache `AgentPanel:last-calls:*` de 120 s → ~10–15 s. **Shape de retorno inalterado.**
- `ez-call-frontend/src/types/dialer.ts` — `OperatorTodayCall.id: number → string`. **Nenhuma outra mudança de frontend** (o `getLastCalls` preserva o shape).

> Opcional (limpeza): extrair a montagem da LISTA (Parte A) para um helper `CallSummaryQuery::agentCallsList($extension, $date)`, ao lado do `performanceBuckets` — as duas peças do operador ficam juntas no gateway de `cdr_recents`. Decidir no plano.

## Edge cases / erros

- **Sem chamadas hoje:** união retorna vazio → resposta paginada vazia (igual hoje).
- **Conexão `asterisk_db_server` indisponível** (servidor remoto): a query lança exceção → 500. Hoje o `call_processed` (local) não tinha esse risco. Aceitável (é a fonte viva); não adicionar fallback nesta entrega — se virar problema operacional, tratar depois.
- **Múltiplos attempts casando o mesmo `linkedid`:** `ORDER BY a.id ASC` + sobrescrever no mapa → vence o de maior id (mais recente), espelhando o `ORDER BY dca.id DESC LIMIT 1` do `callsToday` atual.
- **`uniqueid` duplicado entre tipos:** improvável (uniqueid é por perna); se a união trouxer 2 linhas com mesmo uniqueid de tipos diferentes, ambas aparecem (comportamento aceitável — são pernas distintas). O `id`=uniqueid pode colidir como key; mitigação: usar `uniqueid + ':' + type` como `id`/key se observado. Manter `uniqueid` puro por ora (simples); revisar se duplicar na validação.

## Trade-offs

- **Frescor vs. consistência:** `cdr_recents` reflete o CDR assim que o Asterisk grava (segundos), não em 10 min. Em troca, pode divergir momentaneamente do `call_processed`/relatórios (que só consolidam no tick) — esperado e desejado para o painel do operador.
- **Carregar tudo + paginar em PHP:** custo de memória trivial no volume de 1 agente/dia; simplicidade e correção do filtro `origin` cross-server compensam. Teto de segurança evita patologia.
- **Reuso das strategies:** zero divergência de classificação vs. risco de query crua. Custo: as strategies fazem `GROUP BY`/joins — mais pesadas que um SELECT plano, mas já homologadas e sobre janela de 1 dia/1 ramal.

## Validação

- Backend não tem phpunit → validação empírica: `php -l`; `docker restart ez-call-api`.
- **Parte A (lista):** rodar a query da lista direto no MySQL do Asterisk para um ramal com chamadas hoje (confirmar classificação e `peer_number`); rodar o lookup do dialer no MySQL local.
- **Parte B (`getLastCalls`):** conferir que o JSON de `/painel-agentes/last-calls/` mantém o shape `[ts][type]{...}` (5 campos) — o frontend não pode quebrar.
- **Coerência interna (o objetivo):** a contagem total da Parte B deve **bater com o nº de linhas da Parte A** para o mesmo ramal/dia (mesma fonte + mesma classificação).
- **Paridade de classificação:** comparar contagem/tipos com o `call_processed` de um dia **fechado** — devem bater (mesmas strategies); divergência só nos últimos ~10 min, onde `cdr_recents` terá MAIS chamadas (o ponto da feature).
- Frontend: `npx tsc --noEmit` limpo após a troca do tipo.
- Visual/funcional: painel do operador logado — uma chamada recém-feita deve aparecer **na lista E nos contadores** em segundos (não em 10 min), e os dois devem bater.
