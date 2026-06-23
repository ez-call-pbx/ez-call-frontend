# Painel do operador — "Minhas chamadas" do discador + tabulação

> **Data:** 2026-06-05 (atualizado 2026-06-06) · **Status:** implementado; homologação em curso.
> **Serviços:** `ez-call-api` (PHP) + `ez-call-frontend` (Next.js) + `ez-call-dialer` (Node — carimbo de `agent_id` no atendimento, ver §3).
> **Relacionado:** [`ez-call-dialer/docs/LEAD_LIFECYCLE_GAPS.md`](../../../../ez-call-dialer/docs/LEAD_LIFECYCLE_GAPS.md) (gaps A/B + agent_id-NULL), `docs/COMPONENT_GUIDELINES.md`, `docs/DIALER_UI.md`.

## 1. Objetivo e motivação

Dar ao operador, no painel dele, **visibilidade e controle das chamadas do discador que estão com ele** — em especial as **sem tabulação**, que são as que o mantêm travado (DND + QueuePause `DIALER-TABULATION`) e **impedem novas chamadas**. Ao tabular pelo painel, o backend destrava o agente — o que torna o ciclo **visível e validável** (base para tratar os gaps A/B do ciclo de vida do lead numa próxima linha de trabalho).

Princípio: **reusar 100% componentes catalogados** (`@/components/*`, `@/components/Form`), seguindo `COMPONENT_GUIDELINES.md`/`DIALER_UI.md`. Nada de UI nova "do zero".

## 2. Escopo

**Inclui (esta feature):**
1. Backend: endpoint de listagem das chamadas do agente logado + alinhamento do gate de tabulação para casar por `extension`.
2. Frontend: `SlideOver` (montagem estática/hardcoded por enquanto) com a listagem.
3. Frontend: modal de tabulação dinâmico (campos mapeados do projeto), **só para itens não tabulados**.

**Não inclui (YAGNI / próximas linhas):**
- Seção "Agendadas" (callbacks) — apenas placeholder visual.
- Auto-abrir o modal via WebSocket `dialer-call` (push ao atender) — depois.
- Fixes dos gaps A (attempt órfão) e B (reconciler na tabulação) — rastreados no doc de gaps.
- ~~Popular `agent_id` no discador + backfill — hardening posterior~~ → **FEITO (2026-06-06, ver §3)**: o discador carimba `agent_id` no atendimento e a relação chamada↔agente passou a ser por `agent_id` (não mais `extension`).
- UI de ordenação/filtro avançado.

## 3. Decisão central: relação por `agent_id` carimbado no atendimento (2026-06-06)

> **Esta é a decisão FINAL e substitui a abordagem inicial por `extension`.** As menções a "`extension`" em §2/§4/§7 abaixo descrevem o **stopgap** da 1ª versão — a implementação entregue usa `agent_id` conforme esta seção.

**Premissa:** `extension` é vínculo de **sessão** (o ramal pode ser reatribuído entre agentes ao longo do tempo). Listar/gatear por `extension` **vaza** chamadas entre agentes (o novo dono do ramal veria as chamadas antigas do anterior). O dono **permanente** de um attempt é o **`agent_id`**.

Como o discador deixava `dialer_campaign_call_attempts.agent_id = NULL`, a 1ª versão usou `extension` (stopgap). A versão final **carimba `agent_id` no momento do atendimento** e relaciona por ele:

- **Discador (`DialerService._handleAnswered`)** — ao atender (Automático via `BridgeEnter`, Preditivo via `AgentConnect`; URA não passa, sem agente), resolve o ramal que atendeu → agente: **Redis `app:Agent:active:<ext>` (campo `.id`; populado pelo `ez-call-cache-generate`, TTL -1), com fallback `SELECT id FROM agents WHERE extension=:ext AND deleted_at IS NULL`** → `CampaignCallAttempt.update({ agent_id })`. Resolver **no atendimento** captura o vínculo daquele instante; gravar no attempt **congela** a posse → imune à reatribuição futura do ramal.
- **PHP (`DialerTabulationController`)** — `my-calls`, `pending`, gate de `show`/`save` e a contagem `pending_remaining` (unlock condicional) **todos por `agent_id`** (`$auth['agent_id']`). Os audit-writes (attendance/history/callback) já gravavam o `agent_id` da sessão.
- **Backfill** one-shot dos attempts antigos: `agent_id` a partir do `extension` atual via `JOIN agents` (fiel enquanto o ramal não foi reatribuído — ok para o dado existente).
- **Robustez:** carimbo co-locado com a trava do agente (mesma confiabilidade). Escolha = **opção (a) pura** (sem fallback por `extension` na listagem); se o carimbo faltar, o attempt fica invisível ao agente (edge raro).

## 4. Backend (`ez-call-api` — `DialerTabulationController`, mantendo padrão)

### 4.1. Novo endpoint — listar chamadas do agente
`GET /painel-agentes/dialer/my-calls` (registrar no grupo `/painel-agentes` em `App/Config/routes.php`, junto das demais rotas `dialer/*`; middleware `AgentAuthMiddleware`).

- **Escopo:** `WHERE extension = :ext` (`$auth['extension']`).
- **Filtro de status:** `status IN ('ANSWERED','FINISHED')` (chamadas que o agente atendeu — as candidatas a tabulação e o histórico recente).
- **Joins:** campanha (`dialer_campaigns.name`), lead (`dialer_campaign_leads.name`, `external_reference`).
- **Derivado:** `needs_tabulation = (disposition_id IS NULL)`.
- **Ordenação:** `needs_tabulation DESC, answered_at DESC` (pendentes fixadas no topo).
- **Paginação:** `?page=&limit=` (default 1/20) via `Paginate::shape()` (padrão do projeto). Query params **snake_case**.
- **Badge:** incluir `pending_count` (total de `needs_tabulation=true` do agente, ignorando paginação) no envelope, para o contador sem varrer páginas.

**Resposta** (`Paginate::shape` + `pending_count`):
```json
{
  "data": [
    { "attempt_id": 9, "campaign_id": 1, "campaign_name": "Teste auto",
      "lead_id": 7, "lead_name": "Fulano", "phone": "34991922846",
      "status": "FINISHED", "answered_at": "2026-06-05 12:26:27", "talk_seconds": 4,
      "needs_tabulation": true, "disposition_id": null, "disposition_name": null }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 9, "totalPages": 1, "hasNext": false, "hasPrev": false },
  "pending_count": 1
}
```

### 4.2. Alinhar o gate de tabulação para `extension`
Trocar a comparação `(int)$attempt->agent_id !== (int)$auth['agent_id']` por `(string)$attempt->extension !== (string)$auth['extension']` em:
- `show()` (≈ l.65) — montar o formulário.
- `save()` (≈ l.150) — submeter a tabulação.
- `pending()` (≈ l.315) — `->where('agent_id', …)` → `->where('extension', $auth['extension'])`.

Segurança preservada (extension é 1:1 por agente). As linhas de auditoria (`dialer_campaign_attendances`/`disposition_history`) continuam gravando `agent_id => $auth['agent_id']` (correto, pois é a sessão).

> Endpoints **reusados sem mudança**: `GET …/attempts/{id}/tabulation` (form: `attempt`+`lead`+`fields`+`dispositions`) e `POST …/attempts/{id}/tabulation` (aplica disposition + destrava DND/pausa).

## 5. Frontend (`ez-call-frontend` — lado do operador)

### 5.1. Data layer
- Hook `useMyDialerCalls({ page })` em `src/hooks/use-operator.ts` (ou novo `use-dialer-calls.ts`): `useGenericData` + `swrFetcher('/painel-agentes/dialer/my-calls?page=&limit=')` (dual-token: `/painel-agentes/*` usa o agent token automaticamente). `refreshInterval` ~20s. Expõe `data`, `pagination`, `pending_count`, `mutate`.
- Hook `useTabulationForm(attemptId)`: SWR `GET …/attempts/{id}/tabulation` (carrega sob demanda quando o modal abre).

### 5.2. Componentes (todos catalogados)
- **Trigger:** `Button` fixo no header do `operator-dashboard.tsx` com `Badge` de `pending_count`. Estado `open` local (montagem estática por enquanto).
- **`OperatorCallsSlideOver`** (`src/modules/operator/operator-calls-slideover.tsx`): `@/components/SlideOver` (`width="lg"`, `title="Minhas chamadas"`). Conteúdo em duas linhas 50/50 (flex-col, cada metade `flex-1 overflow-y-auto`):
  - **Topo — lista:** itens `needs_tabulation` **fixados no topo**, em destaque (`Badge` "Sem tabulação" + nota "bloqueia novas chamadas"), **clicáveis** → abrem o modal. Abaixo, o histórico (`needs_tabulation=false`) **read-only**: `lead_name`, `phone`, `Badge` de `status` e `disposition_name`. `Pagination` no rodapé. Linhas via `Card`/linha simples (não precisa `DataTable`, mas pode usar se preferir o histórico tabular). `Skeleton` no loading; empty state quando vazio.
  - **Baixo — "Agendadas":** empty state "em breve" (placeholder; sem fetch).
- **`TabulationModal`** (`src/modules/operator/tabulation-modal.tsx`): `@/components/Dialog`, renderizado **dentro** do `SlideOver` (portal-registry do SlideOver — evita roubo de foco do FocusScope). Cabeçalho com lead/telefone/campanha/`answered_at`/tempo. Corpo:
  - **Disposição:** `Select` (de `dispositions`) — obrigatório.
  - **Campos mapeados:** renderização dinâmica (igual padrão `modules/dialer/campaign-detail/field-form.tsx`), só os `is_visible_to_agent`; `is_editable_by_agent=false` → read-only; `is_required_on_tabulation` → obrigatório.
  - **`callback_at`** (`DatePicker`) e **`notes`** (`Textarea`) — `callback_at` aparece quando a disposição escolhida tem `requires_callback`.

### 5.3. Mapa `field_type` → componente do `@/components/Form`
| `field_type` | Componente |
|---|---|
| `TEXT` | `Input` |
| `TEXTAREA` | `Textarea` |
| `NUMBER` | `NumberInput` (Zod `z.coerce.number()` — guarda string no RHF) |
| `DATE` | `DatePicker` (modo `editable`) |
| `DATETIME` | `DatePicker` `editable` + `TimePicker` |
| `BOOLEAN` | `Switch` |
| `EMAIL` | `Input` (`type="email"`) |
| `DOCUMENT` | `MaskedInput` (máscara CPF/CNPJ) |
| `SELECT` | `Select` (`options` do field) |

`Form` com `schema` Zod montado dinamicamente (obrigatórios = `is_required_on_tabulation`); demais validações ficam no servidor (422 → erros inline).

### 5.4. Fluxo
Abrir SlideOver → `useMyDialerCalls` carrega → pendentes no topo → clicar numa pendente → `TabulationModal` carrega o form (`show`) → tabular → `POST save` → **200**: `toast` sucesso, fecha modal, `mutate()` (pendentes caem, agente destravado pelo backend); **422**: erros inline. Itens já tabulados não abrem modal (read-only).

## 6. Erros / estados de borda
- Lista vazia / sem pendentes → empty states amigáveis (sem "erro").
- Loading → `Skeleton`.
- Race "já tabulado" (dois cliques / outra aba) → backend 422 → `toast` + `mutate()`.
- 401/403 → tratados pelo fluxo de auth do agente (dual-token); SlideOver não redireciona de rota pública.

## 7. Riscos / pontos de atenção
- **`agent_id`-NULL (hardening futuro):** alinhar por `extension` resolve agora; popular `agent_id` no discador + backfill fica registrado no doc de gaps. Limitação aceita: se um ramal for reatribuído entre agentes, o histórico por `extension` pode misturar — irrelevante para "pendências que me bloqueiam agora".
- **Tabular destrava o agente** (`delDnd`+`queueUnpause`): em homologação, isso muda o estado real do 6666 — esperado (é o objetivo de "visualizar o comportamento correto").
- **Preditivo:** `extension` no attempt só é preenchido no `ANSWERED` — como a lista filtra `ANSWERED/FINISHED`, os itens relevantes já têm `extension`. OK.

## 8. Testes
- **Backend (smoke, agent token 6666/123123):** `my-calls` → 200 + shape + `pending_count`; `show` → 200 com `fields`/`dispositions`; `save` → 200 (destrava) e 422 (campo obrigatório / já tabulado).
- **Frontend:** `tsc` + `eslint` limpos; validação manual no painel (6666); Playwright opcional do fluxo listar → tabular → pendência some.
- Homologação ao vivo conduzida pelo usuário.

## 9. Sequência de implementação (para o plano)
1. Backend: `my-calls` + alinhar gate (`show`/`save`/`pending`) para `extension`. Smoke.
2. Frontend: hook + `SlideOver` com a listagem (read-only) + trigger no dashboard. Validar lista.
3. Frontend: `TabulationModal` dinâmico + submit + refresh. Validar tabulação ponta a ponta.
