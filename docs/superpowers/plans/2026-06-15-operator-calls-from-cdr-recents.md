# Painel do Operador — chamadas frescas via `cdr_recents` — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar os dois métodos do `AgentPanelController` que alimentam o painel do operador (`callsToday` = lista; `getLastCalls` = KPIs/Resumo do dia/Jornada) de `call_processed` (lag ~10 min) para `cdr_recents` (CDR vivo), mantendo a classificação homologada e o contrato com o frontend.

**Architecture:** Reusar as strategies `App\Model\Call\*` via `CdrRecent` (mesma classificação que gera o `call_processed`). Dois métodos novos no gateway `CallSummaryQuery`: `agentCallsList` (lista de linhas) e `performanceBuckets` (shape `[ts][type]` byte-compatível). O flag de discador vem de uma 2ª query no MySQL local (`ezcall`) + merge em PHP (os servidores de `cdr_recents` e `ezcall` são distintos → sem join SQL). Admin permanece em `call_processed` (fontes separadas de propósito).

**Tech Stack:** PHP 7.4 + Slim 4 + Eloquent/Capsule; Next.js 14 + TS.

**⚠️ Convenções (sem git; PHP 7.4; restart pós-edição):**
- Workspace **não é git** — sem commits. Gate frontend: `npx tsc --noEmit`. Gate backend: `php -l` + `docker restart ez-call-api`.
- **PHP 7.4** — sem sintaxe PHP 8 (`str_contains`, enums, named args, constructor promotion). Arrow `fn()` e null-coalescing OK.
- **Após editar `.php`, `docker restart ez-call-api`** (built-in server não revalida bind mount).
- Backend não tem phpunit → validação empírica. A validação funcional ao vivo do painel do operador exige login de agente; o gate de cada task backend é `php -l` + restart, e a validação visual/coerência fica para o fim (usuário ou Playwright com credenciais de agente).
- Responder ao usuário sempre em PT-BR.

**Spec:** `docs/superpowers/specs/2026-06-15-operator-calls-today-from-cdr-recents-design.md`

---

## Estrutura de arquivos

| Arquivo | Responsabilidade | Ação |
|---|---|---|
| `ez-call-api/App/Model/AsteriskCdr/CallSummaryQuery.php` | Gateway de `cdr_recents` por ramal. Ganha `agentCallsList` (lista) + `performanceBuckets` (`[ts][type]`) + helper `agentBuilders` | **Modificar** |
| `ez-call-api/App/Controller/AgentPanelController.php` | `callsToday` (Parte A) e `getLastCalls` (Parte B) passam a usar `CallSummaryQuery` | **Modificar** |
| `ez-call-frontend/src/types/dialer.ts` | `OperatorTodayCall.id: number → string` | **Modificar** |

---

## Task 1: `CallSummaryQuery` — métodos de lista e de buckets

**Files:**
- Modify: `ez-call-api/App/Model/AsteriskCdr/CallSummaryQuery.php`

Adicionar um helper privado que reúne os 5 builders do agente (reusando o `directionBuilders` existente) e dois métodos públicos que o controller vai consumir. Toda a infra (`boundedOptions`, `directionBuilders`, `union`, `CONN`) já existe na classe.

- [ ] **Step 1: Adicionar `agentBuilders`, `agentCallsList` e `performanceBuckets`**

Inserir estes três métodos na classe `CallSummaryQuery` (ex.: logo após o método `hourly`, antes de `boundedOptions`):

```php
  /**
   * Lista CRUA das chamadas de um ramal no dia (todas as direções), mais recente
   * primeiro. Reusa as MESMAS strategies de `daySummary` → classificação idêntica
   * à do `call_processed`. Cada item é um array com os aliases das strategies
   * (type, uniqueid, linkedid, calldate, src, dst, extension, answered, disposition,
   * duration, billsec). `$cap` é teto de segurança (volume de 1 ramal/dia é pequeno).
   *
   * @return array<int, array>
   */
  public static function agentCallsList(string $extension, string $date, int $cap): array
  {
    $options = self::boundedOptions($extension, $date);
    $rows = DB::connection(self::CONN)->query()
      ->fromSub(self::union(self::agentBuilders($options)), 'calls')
      ->where('extension', $extension)
      ->orderByDesc('calldate')
      ->limit($cap)
      ->get();

    return array_map(function ($row) {
      return (array) $row;
    }, $rows->all());
  }

  /**
   * Performance agregada em buckets de 10 min × tipo — shape `[ts][type]{...}`
   * BYTE-COMPATÍVEL com `DashboardReportService::extensionPerformanceAggregatedFromCallProcessed`,
   * mas calculado de `cdr_recents` (fresco). Alimenta `/painel-agentes/last-calls/`.
   *
   * @return array<int, array<string, array>>
   */
  public static function performanceBuckets(string $extension, string $date): array
  {
    $options = self::boundedOptions($extension, $date);
    $rows = DB::connection(self::CONN)->query()
      ->fromSub(self::union(self::agentBuilders($options)), 'calls')
      ->select([
        DB::raw('UNIX_TIMESTAMP(calldate) DIV 600 * 600 as bucket'),
        'type',
        DB::raw('COUNT(*) as total_calls'),
        DB::raw('SUM(CASE WHEN answered = 1 THEN 1 ELSE 0 END) as total_answered_calls'),
        DB::raw('SUM(CASE WHEN answered = 0 THEN 1 ELSE 0 END) as total_no_answered_calls'),
        DB::raw('SUM(billsec) as sum_billsec'),
        DB::raw('SUM(duration) as sum_duration'),
      ])
      ->where('extension', $extension)
      ->groupBy(DB::raw('UNIX_TIMESTAMP(calldate) DIV 600 * 600'), 'type')
      ->get();

    $out = [];
    foreach ($rows as $r) {
      $ts = (int) $r->bucket;
      $out[$ts][$r->type] = [
        'total_calls'             => (int) $r->total_calls,
        'total_answered_calls'    => (int) $r->total_answered_calls,
        'total_no_answered_calls' => (int) $r->total_no_answered_calls,
        'sum_billsec'             => (int) $r->sum_billsec,
        'sum_duration'            => (int) $r->sum_duration,
      ];
    }
    return $out;
  }

  /**
   * Os 5 builders que envolvem um ramal de agente (todas as direções),
   * concatenando o `directionBuilders` já existente. Exclui abandonadas (sem ramal).
   *
   * @return array<int, \Illuminate\Database\Query\Builder>
   */
  private static function agentBuilders(array $options): array
  {
    return array_merge(
      self::directionBuilders('incoming', $options), // INCOMING + ANSWEREDINQUEUE
      self::directionBuilders('internal', $options), // INTERNALIN + INTERNALOUT
      self::directionBuilders('outgoing', $options)  // OUTGOING
    );
  }
```

- [ ] **Step 2: Validar sintaxe**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-api && php -l App/Model/AsteriskCdr/CallSummaryQuery.php`
Expected: `No syntax errors detected`.

(Validação funcional vem nas Tasks 2/3 via endpoint vivo — os builders já são exercitados em produção pelo `daySummary`; estes métodos só trocam a agregação.)

---

## Task 2: `callsToday` (Parte A) — lista de `cdr_recents` + merge dialer

**Files:**
- Modify: `ez-call-api/App/Controller/AgentPanelController.php` (método `callsToday`; imports; constante)

- [ ] **Step 1: Garantir imports + constante**

No topo da classe `AgentPanelController`, garantir os `use` (adicionar os que faltarem — `DB` e `Paginate` foram adicionados na Fase 2; `Carbon` já existe):

```php
use Illuminate\Database\Capsule\Manager as DB;
use App\Util\Paginate;
use App\Model\AsteriskCdr\CallSummaryQuery;
```

Adicionar a constante dentro da classe (perto do topo):

```php
  /** Teto de segurança da lista "Chamadas de hoje" do operador (1 ramal/dia). */
  private const TODAY_CALLS_CAP = 1000;
```

- [ ] **Step 2: Reescrever o corpo do `callsToday`**

Substituir todo o corpo do método `callsToday` por:

```php
  public function callsToday($request, $response, $args)
  {
    $session   = $request->getAttribute('session');
    $extension = $session['data']['extension'] ?? false;
    if (!$extension) {
      return $response->withJson(['message' => 'Sessão de agente inválida'], 401);
    }

    $page   = (int) $request->getParam('page', 1);
    $limit  = $this->paginationParam($request, 20);
    $origin = $request->getParam('origin', 'all'); // all | dialer | manual
    $today  = Carbon::now()->toDateString();

    // 1) Lista de hoje de cdr_recents (MySQL do Asterisk) via strategies homologadas.
    $calls = CallSummaryQuery::agentCallsList($extension, $today, self::TODAY_CALLS_CAP);

    // 2) Lookup do discador no MySQL LOCAL (ezcall). Servidores distintos → sem join
    //    SQL; correlaciona em PHP por uniqueid/linkedid.
    $uniqueids = [];
    $linkedids = [];
    foreach ($calls as $c) {
      if (!empty($c['uniqueid'])) $uniqueids[] = $c['uniqueid'];
      if (!empty($c['linkedid'])) $linkedids[] = $c['linkedid'];
    }
    $uniqueids = array_values(array_unique($uniqueids));
    $linkedids = array_values(array_unique($linkedids));

    $byUniqueid = [];
    $byLinkedid = [];
    if ($uniqueids || $linkedids) {
      $attempts = DB::connection('default')->table('dialer_campaign_call_attempts as a')
        ->leftJoin('dialer_campaigns as c', 'c.id', '=', 'a.campaign_id')
        ->leftJoin('dialer_campaign_leads as l', 'l.id', '=', 'a.lead_id')
        ->where(function ($q) use ($uniqueids, $linkedids) {
          if ($uniqueids) $q->whereIn('a.asterisk_uniqueid', $uniqueids);
          if ($linkedids) $q->orWhereIn('a.asterisk_linkedid', $linkedids);
        })
        ->orderBy('a.id') // ASC → o de maior id sobrescreve no mapa (mais recente vence)
        ->get([
          'a.id as attempt_id', 'a.asterisk_uniqueid', 'a.asterisk_linkedid',
          'a.disposition_id', 'a.status', 'c.name as campaign_name', 'l.name as lead_name',
        ]);
      foreach ($attempts as $a) {
        $info = [
          'attempt_id'       => (int) $a->attempt_id,
          'campaign_name'    => $a->campaign_name,
          'lead_name'        => $a->lead_name,
          'needs_tabulation' => is_null($a->disposition_id) && in_array($a->status, ['ANSWERED', 'FINISHED'], true),
        ];
        if (!empty($a->asterisk_uniqueid)) $byUniqueid[$a->asterisk_uniqueid] = $info;
        if (!empty($a->asterisk_linkedid)) $byLinkedid[$a->asterisk_linkedid] = $info;
      }
    }

    // 3) Merge + shape + filtro origin (em PHP; from_dialer é cross-server).
    $inTypes = ['INCOMING', 'ANSWEREDINQUEUE', 'INTERNALIN'];
    $items = [];
    foreach ($calls as $c) {
      $uid = $c['uniqueid'] ?? null;
      $lid = $c['linkedid'] ?? null;
      $match = ($uid !== null && isset($byUniqueid[$uid]))
        ? $byUniqueid[$uid]
        : (($lid !== null && isset($byLinkedid[$lid])) ? $byLinkedid[$lid] : null);
      $fromDialer = $match !== null;

      if ($origin === 'dialer' && !$fromDialer) continue;
      if ($origin === 'manual' && $fromDialer) continue;

      $fileId    = (string) ($uid ?: $lid);
      $direction = in_array($c['type'], $inTypes, true) ? 'in' : 'out';
      $items[] = [
        'id'                => $fileId,
        'type'              => $c['type'],
        'direction'         => $direction,
        'calldate'          => $c['calldate'],
        'peer_number'       => $c['dst'],
        'duration'          => (int) $c['duration'],
        'billsec'           => (int) $c['billsec'],
        'disposition'       => $c['disposition'],
        'from_dialer'       => $fromDialer,
        'campaign_name'     => $fromDialer ? $match['campaign_name'] : null,
        'lead_name'         => $fromDialer ? $match['lead_name'] : null,
        'attempt_id'        => $fromDialer ? $match['attempt_id'] : null,
        'needs_tabulation'  => $fromDialer ? $match['needs_tabulation'] : false,
        'recording_file_id' => $fileId,
      ];
    }

    // 4) Paginação em PHP.
    $total     = count($items);
    $slice     = array_slice($items, ($page - 1) * $limit, $limit);
    $paginator = new \Illuminate\Pagination\LengthAwarePaginator($slice, $total, $limit, $page);

    return $response->withJson(Paginate::shape($paginator));
  }
```

- [ ] **Step 3: Validar sintaxe + restart**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-api && php -l App/Controller/AgentPanelController.php && docker restart ez-call-api`
Expected: `No syntax errors detected` + container reinicia (~5s).

- [ ] **Step 4: Validar a lista de `cdr_recents` no MySQL do Asterisk (gate independente de auth)**

Descobrir um ramal com chamadas hoje e confirmar que `cdr_recents` tem dados:

```bash
docker exec ez-call-mysql sh -lc 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SELECT 1" 2>/dev/null' || echo "(ajustar host/credenciais do MySQL do Asterisk conforme .env-dev: ASTERISK_SERVER_DB_*)"
```

> Nota: `cdr_recents` vive no MySQL do Asterisk (`ASTERISK_SERVER_DB_HOST`), que pode ser um container/host diferente do `ez-call-mysql`. Rodar o SELECT de verificação no host correto (ver `.env-dev`). O gate funcional real do endpoint vem no Step 5 / Task 5 (via endpoint vivo).

- [ ] **Step 5 (se houver token de agente): validar o endpoint**

```bash
curl -s "http://localhost:88/ezcall/api/painel-agentes/calls/today?origin=all&limit=5" \
  -H "Authorization: Bearer <AGENT_TOKEN>" | head -c 1200
```
Expected: JSON `{data:[{id:"<uniqueid string>", type, direction, peer_number, from_dialer, ...}], pagination:{...}}`. Sem token, pular — validação visual na Task 5.

---

## Task 3: `getLastCalls` (Parte B) — buckets de `cdr_recents` + cache curto

**Files:**
- Modify: `ez-call-api/App/Controller/AgentPanelController.php` (método `getLastCalls`)

- [ ] **Step 1: Reescrever o corpo do `getLastCalls`**

Substituir todo o corpo do método `getLastCalls` por:

```php
  public function getLastCalls($request, $response, $args)
  {
    $session   = $request->getAttribute('session');
    $extension = $session['data']['extension'] ?? false;
    if (!$extension) {
      return $response->withJson([]);
    }

    $today    = Carbon::now()->toDateString();
    $keyCache = 'AgentPanel:last-calls:' . $extension . ':' . $today;

    $cached = $this->getCache($keyCache);
    if ($cached !== null && $cached !== false) {
      return $response->withJson($cached);
    }

    // Operador = dados FRESCOS: cdr_recents via as MESMAS strategies da lista
    // (callsToday), mantendo o shape [ts][type]{...} que o frontend já consome.
    // Cache curto (10s) — fresco sem martelar o MySQL remoto do Asterisk a cada
    // refresh de 30s do SWR. Cache exclusivo do operador (não compartilhado com admin).
    $dataValues = CallSummaryQuery::performanceBuckets($extension, $today);

    $this->setCache($keyCache, $dataValues, 10);
    return $response->withJson($dataValues);
  }
```

(`CallSummaryQuery` já importado na Task 2. Remove o uso de `DashboardReportService` e do `project_id` na chave do cache — `CallSummaryQuery` é por ramal.)

- [ ] **Step 2: Validar sintaxe + restart**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-api && php -l App/Controller/AgentPanelController.php && docker restart ez-call-api`
Expected: `No syntax errors detected` + restart.

- [ ] **Step 3 (se houver token): conferir que o shape NÃO mudou**

```bash
curl -s "http://localhost:88/ezcall/api/painel-agentes/last-calls/" \
  -H "Authorization: Bearer <AGENT_TOKEN>" | head -c 800
```
Expected: objeto aninhado `{ "<ts>": { "INCOMING": {total_calls, total_answered_calls, total_no_answered_calls, sum_billsec, sum_duration}, ... } }` (mesmo formato de antes; só os números podem diferir por ser fonte fresca). Vazio no dia sem chamadas → `[]`/`{}` (o frontend trata).

---

## Task 4: Frontend — `id` da chamada vira string

**Files:**
- Modify: `ez-call-frontend/src/types/dialer.ts`

- [ ] **Step 1: Trocar o tipo de `id`**

Em `src/types/dialer.ts`, na interface `OperatorTodayCall`, trocar:

```ts
  id: number;
```
por:
```ts
  id: string; // uniqueid do CDR (cdr_recents não tem PK numérica como call_processed)
```

- [ ] **Step 2: Validar tsc**

Run: `cd /Users/carlos/root/ezcall/versions/producao/v2/ez-call-frontend && npx tsc --noEmit`
Expected: 0 erros. (`OperatorTodayCallRow`/Dialog usam `key={c.id}` — string é válido; o adaptador de tabulação no dashboard usa `attempt_id`, inalterado.)

---

## Task 5: Validação integrada (ao vivo)

**Files:** nenhuma — validação.

- [ ] **Step 1: Coerência interna + frescor (painel do operador logado)**

Com um agente logado (login de operador; ou Playwright com credenciais de agente), em `http://localhost:88`:

1. Fazer/receber uma chamada de teste.
2. Em **segundos** (não 10 min), a chamada deve aparecer **na lista "Chamadas de hoje"** E ser contada no KPI **"Ligações hoje"** + no "Resumo do dia". Os dois devem **bater** (mesmo total).
3. O filtro Todas/Discador/Manuais e a tabulação inline (linha de discador pendente) continuam funcionando.
4. O "Resumo do dia" (gráfico por hora) e a "Jornada" (`callSecondsByHour`) renderizam normalmente (shape preservado).

- [ ] **Step 2: Paridade de classificação (dia fechado)**

Para um dia **fechado** (ex.: ontem), comparar o total/tipos do `performanceBuckets` (cdr_recents) com o `call_processed` do mesmo ramal/dia — devem bater (mesmas strategies). Divergência só esperada nos ~10 min mais recentes do dia corrente (onde `cdr_recents` tem MAIS chamadas — o ponto da feature).

---

## Self-review (preenchido)

- **Cobertura do spec:** Parte A (`callsToday` ← `agentCallsList` + merge dialer + paginação PHP) = Tasks 1-2 ✓ · Parte B (`getLastCalls` ← `performanceBuckets`, shape preservado, cache 10s) = Tasks 1+3 ✓ · `id`→string = Task 4 ✓ · coerência/paridade = Task 5 ✓ · admin intocado (nenhuma task toca `EntitySummaryService`/`DashboardReportService`/dashboards) ✓ · cache por contexto (chave `AgentPanel:last-calls:*` 10s, exclusiva do operador) ✓.
- **Placeholders:** nenhum — código completo. O Step 4 da Task 2 é uma verificação de ambiente (qual host MySQL), não um placeholder de código.
- **Consistência de tipos:** `agentBuilders`/`agentCallsList`/`performanceBuckets` usam `directionBuilders`/`union`/`boundedOptions`/`CONN` já existentes; `callsToday` consome `agentCallsList(...)→array<array>` com as chaves das strategies (`uniqueid/linkedid/type/calldate/dst/duration/billsec/disposition`); `getLastCalls` consome `performanceBuckets(...)→[ts][type]{5 campos}` idêntico ao shape antigo; shape de saída do `callsToday` casa com `OperatorTodayCall` (com `id:string`).

## Riscos / atenção

- **Permissão/host de `cdr_recents`:** a conexão `asterisk_db_server` precisa estar acessível (em prod é o servidor remoto do Asterisk). Se cair, o endpoint dá 500 — sem fallback nesta entrega (decisão do spec).
- **`GROUP BY` por alias vs expressão:** `performanceBuckets` repete a expressão do bucket no `GROUP BY` (não usa o alias) para evitar incompatibilidade com `ONLY_FULL_GROUP_BY` — espelha o padrão do `hourlyRows` existente.
- **Volume:** `agentCallsList` carrega tudo (teto `TODAY_CALLS_CAP=1000`) e pagina em PHP — necessário porque o filtro `origin` depende do merge cross-server. Volume de 1 ramal/dia é pequeno.
- **`id` = uniqueid:** se aparecerem 2 linhas com mesmo uniqueid (pernas distintas de tipos diferentes), o `key` do React pode colidir — improvável; revisar na validação (Task 5) e, se ocorrer, usar `uniqueid + ':' + type`.
- **Admin NÃO muda** — divergência operador (fresco) × admin (`call_processed`) é intencional.
