# Timeline de auditoria do lead (admin) — Design

**Data:** 2026-06-08
**Status:** aprovado (design); aguarda spec review do usuário

**Goal:** No detalhe da campanha (admin), clicar num lead abre um SlideOver read-only com a **timeline de todas as tentativas** daquele lead — data/hora, status, número discado, agente/ramal e desfecho — para auditoria.

**Architecture:** 1 endpoint PHP read-only (admin) que lê `dialer_campaign_call_attempts` do lead (join agente + disposition) + 1 SlideOver no frontend que renderiza a timeline a partir de componentes **já existentes** (sem componente novo no catálogo). Tudo read-only.

**Tech Stack:** ez-call-api (PHP 7.4 Slim 4 + Eloquent), ez-call-frontend (Next.js 14 + SWR/useGenericData + Tailwind), componentes catalogados existentes (`Card`/`Badge`/`SlideOver`) + pill de disposition (`OUTCOME_META`).

---

## Contexto — o que JÁ existe (ancoragem)

- **Tabela de leads do admin já existe:** [`lead-table.tsx`](../../../src/modules/dialer/leads/lead-table.tsx) na aba "Leads" do detalhe da campanha, alimentada por `useDialerLeads` (`GET /dialer/campaigns/{id}/leads`). As linhas **NÃO são clicáveis hoje** — basta adicionar o gatilho.
- **`dialer_campaign_call_attempts` tem todas as colunas necessárias** (migration `0001-dialer-campaign-schema.sql:426-482` + `0010` adicionou `recycle_id`): `id, lead_id, phone_id, phone, phone_normalized, agent_id, extension, status, started_at, ringing_at, answered_at, bridged_at, ended_at, ring_seconds, talk_seconds, total_seconds, hangup_cause, failure_reason, disposition_id, recycle_id`. Índice `(lead_id, created_at)` já existe.
- **`failure_reason` agora carrega `AGENT_NO_ANSWER`** (carimbo feito em 2026-06-08, `CallTracker`, directExtension-only) — é o que torna a linha "agente não atendeu" distinguível do "número não atendeu".
- **Não há componente Timeline catalogado** → seguindo a regra do usuário ("usar só componentes existentes"), a timeline é um **componente LOCAL do módulo** (em `dialer/campaign-detail/`, como os componentes do painel do operador em `src/modules/operator/`) — **sem** Storybook/`ds:update`/catálogo.

---

## Backend — endpoint read-only (admin)

**Rota (SEM barra final, sob `PermissionMiddleware`):**
```
GET /dialer/campaigns/{id}/leads/{lead_id}/attempts
```
Adicionada em `App/Config/routes.php` no grupo `/dialer` existente (admin). Método novo `attempts()` em `DialerCampaignLeadController`.

**Query:** attempts do lead, **ordem cronológica ascendente**, com agente + disposition resolvidos. **Sem paginação** — o conjunto por-lead é pequeno e limitado (`max_attempts_per_phone × telefones × reciclagens`).
```php
$rows = DialerCampaignCallAttempt::where('campaign_id', $campaignId)
    ->where('lead_id', $leadId)
    ->with(['agent:id,name,extension', 'disposition'])
    ->orderBy('started_at', 'asc')
    ->orderBy('id', 'asc') // desempate determinístico p/ attempts no mesmo instante
    ->get();
```
Validação: 404 se o lead não pertence à campanha (`DialerCampaignLead::where('id',$leadId)->where('campaign_id',$campaignId)->firstOrFail()`-style guard).

**Relações novas no model `DialerCampaignCallAttempt`** (mesma conexão `ezcall`; FK lógica, sem constraint física):
```php
public function agent()       { return $this->belongsTo(\App\Model\EzCall\Agent::class, 'agent_id'); }
public function disposition() { return $this->belongsTo(DialerCampaignDisposition::class, 'disposition_id'); }
```

**Shape da resposta** (array plano, ordem asc — o frontend agrupa por `recycle_id`):
```json
[
  {
    "id": 12,
    "recycle_id": null,
    "status": "NO_ANSWER",
    "failure_reason": "AGENT_NO_ANSWER",
    "phone": "34991922846",
    "phone_normalized": "34991922846",
    "agent_id": null,
    "extension": "6666",
    "agent_name": null,
    "started_at": "2026-06-08 13:02:55.000",
    "answered_at": null,
    "ended_at": "2026-06-08 13:03:25.000",
    "talk_seconds": 0,
    "total_seconds": 30,
    "hangup_cause": null,
    "disposition": null
  },
  {
    "id": 30,
    "recycle_id": 2,
    "status": "FINISHED",
    "failure_reason": null,
    "phone": "34991922846",
    "agent_id": 2,
    "extension": "6666",
    "agent_name": "Carlos",
    "started_at": "2026-06-08 14:30:00.000",
    "answered_at": "2026-06-08 14:30:11.000",
    "ended_at": "2026-06-08 14:31:34.000",
    "talk_seconds": 83,
    "total_seconds": 94,
    "hangup_cause": "NORMAL_CLEARING",
    "disposition": { "id": 5, "name": "Sem interesse", "is_success": 0, "is_final": 1, "requires_callback": 0, "blocks_lead": 1, "blocks_phone": 0 }
  }
]
```
`agent_name` = `agent?.name` (resolvido do join; `null` quando `agent_id` é null — caso agente-não-atendeu). O `disposition` traz as flags p/ o frontend derivar o pill via `flagsToOutcome`/`OUTCOME_META`.

---

## Frontend — SlideOver + timeline local

**1. Linha clicável** — em [`lead-table.tsx`](../../../src/modules/dialer/leads/lead-table.tsx): `DataTable.Row` ganha `onClick` (e cursor/hover) que seta o `leadId` selecionado e abre o SlideOver. (Linhas já mostram nome/doc/status/telefones/tentativas — nada muda na tabela além do clique.)

**2. Novo tipo** em [`types/dialer.ts`](../../../src/types/dialer.ts):
```ts
export interface DialerLeadAttempt {
  id: number;
  recycle_id: number | null;
  status: string;                 // ORIGINATED|RINGING|ANSWERED|FINISHED|NO_ANSWER|BUSY|...
  failure_reason: string | null;  // AGENT_NO_ANSWER | ABANDONED_IN_QUEUE | ...
  phone: string;
  phone_normalized: string;
  agent_id: number | null;
  extension: string | null;
  agent_name: string | null;
  started_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
  talk_seconds: number;
  total_seconds: number;
  hangup_cause: string | null;
  disposition: Disposition | null; // reusa o tipo Disposition existente (id/name/flags)
}
```

**3. Hook novo** `src/hooks/use-dialer-lead-attempts.ts` — SWR simples (não-paginado), chave `dialer-lead-attempts/{campaignId}/{leadId}`, só dispara quando o SlideOver abre (key condicional). Retorna `{ attempts, isLoading, error }`.

**4. SlideOver local** `src/modules/dialer/campaign-detail/lead-timeline-sheet.tsx`:
- Usa o `SlideOver` catalogado (`{isOpen,onClose,title,subtitle,width}`).
- **Header compacto do lead:** nome · documento · status (badge) · nº de tentativas · telefone principal. (Dados já vêm da linha clicada — passa o `lead` como prop; sem fetch extra do lead.)
- **Timeline:** lista vertical agrupada por **rodada** (`recycle_id` null = "Rodada original"; `N` = "Reciclagem #N"), cada grupo com um cabeçalho e suas tentativas em ordem asc.

**5. Componente de linha** (local, no mesmo arquivo ou irmão `lead-timeline-item.tsx`) — composto de primitivos existentes:
- `[data/hora]` (`started_at` formatado dd/MM HH:mm) ·
- `[Badge de status]` (mapa status→cor reusando a paleta semântica: ANSWERED/FINISHED=verde, NO_ANSWER/BUSY/CONGESTION/FAILED=laranja/attention, ORIGINATED/RINGING=neutro) ·
- **número discado** (`phone`) ·
- **agente:** `agent_name (extension)` se atendeu; senão `ramal {extension}` ·
- **desfecho:**
  - se `disposition` → pill colorido via `flagsToOutcome(disposition)`→`OUTCOME_META[...].pillClass/label` (mesmo do painel admin) ;
  - senão se `failure_reason === "AGENT_NO_ANSWER"` → "agente não atendeu" ;
  - senão o `failure_reason`/`status` cru legível ;
- **duração:** `talk_seconds` se atendeu (fala), senão `total_seconds` (toque).

### Mockup
```
┌─ Histórico do lead ───────────────────────────── ✕ ┐
│ João da Silva · 123.456.789-00                       │
│ INVALID · 4 tentativas · (34) 99192-2846             │
├──────────────────────────────────────────────────────┤
│  ● Rodada original                                    │
│  ├─ 08/06 13:02  [NO_ANSWER]  (34) 99192-2846         │
│  │    ramal 6666 · agente não atendeu · 30s           │
│  ├─ 08/06 13:04  [NO_ANSWER]  (34) 99192-2846         │
│  │    ramal 6666 · agente não atendeu · 30s           │
│  └─ 08/06 13:06  [NO_ANSWER]  (34) 99192-2846         │
│       ramal 6666 · agente não atendeu · 30s           │
│                                                       │
│  ● Reciclagem #2                                      │
│  └─ 08/06 14:30  [FINISHED]   (34) 99192-2846         │
│       Carlos (6666) · ◍ Sem interesse · fala 1m23s    │
└──────────────────────────────────────────────────────┘
```

---

## Decisões (e por quê)

| Decisão | Escolha | Motivo |
|---|---|---|
| Onde | Admin / detalhe da campanha | escolhido pelo usuário — lugar de auditoria |
| Ordem | **cronológica asc** | lê-se a "jornada" do lead de cima p/ baixo |
| Apresentação | **SlideOver** | consistente com o painel do operador |
| Paginação | **não** | conjunto por-lead é pequeno e limitado |
| Componente | **local ao módulo** (sem catálogo) | regra "usar só componentes existentes"; evita Storybook/`ds:update` |
| Ações | **read-only** | é auditoria; tabular é fluxo do operador |
| Agrupamento | por `recycle_id` | separa rodada original das reciclagens |
| Resolução de agente | `agent_id`→nome (join); senão `extension` | atendido = dono congelado; não-atendido = ramal que tocou (honesto vs reatribuição) |

## Fora de escopo (evoluções futuras)
- Mostrar os **field_values** que o agente preencheu na tabulação (expandir por linha).
- Mesma timeline no **painel do operador** (escopada por `agent_id`).
- Resolver `extension`→nome do agente "best-effort" para não-atendidas (impreciso por reatribuição de ramal) — v1 mostra o ramal.

## Testes
- **PHP (smoke):** `php -l`; GET attempts de um lead com tentativas → 200 + array ordenado asc; lead inexistente/de outra campanha → 404; lead sem tentativas → `[]`.
- **Frontend:** `tsc` + `eslint` limpos; verificação visual do SlideOver (estados: carregando, vazio, com rodada original + reciclagem, atendida c/ disposition, não-atendida c/ AGENT_NO_ANSWER).

## Arquivos
**Criar:** `src/hooks/use-dialer-lead-attempts.ts`, `src/modules/dialer/campaign-detail/lead-timeline-sheet.tsx` (+ item local).
**Modificar:** `src/modules/dialer/leads/lead-table.tsx` (linha clicável + estado do SlideOver), `src/types/dialer.ts` (`DialerLeadAttempt`), `src/lib/api/dialer.ts` (método `getLeadAttempts`), `App/Controller/DialerCampaignLeadController.php` (`attempts()`), `App/Config/routes.php` (rota), `App/Model/Dialer/DialerCampaignCallAttempt.php` (relações `agent()`/`disposition()`).
