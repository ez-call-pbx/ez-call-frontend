# Lead 360 — Sheet de detalhe do lead (Histórico + Dados) — Design

**Data:** 2026-06-08
**Status:** aprovado (decisões travadas); aguarda spec review do usuário

**Goal:** No detalhe da campanha (admin), a linha do lead deixa de abrir direto a timeline; passa a ter um **menu "⋮"** com 2 opções — **Histórico** e **Dados** — que abrem um **SlideOver único com abas** (Lead 360). "Histórico" = a timeline de tentativas (já existe). "Dados" = os dados capturados do lead (identificação + campos da campanha com origem + última tabulação), read-only.

**Architecture:** Refatora o atual `LeadTimelineSheet` num **`LeadDetailSheet`** (SlideOver + header do lead + `Tabs` Histórico/Dados + `initialTab`). A aba Histórico reusa o render da timeline; a aba Dados consome 1 endpoint admin novo (`GET …/leads/{lead_id}`) que expõe lead + phones + field_values(JOIN fields) + disposition. Tudo read-only.

**Tech Stack:** ez-call-api (PHP 7.4 Slim 4 + Eloquent), ez-call-frontend (Next 16 + SWR + Tailwind). Componentes catalogados: `SlideOver`, `Tabs` (variant underline), `RowActionsMenu`, `Badge`/`Card`. Reusa `attemptStatusMeta`/`flagsToOutcome`/`OUTCOME_META`.

---

## Decisões (travadas com o usuário)
1. **Sheet único com abas** (não 2 sheets). A "⋮" da linha **substitui o click** atual.
2. **"Dados" completo:** identificação + campos da campanha + última tabulação.
3. **Mostrar TODOS os campos** (inclusive `is_visible_to_agent=0`), **sinalizando** os ocultos ao agente.

## Contexto — o que já existe (confirmado no schema)
- **`dialer_campaign_field_values`** (por **lead**, snapshot): `value_text/number/date/datetime/boolean` + **`source`** (`IMPORT`|`MANUAL`) + `field_id`, `lead_id`.
- **`dialer_campaign_fields`**: `field_label`, `field_type` (TEXT/NUMBER/DATE/DATETIME/BOOLEAN/SELECT…), `options` (json p/ select), `is_visible_to_agent`, `is_editable_by_agent`, `field_order`, `status`.
- **Não há** endpoint de lead-detail (`DialerCampaignLeadController` só tem `index`/`create`/`attempts`) → criar.
- A timeline (`LeadTimelineSheet` + `useDialerLeadAttempts` + `GET …/leads/{lead_id}/attempts`) já existe e vira a aba **Histórico**.

---

## Backend — endpoint read-only de dados do lead

**Rota (SEM barra final, sob `PermissionMiddleware('dialer')`):**
```
GET /dialer/campaigns/{id}/leads/{lead_id}
```
Método novo `show()` em `DialerCampaignLeadController` (404 se o lead não pertence à campanha).

**Resposta:**
```json
{
  "lead": { "id", "name", "document", "email", "external_reference", "status", "attempts_count", "created_at" },
  "phones": [ { "id", "phone", "phone_normalized", "status", "priority_order" } ],
  "fields": [
    {
      "field_id": 7, "label": "Interesse", "type": "SELECT",
      "value": "Alto",            // já resolvido p/ exibição (boolean→Sim/Não; select→label via options)
      "source": "MANUAL",         // IMPORT | MANUAL | null (sem valor)
      "is_visible_to_agent": true,
      "order": 1
    }
  ],
  "disposition": { "id": 5, "name": "Sem interesse", "is_success": false, "is_final": true, "requires_callback": false, "blocks_lead": true, "blocks_phone": false } | null,
  "last_tabulation": { "agent_name": "Carlos", "at": "2026-06-08 14:52:48.000" } | null
}
```
Regras:
- **`fields`:** TODOS os campos ACTIVE da campanha (`dialer_campaign_fields` ORDER BY `field_order`) LEFT JOIN `field_values` do lead. Campo sem valor → `value:""`, `source:null`. **Inclui** os `is_visible_to_agent=0` (decisão 3) — o flag vai no payload p/ o front sinalizar.
- **Resolução do `value` por `field_type`** (no PHP, p/ o front não precisar dos 5 `value_*`): TEXT→`value_text`; NUMBER→`value_number`; DATE→`value_date`; DATETIME→`value_datetime`; BOOLEAN→`value_boolean?Sim:Não`; SELECT→label de `options` casando `value_text` (fallback `value_text`).
- **`disposition`:** do `lead.current_disposition_id` (belongsTo) com as flags (p/ o pill).
- **`last_tabulation`:** do attempt mais recente com `disposition_id` (FINISHED): `agent.name` + `ended_at`. Null se nunca tabulado.
- **Relação nova no model `DialerCampaignLead`:** `fieldValues()` hasMany; reuso `disposition()` (belongsTo via `current_disposition_id`) — adicionar se não existir.

---

## Frontend

### Componentes
- **`campaign-detail/lead-detail-sheet.tsx`** (NOVO) — `LeadDetailSheet({ campaignId, lead, isOpen, onClose, initialTab })`. SlideOver (`width="lg"`) + **header do lead** (nome/doc/status — reaproveita o header atual) + `Tabs variant="underline"` com `value`=`initialTab` controlado: **"Histórico"** e **"Dados"**.
- **Refatorar `lead-timeline-sheet.tsx`** → extrair o corpo (grupos + `TimelineItem` + `useDialerLeadAttempts`) num **`LeadHistoryTab({ campaignId, leadId })`** (sem o SlideOver). O `LeadDetailSheet` renderiza `<LeadHistoryTab>` na aba Histórico. (O `LeadTimelineSheet` é removido — só `tab-leads` o usava.)
- **`campaign-detail/lead-data-tab.tsx`** (NOVO) — `LeadDataTab({ campaignId, leadId })`: consome `useDialerLeadData`; renderiza 3 seções:
  1. **Identificação** — nome · documento · email · referência (cards/linhas simples; "—" p/ vazio).
  2. **Campos da campanha** — lista: `label` + valor (por tipo) + **badge de origem** (🔵 "Importado" / 🟢 "Preenchido pelo agente" / sem badge se vazio) + **badge "Oculto ao agente"** quando `is_visible_to_agent=false` (decisão 3 — sinalização). Ordenado por `order`.
  3. **Última tabulação** — pill do disposition (via `flagsToOutcome`+`OUTCOME_META`) + "por {agent_name} em {data}". Oculta a seção se `disposition` null.

### Hook + tipo
- **`hooks/use-dialer-lead-data.ts`** (NOVO) — `useDialerLeadData(campaignId, leadId, enabled)`: `useSWR` (key condicional, só busca quando a aba Dados abre) sobre `GET …/leads/{leadId}`.
- **`types/dialer.ts`** — `DialerLeadData` + `DialerLeadField` (`{ field_id, label, type, value, source, is_visible_to_agent, order }`).
- **`lib/api/dialer.ts`** — `getLeadData(campaignId, leadId)` (espelha `getLeadAttempts`, sem barra).

### Linha clicável → menu "⋮"
- **`leads/lead-table.tsx`:** remover `onRowClick`; adicionar uma **célula de ação** com `RowActionsMenu` (catalogado) `actions=[{icon:<History/>, label:"Histórico", onClick:()=>onView(lead,"history")}, {icon:<FileText/>, label:"Dados", onClick:()=>onView(lead,"data")}]`. Nova prop `onView(lead, tab)`. (Header da tabela ganha 1 coluna vazia p/ a ação, alinhada à direita.)
- **`campaign-detail/tab-leads.tsx`:** estado `{ selectedLead, initialTab }`; passar `onView={(lead, tab)=>{setSelectedLead(lead); setInitialTab(tab);}}` à `LeadTable`; renderizar `<LeadDetailSheet campaignId lead={selectedLead} isOpen={selectedLead!==null} onClose={...} initialTab={initialTab} />` (substitui o `<LeadTimelineSheet>`).

### Mockup
```
┌─ Detalhe do lead ─────────────────────────────── ✕ ┐
│ Carlos Henrique Fagundes · 123… · Esgotado          │
├──────────────────────────────────────────────────────┤
│  [ Histórico ]  [ Dados ]            ← Tabs underline │
├──────────────────────────────────────────────────────┤
│  ▸ Identificação                                     │
│    Nome: Carlos…   Documento: 123…   Email: —        │
│  ▸ Campos da campanha                                │
│    Interesse: Alto        🟢 Preenchido pelo agente   │
│    Origem mailing: Lista X 🔵 Importado               │
│    Score interno: 87      🔵 Importado · 👁 Oculto ao agente │
│  ▸ Última tabulação                                  │
│    ◍ Sem interesse · por Carlos em 08/06 14:52        │
└──────────────────────────────────────────────────────┘
```

---

## UX/UI — capricho (decisões visuais)

Tudo com componentes catalogados + Tailwind + paleta semântica; o capricho vem de **hierarquia, espaçamento e semântica de cor**, não de componente novo.

**Header persistente (acima das abas, vale p/ as 2):**
- Linha 1: **nome em destaque** (`text-base font-semibold`) + **badge de status do lead** (reusa `LEAD_STATUS_LABEL`/`_CLASSES` — ex.: "Esgotado" vermelho, "Concluído" verde).
- Linha 2 (muted, `text-xs`): documento (formatado CPF/CNPJ) · email · `N tentativa(s)`.
- Avatar/ícone à esquerda opcional (inicial do nome) p/ dar "cara de perfil".

**Abas (`Tabs variant="underline"`):** `Histórico` com **contador** (`Histórico · {attempts_count}`) + `Dados`. Underline sutil, transição suave.

**Aba Dados — 3 seções com cabeçalho próprio** (ícone + label uppercase muted + leve separador):
1. **Identificação** (`User`): grid 2-col de pares **label (muted, xs)** → **valor (foreground, medium)**; ícone por campo (`User` nome · `IdCard` doc · `Mail` email · `Hash` referência). Vazio → "—" muted.
2. **Campos da campanha** (`ListChecks`): lista de linhas, cada uma num bloco com hover sutil:
   - label (muted xs) em cima, **valor em destaque** embaixo;
   - **badge de origem** à direita, com **semântica de cor proposital**: 🟢 **"Preenchido pelo agente"** (`emerald` — o dado CAPTURADO, que é o que o usuário quer ver pop) vs ⚪ **"Importado"** (`slate`/neutro — dado de base); vazio → sem badge;
   - **ocultos ao agente:** ícone `EyeOff` + tooltip "Oculto ao agente" (não esconde — sinaliza, decisão 3), linha levemente esmaecida.
   - vazio total → `EmptyState` ("Nenhum campo capturado").
3. **Última tabulação** (`Tag`): card destacado com o **pill do disposition** (cor do `OUTCOME_META`) + "por **{agente}** · {data}" muted. Seção some se não houver.

**Estados:** loading = skeleton que **espelha o layout** (3 blocos de seção, não barras genéricas); erro/vazio = `EmptyState` com ícone coerente.

**Microcaprichos:** documento mascarado (CPF/CNPJ) p/ leitura; datas `dd/MM HH:mm`; cores de origem alinhadas à paleta (emerald=capturado, slate=base) p/ o olho ir direto ao que o agente preencheu; espaçamento generoso (`gap-4`/`gap-6`), divisores discretos (`border-border/60`). **A estrela visual é o contraste origem-do-dado** — o admin bate o olho e vê o que veio do mailing × o que o agente colheu.

## Decisões de implementação
| Item | Escolha |
|---|---|
| Interação | "⋮" `RowActionsMenu` (remove o click) → sheet único, `initialTab` pela ação |
| Abas | `Tabs variant="underline"` (Histórico \| Dados) |
| Dados | completo (identificação + campos + última tabulação) |
| Campos | TODOS (inclui ocultos ao agente) + badge "Oculto ao agente" |
| Origem | badge Importado (`IMPORT`) × Preenchido pelo agente (`MANUAL`) |
| Read-only | sim (editar é fluxo do operador) |
| Valor por tipo | resolvido no backend (1 `value` string) |

## Fora de escopo (futuro)
- Editar dados pelo admin (read-only por ora).
- Aba "Telefones" / "Reciclagens" no mesmo sheet (escala natural; não agora).
- Histórico de QUANDO cada campo foi capturado (snapshot por-lead; o "quando" fica no Histórico).

## Testes
- **PHP:** `php -l`; `GET …/leads/{id}` → 200 com lead+phones+fields+disposition; lead de outra campanha → 404; lead sem field_values → `fields` com `value:""`.
- **Frontend:** `tsc` + `lint` limpos; visual (abas trocam; Dados mostra campos + badges origem/oculto; estado vazio/loading).

## Arquivos
**Criar:** `hooks/use-dialer-lead-data.ts`, `campaign-detail/lead-detail-sheet.tsx`, `campaign-detail/lead-data-tab.tsx`.
**Modificar:** `campaign-detail/lead-timeline-sheet.tsx` (extrair `LeadHistoryTab`), `leads/lead-table.tsx` (RowActionsMenu), `campaign-detail/tab-leads.tsx` (estado + LeadDetailSheet), `types/dialer.ts`, `lib/api/dialer.ts`, `App/Controller/DialerCampaignLeadController.php` (`show()`), `App/Config/routes.php` (rota), `App/Model/Dialer/DialerCampaignLead.php` (relações `fieldValues`/`disposition`).
