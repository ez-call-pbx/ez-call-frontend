# Spec — Modal de registros por tipo de chamada (resumo do ramal/operador)

**Data:** 2026-06-15
**Status:** Aprovado (design), pendente de implementação
**Escopo:** `ez-call-frontend` (maior parte) + `ez-call-api` (1 mudança mínima e retrocompatível)

## 1. Objetivo

Na tabela **"Por tipo de chamada"** dos resumos de **ramal** (`PbxRamaisResumo`) e **operador** (`CallCenterOperadoresResumo`), tornar as linhas (Recebidas / Originadas / Internas) clicáveis para abrir um **modal com os registros de chamada** daquele tipo, do **ramal** em questão, no **dia de hoje**.

São os mesmos registros (mesmo shape, mesmas colunas, áudio etc.) exibidos na página `call-records/`, porém recortados por **tipo + ramal + dia atual**.

## 2. Contexto técnico (já verificado no código)

- **Tabela "Por tipo de chamada"** existe (duplicada) em:
  - `src/views/PbxRamaisResumo.tsx` → `CallsByTypeTable({ extension })`, dado de `useExtensionSummaryOverview(extension)` → `data.calls.by_type.{incoming,outgoing,internal}`.
  - `src/views/CallCenterOperadoresResumo.tsx` → `CallsByTypeTable({ agentId })`, dado de `useAgentSummaryOverview(agentId)`. O ramal está em `data.agent.extension`.
- O número de cada linha vem do **`EntitySummaryService`** sobre `call_processed` (conn `data_reports`), com **lag ~10min** do tick.
- A página `call-records/` (`CallRecords{Incoming,Outgoing,Internal}.tsx`) consome `GET /call/reports/{incoming|outgoing|internal}/` que hoje lê **`cdr_logs`** (histórico longo) via `HistoricReportBuilderFactory`.
- O componente `src/modules/call-records/call-record-table.tsx` (`CallRecordTable`) é **autocontido**: props `{ records, isLoading, currentSort, onSort, variant }`. Reutilizável em modal sem refactor.
- As **definições de tipo coincidem** entre o resumo e o endpoint de call-records filtrado por ramal:
  - `incoming` = `INCOMING + ANSWEREDINQUEUE` — no UNION do `/call/reports/incoming/`, ao filtrar por `extension` as abandonadas (ramal NULL) se auto-excluem → sobra `INCOMING + ANSWEREDINQUEUE`.
  - `outgoing` = `OUTGOING`.
  - `internal` = `INTERNALIN + INTERNALOUT`.

## 3. Decisão de fonte de dados — `cdr_recents`

Em vez de `cdr_logs` (a página Chamadas), o modal usa **`cdr_recents`** (tabela quente que guarda **apenas o dia atual** — alinhada ao escopo "resumo do dia"):

- O model `App\Model\AsteriskCdr\CdrRecent` (tabela `cdr_recents`) **já existe** ("busca dados apenas do dia atual da consulta").
- O `App\Reports\RecentReportBuilderFactory` **já existe e não tem callsite em produção** — ponto de extensão pronto. As factories Historic/Recent compartilham toda a árvore de Builders/Strategies; **a SQL é idêntica, só muda o `FROM`** → o shape de registro é o mesmo → `CallRecordTable` funciona sem mudança.

**Vantagens:** ao vivo (sem o lag de ~10min do `call_processed`), tabela pequena/rápida, naturalmente escopada ao dia.

**Trade-off aceito:** o número da linha do resumo (de `call_processed`, com lag) pode divergir levemente da contagem do modal (de `cdr_recents`, ao vivo) — o modal tende a mostrar 1–2 chamadas mais recentes. Ambos são "hoje" e as definições de tipo coincidem.

> Ainda assim, o modal **passa filtro de data** (`start_date = end_date = hoje`) para garantir recorte por **dia-calendário**, independente de `cdr_recents` ser janela 24h-rolling ou calendário.

## 4. Mudança de backend (`ez-call-api`)

**Arquivo:** `App/Controller/ReportController.php` — único arquivo backend.

O `ReportController` tem **12 ocorrências** de `HistoricReportBuilderFactory::create(...)`, em **dois caminhos distintos**:

- **Caminho ao vivo (`getReport`) — 5 ocorrências** (é o que o modal usa, sem `?download`):
  - 1 no ramo simples `else` (`$filterBy` genérico — OUTGOING/INTERNAL).
  - 4 no ramo `INCOMING` que monta o UNION ALL: `incomingBuilder` + `ANSWEREDINQUEUE` + `ABANDONEDINQUEUE` + `ABANDONEDINIVR`.
- **Caminho de download XLSX (`getXBuilder` helpers) — 7 ocorrências:** usadas só quando `?download=true`. **Fora de escopo** (o modal nunca baixa; o link "Ver em Chamadas" leva à página completa, que é histórica por design). Ficam em `historic`.

Mudança (somente no caminho ao vivo):

```php
use App\Reports\RecentReportBuilderFactory; // novo import

// dentro de getReport, antes do branching INCOMING:
$source  = $request->getParam('source', 'historic');
$factory = $source === 'recent'
  ? RecentReportBuilderFactory::class
  : HistoricReportBuilderFactory::class;

// substituir as 5 ocorrências DENTRO de getReport (ramo INCOMING + else) de:
//   HistoricReportBuilderFactory::create(...)
// por:
//   $factory::create(...)
// As 7 do caminho de download (getXBuilder) NÃO mudam.
```

Ambas as factories expõem `public static function create(string $type, array $options = null, $fields = null)` — assinaturas idênticas.

**Retrocompatibilidade:** `source` ausente → `'historic'` → comportamento atual **inalterado** (página Chamadas e downloads XLSX byte-idênticos). Só o modal envia `?source=recent` (sem `download`).

**Limite consciente:** `?source=recent` + `?download=true` ainda baixaria de `cdr_logs` (caminho de download não parametrizado). Como o modal não baixa, é aceitável e está documentado — evita parametrizar 7 callsites sem consumidor.

**Sem rotas novas:** os handlers `incoming()/outgoing()/internal()` já delegam a `getReport`, que passa a honrar `?source` automaticamente. (Alternativa descartada: criar grupo `/call/recents/*` paralelo — mais superfície sem ganho.)

## 5. Interação (o que é clicável)

Na linha de cada tipo:

| Alvo do clique | Resultado |
|---|---|
| Linha (nome do tipo) / célula **Total** | modal com **todos** os registros do tipo, hoje (sem `disposition`) |
| Célula **Atendidas** | modal com `disposition=ANSWERED` |
| Célula **Não Atendidas** | modal com `disposition=NO ANSWER` (helper backend cobre BUSY/CONGESTION/FAILED) |
| Células **TMA / Falado / Esperando** | não dispara (são métricas) — `onClick` com `stopPropagation` |

Visual: `cursor-pointer` + hover (`hover:bg-secondary` do `DataTable.Row`) nas áreas clicáveis. Células de número clicáveis ganham `cursor-pointer` próprio e `stopPropagation` para não cair no handler da linha quando há recorte de desfecho.

## 6. Conteúdo do modal (escopo enxuto + link)

`Dialog` (largura `5xl`) contendo:

- **Título:** `{TipoLabel} · Ramal {extension} · Hoje ({dd/mm/aaaa})` + sufixo `· Atendidas` / `· Não atendidas` quando houver `disposition`.
- **`CallRecordTable`** com `variant` = `incoming|outgoing|internal` — read-only, com **ordenação** por coluna (estado local).
- **`Pagination`** — estado `page`/`sort` local ao modal.
- **Link "Ver em Chamadas"** → `/call-records/{tipo}?extension={ext}&start_date={hoje}&end_date={hoje}[&disposition={disp}]`. Abre a página completa (filtros avançados + download). A página usa `cdr_logs`, que para "hoje" contém os mesmos registros.

Fora do modal (YAGNI): filtros e download ficam só no link.

## 7. Componentes / arquivos

### Frontend (`ez-call-frontend`)

| Ação | Arquivo | Descrição |
|---|---|---|
| **Novo** | `src/modules/call-records/call-type-records-modal.tsx` | Modal. Props `{ open, onOpenChange, variant, extension, date, disposition? }`. Estado local `page`/`sort`. Reusa `CallRecordTable` + `Pagination` + link. |
| **Novo (hook)** | `src/hooks/use-call-type-records.ts` (ou exportado junto) | `useCallTypeRecords({ variant, extension, date, disposition, page, sort })` via **`useSWR`** (NÃO `useGenericData`, para não sincronizar URL). Key `null` quando fechado (não busca). Monta params: `source=recent`, `extension`, `start_date=end_date=date`, `disposition?`, `page`, `limit`, `sort_by`/`sort_order`. |
| **Editar (API)** | `src/lib/api/call-records.ts` | Permitir `source=recent` nos `list{Incoming,Outgoing,Internal}` (param novo ou métodos finos). Continua passando por `withPresentation`. |
| **Editar (view)** | `src/views/PbxRamaisResumo.tsx` | `CallsByTypeTable`: linha/células clicáveis + estado que abre o modal (variant, extension, disposition). |
| **Editar (view)** | `src/views/CallCenterOperadoresResumo.tsx` | Idem; ramal via `data.agent.extension`. |

> O `CallsByTypeTable` é quase idêntico nos 2 arquivos. Decisão: **manter as 2 cópias** e plugar ambas no **mesmo modal compartilhado** (a peça reutilizável nova é o modal, não a tabela). Extrair a tabela em componente comum fica como follow-up opcional (não bloqueia).

### Backend (`ez-call-api`)

| Ação | Arquivo | Descrição |
|---|---|---|
| **Editar** | `App/Controller/ReportController.php` | Seleção de factory por `?source` (ver §4). Default `historic`. |

## 8. Mapeamentos canônicos

- **Variant → endpoint:** `incoming` → `listIncoming`; `outgoing` → `listOutgoing`; `internal` → `listInternal`.
- **Variant → label PT:** `incoming`="Recebidas", `outgoing`="Originadas", `internal`="Internas" (reusar `BY_TYPE_LABEL` já existente nos views).
- **Disposition do clique:** Total/linha → ausente; Atendidas → `ANSWERED`; Não Atendidas → `NO ANSWER`.
- **Data de hoje:** string local `YYYY-MM-DD` (hora local de São Paulo; `calldate` do CDR é local). Reusar/replicar helper de data local já presente nos views (ex. `parseISODateLocal`/formatters), evitando `new Date("YYYY-MM-DD")` (UTC).

## 9. Edge cases / riscos

- **Ramal ausente** (operador sem `agent.extension`): linha não-clicável / modal não abre. Guard simples.
- **Dia sem registros do tipo:** `CallRecordTable` já trata `records.length === 0` com `EmptyState`.
- **Modo apresentação (`?mock=1`):** o handler de presentation de `/call/reports/*` já existe; validar no plano que ele casa com a query incluindo `source=recent` (o `withPresentation` recebe o `fullPath` com query). Se não casar, ajustar a key do handler. Não bloqueia o caminho real (dados reais).
- **`source=recent` no INCOMING (UNION):** garantir que **todas** as 6 ocorrências usem `$factory` (incomingBuilder + as 3-4 partes do union) — senão mistura `cdr_logs` com `cdr_recents` no mesmo UNION.
- **Verificação obrigatória:** `npx tsc --noEmit` limpo; validar ao vivo via Playwright (porta 88) nos 2 resumos (linha + Atendidas + Não atendidas), conferir link "Ver em Chamadas".

## 10. Fora de escopo

- Novas rotas backend (reuso `/call/reports/*` + `?source=recent`).
- Filtros/Download dentro do modal.
- Extração de `CallsByTypeTable` compartilhado (follow-up opcional).
