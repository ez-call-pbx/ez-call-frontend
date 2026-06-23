# Relatório Operacional do Call Center (Fase 2)

> **Status:** spec (2026-06-10). Fase 2 de 3 da feature de jornada. Consome a tabela
> `report_agent_journey` criada na Fase 1 (spec em `ez-call-report-generate/docs/superpowers/
> specs/2026-06-10-agent-journey-report-table-design.md`). É o relatório que o usuário pediu desde
> o início: jornada por agente (tempo logado / pausas / índices), **incluindo o agente logado-ocioso**.

## 1. Objetivo

Um relatório **Operacional** no módulo Call Center, centrado em **jornada/eventos** (não em chamadas) —
espelho invertido do Sintético. Lê `report_agent_journey` (jornada completa, todo agente logado) e faz
**LEFT JOIN** das chamadas (`report_synthetic_cc` TOTAL) apenas para os índices que cruzam tempo falado
(% Produtivo, TMO, TMA, Tempo Livre, % Logado).

## 2. Decisões (travadas no brainstorming anterior + Fase 2)

| Decisão | Valor |
|---|---|
| Exposição | **1 página** com seletor de modo (pill no ActionBar): **Por período** \| **Consolidado** (param `grain=daily\|consolidated`). |
| Colunas (9 de jornada) | Tempo Logado · Tempo Livre · Pausa Total · Pausa Produtiva · Pausa Improdutiva · % Ocupação Logado · % Ocupação Produtivo · TMA · TMO |
| Grão `consolidated` | 1 linha por agente no período (comparação). |
| Grão `daily` | 1 linha por agente/dia + 1 linha-**subtotal** consolidada por agente (conferência), agrupado por agente. |
| Fonte | `report_agent_journey` (base, jornada completa) **LEFT JOIN** `report_synthetic_cc` TOTAL (duration/call_total p/ índices). |
| Fórmulas dos índices | **idênticas ao Sintético** (mesma fonte de verdade; só a metade jornada vem da nova tabela). |
| Abrangência | mostra todos os agentes com jornada (inclui soft-deleted, p/ conferência histórica); filtro "só ativos" pode ser adicionado depois. |
| Permissão | área `reports` (grupo `/callcenter/reports`). |
| Download | XLSX via `?download=true` (cursor/ReportStream), espelha o Sintético. |

## 3. Backend (`ez-call-api`)

**Model** `App/Model/Report/CallCenter/AgentJourney.php` — espelha `Synthetic.php`: `extends AsteriskCdrModel`
(connection `data_reports`), `$table = 'report_agent_journey'`, `$fillable` = colunas da tabela.

**Rota** (no grupo existente `/callcenter/reports`, junto de analytic/synthetic):
```php
$reportsGroup->get('/operational/', [ReportOperationalController::class, 'index']);
```

**Controller** `ReportOperationalController::index` — lê a `AgentJourney` filtrada por range de `event_date`,
LEFT JOIN das chamadas agregadas por `(agent_id, dia)`. Uma única expressão de agregação, reusada nos 2 grãos
(consolidado = só o subtotal; daily = `UNION ALL` linhas-dia + subtotal, via `fromSub` p/ paginar — padrão do
projeto p/ unionAll).

**Subquery de chamadas** (agrega o synthetic por **ramal/dia** ANTES do join). Chaveada por
**`extension`** (não `agent_id`): o synthetic chaveia chamadas por ramal e a jornada guarda o `agent_id`
do EVENTO — num **ramal recriado** os dois divergem (evento=agente antigo, chamada=agente ativo; ex.: 7777
evento `agent_id=1`, chamada `agent_id=5`) e o join por `agent_id` perderia as chamadas. Por ramal reconcilia
(mesma escolha do Sintético; idêntico no caso estável):
```sql
SELECT extension, DATE(calldate) AS d, SUM(duration) AS duration, SUM(call_total) AS call_total
FROM report_synthetic_cc WHERE type='TOTAL' GROUP BY extension, DATE(calldate)
```

**As 9 colunas** (jornada vem de `j` = report_agent_journey; duration/call_total de `c` = subquery acima;
fórmulas idênticas ao Sintético):
```
login_time                   = SUM(j.login_time)
pause_time / _productive / _unproductive = SUM(j.pause_time*)
free_time                    = SUM(j.login_time) - GREATEST(SUM(IFNULL(c.duration,0)), SUM(j.pause_time_productive))
logged_occupation_logged     = ROUND(CASE WHEN SUM(j.login_time)=0 THEN 0 ELSE SUM(IFNULL(c.duration,0))*100.0/SUM(j.login_time) END,2)
logged_occupation_productive = ROUND(SUM(IFNULL(c.duration,0))*100.0/GREATEST(SUM(IFNULL(c.duration,0)), SUM(j.pause_time_productive)),2)
tma                          = CEILING(SUM(IFNULL(c.duration,0)) / NULLIF(SUM(IFNULL(c.call_total,0)),0))
tmo                          = ROUND((SUM(IFNULL(c.duration,0))*100.0/GREATEST(SUM(IFNULL(c.duration,0)),SUM(j.pause_time_productive)))/NULLIF(SUM(IFNULL(c.call_total,0)),0),2)
```
- Join: `c.agent_id = j.agent_id AND c.d = j.event_date`.
- `consolidated`: `GROUP BY j.agent_id`, `row_type='TOTAL'`, `event_date=NULL`.
- `daily`: ramo-dia `GROUP BY j.agent_id, j.event_date` (`row_type='DAY'`) **UNION ALL** ramo-subtotal
  (`GROUP BY j.agent_id`, `row_type='TOTAL'`); `fromSub($union,'op')` → ordena `extension ASC,
  (row_type='TOTAL') ASC, event_date ASC` → paginate.
- Login-only (sem chamada): `c.*` NULL → `IFNULL`/`NULLIF` resolvem (índices 0/NULL); jornada aparece igual.
- Helpers: `dateRangeParams`, `paginationParam`, `sortParams` (whitelist das 9 + extension/agent), `applyFilters`
  (`extension`, `search`/name), `Paginate::shape`, `buildCacheKey` (inclui `grain`). Download via trait
  `ReportStream` (`streamQueryResultsXlsx`, sem relações).

## 4. Frontend (`ez-call-frontend`)

| Ação | Arquivo | O quê |
|---|---|---|
| criar | `src/app/(protected)/call-center/reports/operational/page.tsx` | Renderiza `<CallCenterRelatorioOperacional />` (espelha `reports/pauses/page.tsx`). |
| criar | `src/views/CallCenterRelatorioOperacional.tsx` | PageHeader + ActionBar (DateRangePicker + **pill grain** + Baixar + Filtros) + tabela + Pagination. |
| criar | `src/modules/call-center/reports/cc-operational-table.tsx` | 9 colunas, super-header 2 faixas, faixa-grupo por agente + linha subtotal (`row_type==='TOTAL'` → `bg-muted/40 font-semibold border-t-2`); coluna **Data** só no grão `daily`. |
| modificar | `src/hooks/use-call-center.ts` | `useCcOperationalReport()` via `useGenericData`; `grain` em `hiddenFilterKeys`+`preservedOnClearKeys`. |
| modificar | `src/lib/api/call-center.ts` | `getOperationalReport(params)` → `/callcenter/reports/operational/?…`. |
| modificar | `src/types/reports.ts` | `interface CcOperationalRow` (row_type, extension, agent_name, event_date, 9 campos). |
| modificar | `src/config/nav.ts` + `src/components/SubNav.tsx` | Entrada "Operacional" (sidebar + sub-tabs CC). |
| modificar | `src/lib/presentation/handlers/reports.ts` + `factories/reports.ts` | Fixture do modo apresentação (respeita `grain`; emite `CcOperationalRow[]`). |

- **Seletor de modo:** pill `Tabs variant="pill"` no ActionBar (Por período / Consolidado). `grain` persistido
  via `usePreference`, preservado no "Limpar".
- **Formatação:** `sec2time` nos tempos; `%` nos índices; verde=produtiva / laranja=improdutiva (CHART_COLORS).
- **Download:** `handleDownload` monta `URLSearchParams(filters)+grain+download=true` → `window.open` (cookie).

## 5. Verificação

1. **Paridade com o Sintético:** no Consolidado, para agente COM chamadas e mapeamento estável, os 9 valores
   batem com o Sintético `mode=total` do mesmo agente/período (mesma fonte de jornada + mesmas fórmulas).
2. **Logado-ocioso aparece:** agente com jornada e 0 chamadas (ex.: 6666 em 06-06) aparece com tempos de
   jornada e índices 0/—.
3. **Daily:** linhas-dia somam no subtotal por agente; subtotal == consolidado do mesmo agente.
4. **Playwright:** nav "Operacional", toggle de modo troca grão, colunas, download.
5. **tsc limpo** (gate do frontend). PHP: `docker restart ez-call-api` após editar controller (gotcha do built-in server).

## 6. Não-objetivos

- Fase 3 (refatorar Sintético p/ ler `report_agent_journey` / corrigir omissão no próprio Sintético) — fora desta spec. **UPDATE 2026-06-10: o DRY da Fase 3 foi feito** (Sintético lê a jornada; byte-paridade) — ver `../../../ez-call-report-generate/docs/superpowers/specs/2026-06-10-agent-journey-report-table-design.md` §8. A correção da omissão no próprio Sintético NÃO foi feita (decisão do usuário; o Operacional cobre o logado-ocioso).
- Filtro "só ativos" (deleted_at) — fica como melhoria posterior; Fase 2 mostra todos os agentes com jornada.
- **Render NULL:** índices (% Produtivo/TMO/TMA/Tempo Livre/% Logado) podem vir NULL em dia login-only (÷0 via `NULLIF`/`GREATEST(0,0)`); tipo `CcOperationalRow` declara occupation/tma/tmo `number|null` e a tabela renderiza null→"—" (helpers `pct`/`dash`).
