# Discador — UI (frontend admin)

> **Status:** ✅ **MVP entregue 2026-05-28. UX 2026-06-03 entregue (aba Leads + deep-link de abas + vocabulário de ações).** Todos os 8 PRs (A1–A8) concluídos com type-check, lint e smoke real ao vivo. Fluxo end-to-end validado (criar campanha → vincular agentes → configurar dispositions/fields → importar mailing → mapear → processar → ativar).
> **Backend:** Etapas 1-7 + 6.5 implementadas (ver `ez-call-dialer/docs/DIALER_ADMIN_API_DESIGN.md`).
> **Escopo entregue:** lista + CRUD de campanhas + **7 abas internas** (Visão geral, Agentes, Tabulações, Campos dinâmicos, Mailing, **Leads**, **Reciclagens**) + wizard de import. **Sem dashboard ao vivo.**
> **Reciclagem de leads (2026-06-04):** entregue a **reativação seletiva de `INVALID`** (parte do antigo Escopo C) — botão "Reciclar" + aba "Reciclagens" + flag `is_recyclable` na tabulação. Ver §5.7.

Esta doc é canônica para a UI do Discador. Toda decisão de UX já está fechada — mudar exige justificativa.

---

## 1. Mapa de rotas

```text
/dialer                                  → redirect p/ /dialer/campanhas (sem dashboard no MVP)
/dialer/campanhas                        → lista paginada de campanhas
/dialer/campanhas/[id]                   → detalhe com 6 abas internas (deep-linkable via ?tab=)
/dialer/campanhas/[id]/leads             → REMOVIDA — redireciona para /dialer/campanhas/[id]?tab=leads
```

**Sidebar:** novo NavGroup `DISCADOR`, `module: "dialer"`, `requires: "dialer"`. Item único `"Campanhas"` apontando para `/dialer/campanhas`. Ícone: `PhoneOutgoing` (lucide-react) — semântica outbound, alinha com `PhoneCall` do PBX.

**Permissão:** `'dialer'` em `src/lib/permissions.ts` (espelhando o backend que já tem em `App/Config/permissions.php`).

---

## 2. Estrutura de arquivos

```text
src/
├── app/(protected)/dialer/
│   ├── page.tsx                              # redirect p/ /dialer/campanhas
│   ├── campanhas/
│   │   ├── page.tsx                          # thin router → <Discador />
│   │   └── [id]/page.tsx                     # thin router → <DiscadorCampanhaDetalhe agentId={id} />
│
├── views/
│   ├── Discador.tsx                          # lista de campanhas (CRUD principal)
│   └── DiscadorCampanhaDetalhe.tsx           # detalhe com Tabs internas
│
├── modules/dialer/
│   ├── campaigns/
│   │   ├── campaign-table.tsx
│   │   ├── campaign-dialog.tsx               # create/edit (apenas dados básicos: nome, projeto, fila, settings de pacing)
│   │   ├── campaign-form.tsx
│   │   ├── campaign-filters.tsx
│   │   ├── campaign-validation.ts
│   │   └── index.ts
│   │
│   ├── campaign-detail/                      # uma aba por arquivo
│   │   ├── tab-overview.tsx                  # KPIs + settings de pacing (read-only com link p/ editar via dialog)
│   │   ├── tab-agents.tsx                    # CRUD de vínculo (multi-select)
│   │   ├── tab-dispositions.tsx              # CRUD de tabulações (+ "Adicionar modelos")
│   │   ├── tab-fields.tsx                    # CRUD de campos dinâmicos
│   │   ├── tab-mailing.tsx                   # tabela única de mailings (1 linha/mailing) + botão "Novo mailing"
│   │   ├── tab-leads.tsx                     # aba Leads: LeadFilters + LeadTable + Pagination (syncUrl:false)
│   │   ├── lead-table.tsx                    # tabela de leads com coluna Mailing (lead.list?.name)
│   │   ├── lead-filters.tsx                  # ActionBar com filtro por Mailing (Select useDialerLists) + botão "Novo lead"
│   │   ├── lead-dialog.tsx                   # modal "Novo lead": hospeda LeadForm, guarda ≥1 telefone no handleSubmit
│   │   ├── lead-form.tsx                     # form de lead avulso: mailing destino + telefones + accordion Campos
│   │   ├── lead-validation.ts                # schema Zod para LeadFormValues (sem .refine — ver §5.6 gotcha)
│   │   ├── mailing-table.tsx                 # tabela única de mailings (import inline + polling)
│   │   ├── disposition-dialog.tsx
│   │   ├── disposition-templates.ts          # modelos hardcoded copiáveis via bulk (carregam isRecyclable explícito)
│   │   ├── disposition-outcome.ts            # mapeia outcome ↔ 5 flags (is_recyclable é ortogonal, NÃO derivado)
│   │   ├── disposition-templates-dialog.tsx  # modal "Adicionar modelos" (manda is_recyclable no bulk)
│   │   ├── recycle-dialog.tsx                # modal "Reciclar": baldes elegíveis (checkbox) + confirmar (§5.7)
│   │   ├── tab-recycles.tsx                  # aba Reciclagens: histórico de rodadas + métricas (§5.7)
│   │   ├── field-dialog.tsx
│   │   ├── agent-link-dialog.tsx
│   │   └── index.ts
│   │
│   └── imports/
│       ├── import-wizard.tsx                 # Dialog principal com 4 steps (estado client-side, persiste só no fim)
│       ├── step-upload.tsx
│       ├── step-preview.tsx
│       ├── step-mapping.tsx
│       ├── step-activate.tsx
│       └── index.ts
│
├── hooks/
│   ├── use-dialer-campaigns.ts               # CRUD de campanhas (lista + actions)
│   ├── use-dialer-dispositions.ts
│   ├── use-dialer-fields.ts
│   ├── use-dialer-agents.ts                  # vínculo de agentes da campanha
│   ├── use-dialer-lists.ts                   # listas de mailing
│   ├── use-dialer-leads.ts                   # leads da campanha (syncUrl:false; filtros em memória)
│   ├── use-dialer-recycles.ts                # reciclagem: SWR preview + list + ação recycle (§5.7)
│   └── use-dialer-imports.ts                 # contém polling de status
│
├── lib/api/
│   └── dialer.ts                             # DialerApiService extends ApiService
│
└── types/
    └── dialer.ts                             # Campaign, Disposition, Field, Lead, List, Import, ImportPreview, ImportMapping, etc.
```

---

## 3. Decisões de UX fechadas

### 3.1 Status visual de campanha

Backend tem 4 status: `DRAFT`, `ACTIVE`, `PAUSED`, `ARCHIVED`. Tabela canônica:

| Status backend | Label UI | Badge variant | Ação primária no menu |
|---|---|---|---|
| `DRAFT` | "Rascunho" | `muted` | "Configurar" |
| `ACTIVE` | "Ativa" | `success` | "Pausar" |
| `PAUSED` | "Pausada" | `warning` | "Retomar" |
| `ARCHIVED` | "Arquivada" | (não aparece sem filtro explícito) | "Restaurar" |

> **Vocabulário de ações (fixado 2026-06-03):** "**Liberar leads**" = ação por-mailing (libera os leads do import pro discador; `POST /dialer/imports/{id}/activate`). "**Ativar campanha**" = ação global (liga o status da campanha; `PUT /dialer/campaigns/{id}/status`). São endpoints distintos com semânticas distintas — não usar um no lugar do outro.

Cores espelham as semânticas de `docs/CHART_COLORS.md`. NÃO inventar variant novo.

### 3.2 Editar campanha = sempre Dialog

`RowActionsMenu` da lista → "Editar" abre Dialog com form (nome, projeto, fila, settings de pacing). Sub-recursos (agentes, dispositions, fields, mailing) **NÃO** ficam no Dialog — vivem nas abas da página de detalhe.

**Coerente com:** Projects, Pauses, Agents (todos usam Dialog para editar campos básicos).

### 3.3 Sinal de "está discando" no MVP = apenas badge

Não há contador "discando X agora" nem mini-gráfico no MVP. O badge `Ativa/Pausada/Rascunho` é suficiente. Telemetria ao vivo fica para sprint futura.

**Por quê:** evita inventar endpoint novo no backend só para a tela. Snapshot Redis do dialer existe mas é detalhe operacional, não de produto.

### 3.4 Mapeamento de colunas no wizard = Select por linha

Cada linha do mapping mostra a coluna do CSV à esquerda + Select à direita com opções fixas: `NOME`, `DOCUMENTO`, `EMAIL`, `TELEFONE (prioridade 1..N)`, `Campo dinâmico: <X>`, `IGNORAR`. A opção "Campo dinâmico" (e o sub-Select que escolhe o `field_id` da campanha) só aparece quando a campanha tem campos dinâmicos cadastrados **com `source === "IMPORTED"`** e ativos. Se a campanha não tiver nenhum campo IMPORTED, a opção "Campo dinâmico" some inteiramente do Select — campos `source === "CUSTOM"` (preenchidos pelo agente na tabulação) não são elegíveis para mapeamento de arquivo.

Validações imediatas (antes de processar):
- Pelo menos 1 coluna mapeada como TELEFONE.
- Campos marcados como `is_required_on_tabulation` precisam ter alguma coluna mapeada OU receberão valor no atendimento.
- Prioridade de telefone única (não pode ter 2 colunas como "TELEFONE prioridade 1").

### 3.5 Polling de status = só dentro do wizard, durante PROCESSING

- Lista de campanhas: SEM polling. F5 ou ações disparam `mutate`.
- Tabela de mailings (aba Mailing): COM polling enquanto algum import inline ainda está `PROCESSING`/`QUEUED`; desliga quando todos terminam.
- Wizard de import (passo 4 — processamento): COM polling de 2s enquanto `status === 'PROCESSING'`, desliga em `COMPLETED`/`FAILED`.

Padrão de implementação espelha `use-call-records.ts` (`refreshInterval` dinâmico no `useSWR`).

### 3.6 Ícone do sidebar = `PhoneOutgoing`

Alinha com `PhoneCall` (PBX) e `LayoutDashboard` (CC) — semântica clara de "discagem outbound".

---

## 4. Tela 1 — Lista de campanhas (`/dialer/campanhas`)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Discador › Campanhas                                                         │
│ [+ Nova campanha]  │  [⚙ Filtros (2)]                                        │
├──────────────────────────────────────────────────────────────────────────────┤
│ Nome ▼        │ Projeto    │ Fila  │ Status   │ Leads     │ Ativ. │ Ações  │
├──────────────────────────────────────────────────────────────────────────────┤
│ Cobranças Mai │ Cobrança   │ 100   │ 🟢 Ativa │ 12.4k     │ 27/05 │ ⋯      │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Filtros (FilterDrawer):** nome (contém), status (multi-select), projeto (multi-select), fila (select).

**Ordenação:** nome (default ASC), status, leads, activated_at.

**RowActionsMenu:** `Abrir` · `Editar` · `Ativar/Pausar/Retomar/Restaurar` (conforme status) · `Arquivar` (soft, qualquer não-ARCHIVED) · `Excluir` (danger, só quando `can_delete`).

### 4.1 Excluir vs Arquivar (híbrido, 2026-06-03)

Espelha o híbrido do mailing (§5.5), escalado para a **raiz** (campanha). A UI recebe `can_delete` por campanha no `index` (= `call_attempts == 0`, **nunca discou**):

| Estado | Ação | Como |
|---|---|---|
| `can_delete=true` (nunca discou) | **Excluir** | `ConfirmWithAwareness` (irreversível, cita leads/mailings/agentes/tabulações/campos); `DELETE /dialer/campaigns/{id}` → hard-delete real em cascata topológica (transação) → **204** |
| `status != ARCHIVED` | **Arquivar** | `Confirm` simples; `changeStatusAction(id, "ARCHIVED")` → `PUT /dialer/campaigns/{id}/status` (reversível) |
| `status == ARCHIVED` | **Restaurar** | `changeStatusAction(id, "DRAFT")` |

**Realinhamento de endpoints:** `DELETE` deixou de arquivar e passou a ser a **exclusão real**; arquivar usa a rota de status. Se a campanha já discou, o `DELETE` responde **409** `{ message, attempts_count }` e o toast (mensagem do backend, propagada via `e.message`) orienta arquivar. Mesmo insight do mailing: com `attempts==0` o ramo de auditoria está vazio por construção (hard-delete não destrói trilha) e o FK `call_attempts RESTRICT` é guarda de corrida (23000 → 409). **Sem migração; Node não muda.** Dois estados (`deletingItem`/`archivingItem`) e dois diálogos separados em `Discador.tsx`.

**Hook:** `useDialerCampaigns` (= `useGenericData({fetcher: dialerApi.listCampaigns, cacheKeyPrefix: "dialer-campaigns"})` + actions `changeStatusAction`/`deleteAction`).

---

## 5. Tela 2 — Detalhe da campanha (`/dialer/campanhas/[id]`)

Layout: `PageHeader` com breadcrumb + título + chips de metadados + ações primárias (`Reciclar`, `Pausar/Retomar`, `Editar`). Logo abaixo, `Tabs variant="underline"` com 7 abas.

```text
Cobranças Maio
[🟢 Ativa] · Projeto Cobrança · Fila 100 · Aggressiveness 1.5   [♻ Reciclar] [⏸ Pausar] [✎ Editar]

Visão geral │ Agentes │ Tabulações │ Campos dinâmicos │ Mailing │ Leads │ Reciclagens
```

**Deep-link de abas (`?tab=`):** a aba ativa é controlada pelo query param `?tab=`. Whitelist: `overview | agents | dispositions | fields | mailing | leads | recycles`; fallback `overview`. Trocar de aba chama `router.replace(\`${pathname}?tab=...\`)` — não cria entrada no histórico. O botão "Ver leads" foi **removido** do header; a rota standalone `/dialer/campanhas/[id]/leads` foi **removida** e redireciona para `?tab=leads`. A view `DiscadorCampanhaLeads.tsx` foi removida; o conteúdo virou `campaign-detail/tab-leads.tsx`.

**Gating de abas por tipo de campanha (2026-06-03):** `DiscadorCampanhaDetalhe` deriva `showAgents` e `showDispositions` a partir do `campaign.dialer_type` e do `type_config.require_agents`, montando um `VALID_TABS` dinâmico. Deep-link `?tab=` para aba oculta → fallback `overview`. Dados existentes não são apagados.

| Aba | Preditivo | Automático | URA + `require_agents=true` | URA + `require_agents=false` |
|---|---|---|---|---|
| Visão geral | ✅ | ✅ | ✅ | ✅ |
| Agentes | ✅ | ✅ | ✅ | ❌ (oculta) |
| Tabulações | ✅ | ✅ | ❌ (oculta) | ❌ (oculta) |
| Campos dinâmicos | ✅ | ✅ | ✅ | ✅ |
| Mailing | ✅ | ✅ | ✅ | ✅ |
| Leads | ✅ | ✅ | ✅ | ✅ |
| Reciclagens | ✅ | ✅ | ✅ | ✅ |

Justificativa: `UraStrategy` não cria perna de agente → sem tabulação. `require_agents` é gate de pacing que só precisa do roster quando `true`. **Reciclagens** é type-agnostic (o backend reciclável independe do tipo; URA só usa os desfechos automáticos NO_ANSWER/BUSY/CONGESTION, que reciclam sem flag).

**Botão de status no header (DRAFT):** o rótulo mudou de `"Ativar"` para **`"Ativar campanha"`** (deixa claro que ativa o status global, não os leads de um mailing). `"Retomar"` / `"Pausar"` / `"Restaurar"` mantidos.

Abas (cada uma carrega seu próprio hook, lazy quando ativa):

### 5.1 Visão geral
4 KPI cards (`Card variant="primary/success/warning/danger"` conforme cor semântica):
- Leads na fila
- Agentes ativos vs vinculados
- Sucesso hoje (% das tabulações `is_success`)
- Taxa de esgotamento (% leads que viraram `INVALID`)

Bloco "Configurações de pacing": read-only com botão `Editar configurações` que abre Dialog reaproveitando o form de campanha.

**Dados:** endpoint novo `GET /dialer/campaigns/{id}/overview` (TODO no backend — listar como pendência).

### 5.2 Agentes vinculados
Tabela simples: ramal, nome, status (Ativo/Inativo). RowActions: Desvincular. Botão acima: `+ Vincular agentes` (abre Dialog com `MultiSelect modal={false}` listando agentes ativos do projeto da campanha).

**Endpoints:** `GET /dialer/campaigns/{id}/agents`, `POST /dialer/campaigns/{id}/agents` (bulk), `DELETE /dialer/campaigns/{id}/agents/{agent_id}`.

### 5.3 Tabulações (dispositions)
Tabela: nome, pill único **Resultado** (derivado das flags via `disposition-outcome.ts`), ordem, status. Drag-handle para reordenar (ou setas até MVP). RowActions: Editar, Inativar. A coluna "Ação" NÃO existe — o `slug`/`action` é derivado do nome no backend e fica invisível na UI.

Dois caminhos de criação:
- **`+ Adicionar modelos`** — abre modal (estilo vincular-agentes, `disposition-templates-dialog.tsx`) que lista os templates hardcoded de `disposition-templates.ts`; os selecionados são copiados para a campanha via `POST /dialer/campaigns/{id}/dispositions/bulk`. Os modelos **Não atende / Chamada muda / Caixa postal** já vêm com `isRecyclable: true` (campo explícito no template; o bulk manda `is_recyclable`) — então entram na campanha com a flag de reciclagem ligada.
- **`+ Nova tabulação`** — Dialog de criação do zero.

Dialog de criação/edição:
- Nome (o `slug`/`action` é derivado do nome no backend; NÃO há campo no form).
- **Resultado da tabulação** — Select único de 2 linhas, no lugar dos 5 switches antigos. `disposition-outcome.ts` mapeia o outcome escolhido ↔ as 5 flags (`is_success`, `is_final`, `requires_callback`, `blocks_lead`, `blocks_phone`), eliminando a validação manual de combinações incompatíveis.
- **Reciclável** (`is_recyclable`) — Switch independente (6ª flag, **ortogonal** ao resultado; não derivada de RETRY). Quando ligado, leads que terminarem `INVALID` com esta tabulação como último desfecho ficam elegíveis para reciclagem (§5.7). Default desligado. Os **desfechos automáticos** (não-atendidas sem tabulação) reciclam **sempre**, independente desta flag.

**Endpoints:** `/dialer/campaigns/{id}/dispositions/*` (inclui `POST .../dispositions/bulk`).

### 5.4 Campos dinâmicos (fields)
Tabela: `field_label`, `field_type` (TEXT/NUMBER/DATE/SELECT/TEXTAREA/BOOLEAN), source (IMPORTED/CUSTOM), flags (visível/editável/obrigatório-na-tabulação), ordem. A coluna "Chave" (`field_key`) NÃO existe — a identidade na UI é o `field_id`.

Dialog: edição completa; o campo `field_key` foi REMOVIDO do form (identidade interna por `field_id`); `options` aparece só quando `field_type === 'SELECT'`.

**Semântica de `source` (2026-06-03):** o campo `source` determina **onde o valor é digitado**, não o que o agente vê/edita (isso é controlado por `is_visible_to_agent` / `is_editable_by_agent`):

| `source` | Quem preenche | Aparece em |
|---|---|---|
| `IMPORTED` | Vem com o lead (mapeamento do arquivo ou digitação manual no "Novo lead") | Mapeamento do wizard · Accordion "Campos" do modal "Novo lead" |
| `CUSTOM` | Preenchido pelo agente durante a tabulação | Form do operador (feature futura) |

Essa distinção tem efeito direto na UI: o mapeamento do wizard e o accordion "Campos" do modal "Novo lead" **filtram** e mostram só os campos IMPORTED.

**Restrição de `source` em campanhas URA (2026-06-03):** a aba "Campos dinâmicos" **não some** no URA (a metade IMPORTED ainda serve: import + novo lead avulso). Porém o `field-form` (dentro de `FieldDialog`) **limita o Select de Origem** conforme o tipo de campanha:

- **Preditivo / Automático:** oferece `IMPORTED` e `CUSTOM` normalmente.
- **URA:** novo campo nasce sempre `IMPORTED` — o Select de Origem exibe apenas `IMPORTED`. Exceção: ao **editar** um campo já existente com `source === "CUSTOM"` legado, o valor é mantido e exibido (sem forçar troca). Novo campo URA nunca pode nascer `CUSTOM` (não há agente para preenchê-lo).

Implementação: `tab-fields.tsx` passa `dialerType` para `FieldDialog`, que repassa para `FieldForm`. `FieldForm` deriva `allowCustomSource = dialerType !== "URA"` e, quando `false`, usa `value="IMPORTED"` fixo (sem Select visível ou com Select de 1 opção desabilitado) — exceto quando `isEditing && field.source === "CUSTOM"` (mantém sem alteração).

**Endpoints:** `/dialer/campaigns/{id}/fields/*`.

### 5.5 Mailing
Criação **unificada**: NÃO há mais o modal "Nova lista" separado. Um único botão `+ Novo mailing` abre o **Wizard** (Tela 3) que coleta nome + arquivo + mapeamento e só persiste no fim — o upload é temporário e o `finalize` atômico cria lista + import de uma vez. **1 import = 1 lista** (a entidade "lista" virou detalhe interno).

Bloco principal: tabela **única de mailings** (`mailing-table.tsx`), **1 linha por mailing**, com o import inline (`listsIndex` traz o import dentro de cada linha). Cada linha mostra: nome, leads, status do import, data, ações. Polling enquanto algum import inline ainda está processando (ver §3.5).

```text
Maio - lote 1   │ 12.4k leads  │ COMPLETED  1232 válidos / 13 erros  │ ✅ Ativado em 27/05 14:32  [Liberar leads] * [⋯]
* botão "Liberar leads" só aparece se `can_activate=true` (campo derivado do backend Etapa 6.5)
```

Os antigos `list-section.tsx` e `import-table.tsx` (seção por lista + tabela de imports aninhada) foram **removidos** em favor da tabela única.

#### Toggle Ativos | Arquivados (2026-06-02)

`tab-mailing.tsx` exibe `Tabs variant="pill"` controlado com duas abas: **Ativos** e **Arquivados**. A aba selecionada é passada para `useDialerLists(campaignId, { archived })`, que altera a cacheKey entre `/lists/` e `/lists/?archived=1`. Mailings arquivados ficam ocultos da aba padrão até o usuário trocar explicitamente.

#### Badge "Arquivado"

Quando `mailing.archived_at` está preenchido, a linha exibe `<Badge variant="secondary">Arquivado</Badge>` ao lado do nome.

#### Ações por linha (RowActionsMenu)

O menu de ações de cada linha é **dependente do estado** do mailing:

| Condição | Ação disponível | Comportamento |
|---|---|---|
| `archived_at` preenchido | **Restaurar** | `PATCH .../restore` — sem confirm |
| `archived_at` nulo + `can_delete=true` (nunca discou) | **Excluir** | `variant="danger"`, `ConfirmWithAwareness` irreversível citando o nº de contatos; `DELETE .../lists/{id}` |
| `archived_at` nulo + `can_delete=false` (já discou) | **Arquivar** | `Confirm` simples; `PATCH .../archive` |
| qualquer | **Ver leads** | Navega para `?tab=leads&list_id={id}` — filtra a aba Leads pelos leads deste mailing |

`can_delete` indica que o mailing nunca foi discado e pode ser destruído de forma irreversível. Mailings que já participaram de discagens são apenas arquivados (soft). As ações de arquivar/restaurar/excluir invalidam **ambas** as cacheKeys (`/lists/` e `/lists/?archived=1`) para manter as duas abas coerentes.

Botão `+ Novo mailing` (acima da tabela) abre o **Wizard de import** (Tela 3).

### 5.6 Leads (`tab-leads.tsx`)

Listagem de leads da campanha, acessível via `?tab=leads`. Não tem `PageHeader` próprio — usa apenas um `ActionBar` com filtros.

**Composição:** `useDialerLeads(campaignId, { listId })` + `LeadFilters` + `LeadTable` + `Pagination`.

**`useDialerLeads` — detalhe técnico crítico:** usa `syncUrl: false` (filtros em memória) para NÃO conflitar com o `?tab=` gerenciado pela página. O `list_id` vindo de um deep-link (`?tab=leads&list_id=N`, gerado pela ação "Ver leads" do mailing) é lido **uma única vez** via `initialFilters` na montagem do hook — não fica sincronizado com a URL após a montagem.

**`LeadTable`:** exibe coluna **"Mailing"** mostrando `lead.list?.name`. O backend faz eager-load `list:id,name` em cada lead; o campo é opcional (`list?` pode ser `null` em leads sem vínculo de lista ainda resolvido).

**`LeadFilters`:** ActionBar com Select de **filtro por Mailing** — opções carregadas via `useDialerLists(campaignId)` (os mailings da campanha); sentinel `"ALL"` → "Todos"; filtro passa `list_id` para o backend.

**Botão "Novo lead" (2026-06-03):** botão primary no `ActionBar` da aba Leads abre o modal `LeadDialog` (`campaign-detail/lead-dialog.tsx`) que hospeda o `LeadForm` (`lead-form.tsx`). Regras de validação em `lead-validation.ts`.

#### LeadDialog / LeadForm — Criar lead avulso

Ordem dos campos no modal:

1. **Mailing destino** — `RadioGroup` toggle "Usar existente | Criar novo":
   - **Usar existente** → `Select` com os mailings da campanha (via `useDialerLists`).
   - **Criar novo** → `Input` com o nome da nova lista (será criada enxuta no backend sem import).
   - **Se a campanha não tem nenhuma lista**, o toggle/Select some — exibe só o `Input` de novo mailing (backend recebe `list_mode="new"` implicitamente).

2. **Telefones** — campo repetível (`useFieldArray`, mínimo 1). Cada item é um `MaskedInput type="phone"` (máscara de telefone catalogada). Botão `+ Adicionar telefone` acrescenta posição; botão `×` remove (desabilitado quando restaria apenas 1).

3. **Accordion "Campos"** (colapsável, **fechado por default**) — `useState` + ícone chevron (NÃO o componente `ui/accordion`, que não está no barrel; é um disclosure inline):
   - Campos simples opcionais: nome, documento, e-mail, referência (`Input`). Todos nullable.
   - `Separator`
   - Campos dinâmicos da campanha (opcionais): **apenas os campos com `source === "IMPORTED"`** e ativos. Campos `source === "CUSTOM"` (destinados ao preenchimento pelo agente durante a tabulação) não aparecem aqui.

**Obrigatoriedade:** só telefone + mailing destino são obrigatórios. Os demais campos são opcionais (colunas nullable no banco).

**Gotcha crítico — zodResolver + `.refine()`:** o `<Form>` catalogado não passa `zodResolver` — portanto os `.refine()` do Zod **não são executados** pela validação do React Hook Form. A regra "≥ 1 telefone" é uma guarda explícita no `handleSubmit` do `LeadDialog` (validação imperativa antes de chamar o endpoint), não um refinamento Zod.

**Backend:** `POST /dialer/campaigns/{id}/leads` aceita `{ list_id?, list_name?, phones[], name?, document?, email?, external_reference?, fields? }`. Usa lista existente (`list_id`) OU cria lista enxuta nova (`list_name`, sem import). O lead nasce com status `READY` (`import_id=NULL`) e fica discável no próximo ciclo de refill sem precisar passar por "Liberar leads".

**Impacto na aba Mailing — coluna Contatos:** listas criadas manualmente (sem import) exibem `lead_count` na coluna Contatos ("N contato(s)") em vez do contador de linhas do import, pois `import` é `null` nesses casos.

**Endpoints:** `GET /dialer/campaigns/{id}/leads/?list_id=N&...` (paginado).

### 5.7 Reciclagens (`tab-recycles.tsx` + `recycle-dialog.tsx`)

Reativa **leads terminais sem-contato** (`status='INVALID'`) para uma **nova rodada**, sem duplicar leads nem criar lista nova (reusa o lead; o histórico de tentativas segue append-only, marcado por `recycle_id`). Distinta do retry intra-execução (max_attempts/PhonePromotion, no core Node). Doc de design: [`../../ez-call-dialer/docs/superpowers/specs/2026-06-04-dialer-lead-recycling-design.md`](../../ez-call-dialer/docs/superpowers/specs/2026-06-04-dialer-lead-recycling-design.md).

**Botão "Reciclar" (header):** abre o `recycle-dialog.tsx` (renderizado incondicionalmente, mas o hook só busca quando `open` → SWR keys nulas enquanto fechado). O dialog chama `GET /recycle/preview` e lista os **baldes elegíveis** (desfecho + contagem de leads) com checkbox. Estados: `Loading` durante o fetch; `EmptyState` ("Nada para reciclar") quando `total_eligible=0`. Confirmar → `POST /recycle {outcomes:[...]}` → toast `"N lead(s) reciclado(s) (rodada #X)"` → fecha + revalida. Botão de confirmar **desabilitado** sem seleção (espelha o 422 do backend) e durante a request (anti duplo-submit).

**Elegibilidade (regra do backend):** lead `INVALID` **&&** lista não-arquivada **&&** último attempt reciclável = desfecho automático (NO_ANSWER/BUSY/CONGESTION, **sempre** reciclável) **OU** tabulação com `is_recyclable=1` (§5.3). A chave `outcome` do balde é **opaca** (`disp:<id>` ou status) — o front só a reenvia no POST; não a interpreta.

**Aba "Reciclagens":** `DataTable` com o histórico de rodadas (`GET /recycles`): Rodada (#id), Critério (desfechos), Leads, Telefones, Tentativas, Contatados, **Taxa de contato** (`contact_rate*100`, %), Data. `EmptyState` quando não houve rodada; skeleton no loading.

**SWR:** `use-dialer-recycles.ts` invalida, após reciclar, as MESMAS chaves canônicas de `use-dialer-campaigns.ts` — `refetchKey` do detalhe (`/dialer/campaigns/{id}`) + overview + `invalidateAllForPrefix("dialer-campaigns")` — além do próprio preview/list. Sem isso o detalhe/aba ficariam stale (bug recorrente do projeto). Preview/list incluem o `campaignId` na key (sem colisão entre campanhas).

**Endpoints:** `GET /dialer/campaigns/{id}/recycle/preview`, `POST /dialer/campaigns/{id}/recycle`, `GET /dialer/campaigns/{id}/recycles` (SEM barra final).

---

## 6. Tela 3 — Wizard de import (Dialog modal, 4 steps)

Dialog com `maxWidth: "4xl"`, Tabs Radix `variant="pill"` para navegação. Passos com `disabled` quando ainda não estão acessíveis.

**Criação unificada:** o wizard cobre o fluxo inteiro de criar um mailing (nome + arquivo + mapeamento) e **só persiste lista+import no fim**. Não existe mais passo de "criar lista" separado. O upload é **temporário** e o mailing nasce de forma atômica no `finalize`.

### Step 1 — Upload
- `<FileDropZone>` (componente novo em `src/modules/dialer/imports/`): drag-and-drop ou click-to-select. Validações: extensão (`.csv`, `.xlsx`, `.xls`), tamanho (`<= 50MB`).
- Input "Nome do mailing" (obrigatório — será o nome da lista criada no fim).
- Botão `Próximo →` desabilitado até ter nome + arquivo válido.
- Submit faz upload **temporário** via `POST /dialer/uploads` (multipart) → recebe `{upload_ref, columns_detected, preview_rows}` que ficam no estado do wizard → avança step.

### Step 2 — Preview
- Renderizado **do estado do cliente** (linhas + cabeçalhos vieram no retorno do upload temporário) — não há fetch adicional.
- As linhas de amostra são exibidas a partir de `UploadResult.preview_rows`, que é um array de objetos keyados pelo **nome da coluna** (`Record<string, string>[]`). O backend entrega os valores preenchidos por chave de coluna; antes de 2026-06-02 o shape vinha incompleto e as linhas apareciam vazias.
- Mensagem informativa: "Pré-visualização de N linhas de M".
- Botões: `← Voltar` (volta ao upload), `Próximo →` (vai para mapping).

### Step 3 — Mapping
- Tabela: coluna do CSV (esquerda) → Select de mapeamento (direita). A opção "Campo dinâmico" só aparece se a campanha tiver campos; o mapeamento de coluna→campo usa `field_id`.
- Botão **`Criar mailing`**: `POST /dialer/campaigns/{id}/imports` com `{name, upload_ref, mapping: [{original, mapped_as, phone_priority?, field_id?, is_required?}]}` → finalize atômico cria lista + import e dispara o processamento → avança step.

### Step 4 — Processamento + Ativar
- Polling do `GET /dialer/imports/{id}` a cada 2s enquanto `status === 'PROCESSING'`.
- Quando `COMPLETED`: mostra 3 cards (total, válidos, inválidos) + botão `Ver erros` (mostra inline ou abre sub-dialog com `GET /dialer/imports/{id}/errors`).
- Botão final: `✓ Liberar leads` (`POST /dialer/imports/{id}/activate`). Confirm inline: "Após liberar, o discador começa a ligar para X leads válidos." (era `"✓ Ativar campanha"` — corrigido 2026-06-03 para alinhar com vocabulário: por-mailing = "Liberar leads").
- Quando `FAILED`: mostra mensagem de erro + botão `Tentar novamente` (volta ao step 1).

**Estado entre steps:** `useState` local (não URL). Como nada é persistido antes do `finalize` (só o upload temporário), cancelar/fechar Dialog descarta o progresso sem deixar "rascunho" no banco.

---

## 7. Tipos canônicos (`src/types/dialer.ts`)

Esboço — tipos finais serão derivados das responses reais durante implementação:

```typescript
export interface Campaign {
  id: number;
  name: string;
  description?: string;
  project_id?: number;
  queue_name: string;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  aggressiveness?: number;
  // ... settings (1:1 com dialer_campaign_settings)
  starts_at?: string;
  ends_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Disposition {
  id: number;
  campaign_id: number;
  name: string;
  action: string;               // slug derivado do nome no backend (não editável na UI)
  is_success: boolean;          // flags derivadas do "Resultado da tabulação" via disposition-outcome.ts
  is_final: boolean;
  requires_callback: boolean;
  blocks_lead: boolean;
  blocks_phone: boolean;
  display_order: number;
  status: "ACTIVE" | "INACTIVE";
}

export interface Field {
  id: number;
  campaign_id: number;
  field_key: string;            // identidade interna no backend; NÃO exposta na UI (form/tabela usam field_id)
  field_label: string;
  field_type: "TEXT" | "NUMBER" | "DATE" | "SELECT" | "TEXTAREA" | "BOOLEAN";
  source: "IMPORTED" | "CUSTOM";
  options: string[] | null;
  is_visible_to_agent: boolean;
  is_editable_by_agent: boolean;
  is_required_on_tabulation: boolean;
  field_order: number;
  status: "ACTIVE" | "REMOVED";
}

// Entidade interna; com a criação unificada vale 1 import = 1 lista.
// Não é mais criada por modal próprio — nasce no finalize do wizard.
export interface DialerList {
  id: number;
  campaign_id: number;
  name: string;
  status: "PENDING" | "READY";
  created_at: string;
  archived_at: string | null;    // preenchido quando arquivado; null = ativo
}

// Item da listagem de mailings (GET /lists/): a lista + o import mais recente
// inline + can_delete (flag de NÍVEL DA LISTA, derivada pelo listsIndex: true
// quando nenhum lead da lista gerou call_attempt — nunca discou).
// lead_count: total de leads da lista; preenchido nas listas sem import (criadas
// manualmente via "Novo lead") — exibido na coluna Contatos da aba Mailing.
export interface MailingListItem extends DialerList {
  import: Import | null;
  can_delete: boolean;
  lead_count?: number;
}

// Retorno do upload temporário (POST /dialer/uploads). Fica no estado do
// wizard até o finalize; alimenta o Preview sem fetch adicional.
export interface UploadResult {
  upload_ref: string;
  columns_detected: string[];
  preview_rows: Record<string, string>[];
  total_rows: number;
}

export interface Import {
  id: number;
  campaign_id: number;
  list_id: number;
  filename: string;
  file_reference: string;
  status: "UPLOADED" | "MAPPED" | "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  total_rows: number;
  processed_rows: number;
  valid_rows: number;
  invalid_rows: number;
  started_at?: string;
  finished_at?: string;
  activated_at?: string;          // Etapa 6.5
  activated_by?: number;
  can_activate?: boolean;          // derivado pelo backend (show())
}

export interface ImportPreview {
  import_id: number;
  columns: string[];
  rows: Record<string, string>[];
  total_rows: number;
}

export interface ImportMappingColumn {
  original: string;
  mapped_as: "NAME" | "DOCUMENT" | "EMAIL" | "PHONE" | "EXTERNAL_REFERENCE" | "CUSTOM_FIELD" | "IGNORE";
  phone_priority?: number;
  field_id?: number;            // campo dinâmico alvo (mapped_as === "CUSTOM_FIELD")
  is_required?: boolean;
}

export interface ImportError {
  id: number;
  import_id: number;
  row_number: number;
  error_type: "MISSING_PHONE" | "INVALID_PHONE" | "UNKNOWN";
  error_message: string;
  raw_data: Record<string, unknown>;
}

export interface Lead {
  id: number;
  campaign_id: number;
  list_id: number | null;
  list?: { id: number; name: string };  // eager-loaded pelo backend (list:id,name); exibido na coluna "Mailing"
  name?: string;
  document?: string;
  email?: string;
  status: "PENDING" | "QUEUED" | "IN_PROGRESS" | "INVALID" | "COMPLETED";
  // ... demais campos de lead
}

// Payload do LeadForm (lead avulso manual — 2026-06-03).
// list_mode determina se o lead vai para lista existente ou nova.
// A regra "≥ 1 telefone" é validada imperativamente no handleSubmit do LeadDialog
// (zodResolver não executa .refine(); ver §5.6 gotcha crítico).
export interface LeadFormValues {
  list_mode: "existing" | "new";
  list_id?: number;          // obrigatório se list_mode === "existing"
  list_name?: string;        // obrigatório se list_mode === "new"
  phones: string[];          // ≥ 1; MaskedInput type="phone"
  name?: string;
  document?: string;
  email?: string;
  external_reference?: string;
  fields?: Record<string, unknown>;  // campos dinâmicos da campanha (field_id → valor)
}
```

---

## 8. Endpoints consumidos (espelha backend)

### Campanhas
- `GET    /dialer/campaigns/?...`        — lista paginada
- `GET    /dialer/campaigns/{id}`        — detalhe
- `POST   /dialer/campaigns/`            — criar
- `PUT    /dialer/campaigns/{id}`        — editar
- `PUT    /dialer/campaigns/{id}/status` — mudar status (ativar/pausar/arquivar)
- `DELETE /dialer/campaigns/{id}`        — arquivar (soft)

### Sub-recursos (todos usam `campaign_id` no path)
- `GET|POST     /dialer/campaigns/{id}/agents`
- `DELETE       /dialer/campaigns/{id}/agents/{agent_id}`
- `GET|POST|PUT|DELETE /dialer/campaigns/{id}/dispositions[/{disp_id}]`
- `POST         /dialer/campaigns/{id}/dispositions/bulk`  — copia modelos selecionados (Adicionar modelos)
- `GET|POST|PUT|DELETE /dialer/campaigns/{id}/fields[/{field_id}]`

### Mailing (criação unificada)
- `POST   /dialer/uploads`                                         — upload multipart TEMPORÁRIO → `{upload_ref, columns_detected, preview_rows}`
- `GET    /dialer/campaigns/{id}/lists/`                           — lista de mailings (aba Ativos; 1 linha/mailing, import inline + can_activate + can_delete)
- `GET    /dialer/campaigns/{id}/lists/?archived=1`                — idem para aba Arquivados
- `POST   /dialer/campaigns/{id}/imports`                          — finalize atômico: cria lista + import a partir de `{name, upload_ref, mapping[]}`
- `DELETE /dialer/campaigns/{id}/lists/{list_id}`                  — exclui irreversivelmente (só quando `can_delete=true`)
- `PATCH  /dialer/campaigns/{id}/lists/{list_id}/archive`          — arquiva (soft; mailing já discado)
- `PATCH  /dialer/campaigns/{id}/lists/{list_id}/restore`          — restaura mailing arquivado
- `GET    /dialer/imports/{id}`                                    — status + can_activate
- `POST   /dialer/imports/{id}/activate`                           — "Liberar leads" (Etapa 6.5)
- `GET    /dialer/imports/{id}/errors`

### Leads
- `GET    /dialer/campaigns/{id}/leads/?list_id=N&...`             — leads paginados da campanha; `list_id` filtra por mailing; backend faz eager-load `list:id,name`
- `POST   /dialer/campaigns/{id}/leads`                            — cria lead avulso; aceita `list_id` (existente) OU `list_name` (cria lista enxuta nova sem import); lead nasce `READY` (`import_id=NULL`), discável no próximo refill

### Reciclagem (§5.7 — SEM barra final)
- `GET    /dialer/campaigns/{id}/recycle/preview`                  — baldes elegíveis `{buckets:[{outcome,label,leads}], total_eligible}` (`outcome` = chave opaca)
- `POST   /dialer/campaigns/{id}/recycle`                          — reativa os baldes selecionados; body `{outcomes:string[]}` (vazio → 422); **200** `{success, recycle_id, leads_count}`
- `GET    /dialer/campaigns/{id}/recycles`                         — histórico de rodadas + métricas `{id, criteria, leads, phones, attempts, by_status{...}, contacted, contact_rate, created_at}`

---

## 9. Componentes catalogados que serão usados

Tudo importado de `@/components` ou `@/components/Form`:

`PageHeader` · `ActionBar` · `Button` · `Badge` · `Card` · `Dialog` · `Confirm` · `ConfirmWithAwareness` · `Tabs` · `DataTable.*` · `RowActionsMenu` · `Pagination` · `FilterDrawer` · `EmptyState` · `Loading` · `Tooltip` · `Form` · `Input` · `MaskedInput` · `Select` · `MultiSelect` · `Switch` · `NumberInput` · `TextArea` · `DateRangePicker`.

**Componentes novos a criar (3):**
1. `FileDropZone` (em `modules/dialer/imports/`) — drag-and-drop com preview de arquivo selecionado.
2. `MailingTable` (`mailing-table.tsx`, em `modules/dialer/campaign-detail/`) — tabela única de mailings (1 linha/mailing) com import inline + polling integrado enquanto processa. Substituiu o antigo `ImportStatus`/`import-table`/`list-section`.
3. `KpiCard` (talvez já exista — verificar; senão criar em `modules/dialer/campaign-detail/`).

---

## 10. Riscos e armadilhas mapeadas

| Risco | Mitigação |
|---|---|
| `MultiSelect` em Dialog (vincular agentes) | Passar `modal={false}` — memória `project_dialog_popover_interaction` |
| `useGenericData` reescrevendo query params dentro de Dialog | Passar `syncUrl: false` quando hook é usado dentro de Dialog/aba |
| `ApiService` não tem helper de multipart | Adicionar `uploadFormData<T>` no `src/lib/api/base.ts` antes de implementar upload |
| Polling órfão se usuário fecha aba | `useSWR` desliga sozinho on unmount; garantir `useEffect` cleanup do estado local do wizard |
| Status `INVALID` ambíguo (lead vs import_error) | Documentar no tipo + variant `muted` para ambos, labels claras ("Esgotado" para lead, "Inválido" para import_error) |
| `<Form>` catalogado não roda zodResolver | `.refine()` do Zod não valida; regras cross-field (ex.: ≥1 telefone) precisam de guarda imperativa no `handleSubmit` — ver §5.6 gotcha |
| Trailing slash do Slim (`/recurso/{id}` SEM barra) | Convenção já documentada em `feedback_trailing_slash_routes` — sempre conferir antes de chamar |
| Query params snake_case obrigatório | `useGenericData` já cuida — só evitar `startDate`/`filterBy` manuais |
| Dual token (admin vs agent) | `/dialer/*` é admin — usa `getEzcallToken()` automaticamente via `swrFetcher` |

---

## 11. Pendências conhecidas (backend) que afetam a UI

Estes endpoints **NÃO existem ainda no backend** e serão necessários para fechar a UI 100%:

| Endpoint | Para que | Quando |
|---|---|---|
| `GET /dialer/campaigns/{id}/overview` | KPI cards da aba "Visão geral" | MVP — preciso pedir |
| `PUT /dialer/campaigns/{id}/status` (atalho ativar/pausar) | Botões "Pausar/Retomar" da lista e do detalhe | MVP — preciso pedir |
| `POST /dialer/campaigns/{id}/agents` (bulk) | Vincular múltiplos agentes de uma vez | MVP — verificar se já existe |
| Reordenar dispositions / fields (PUT bulk com `display_order`/`field_order`) | Drag-handle ou setas | Pode ficar pra depois |

**Ação:** vou inventariar exatamente o que falta antes de chegar nessas telas e pedir para implementar no backend (extensão das Etapas 1-7).

---

## 12. Roadmap de implementação (8 PRs) — TODOS ENTREGUES ✅

| PR | Entrega | Status | Validação |
|---|---|---|---|
| **A1** | Camada de dados: types + ApiService + 6 hooks + permissão `'dialer'` + `uploadFormData<T>` em `lib/api/base.ts` | ✅ | tsc + eslint |
| **A2** | Sidebar `Discador` (PhoneOutgoing) + `module:"dialer"` + roteamento `/dialer/*` + placeholders | ✅ | 3 rotas 200 |
| **A3** | Lista de campanhas — `views/Discador.tsx` + módulo `campaigns/*` completo (table + dialog + form + filters + validation) | ✅ | smoke real CRUD |
| **A4** | Detalhe — shell + `Tabs underline` com 5 abas + aba Visão geral (KPIs derivados de sub-recursos + bloco settings read-only) | ✅ | 5 endpoints 200 |
| **A5** | Abas Tabulações + Campos dinâmicos — 2 CRUDs paralelos. **Refinado pós-MVP:** disposition usa Select único "Resultado da tabulação" (`disposition-outcome.ts`) em vez dos 5 switches, ganhou "Adicionar modelos" (`disposition-templates.ts` + bulk) e perdeu o campo/coluna "Ação"; field perdeu `field_key` da UI (identidade por `field_id`). `OptionsManager` mantido no field SELECT | ✅ | smoke CRUD dispo+field |
| **A6** | Aba Agentes vinculados — MultiSelect com bulk replace (`PUT /agents/`) + status (Pausar/Retomar/Inativar) | ✅ | 6 operações |
| **A7** | Aba Mailing. **Refinado pós-MVP:** tabela única `mailing-table.tsx` (1 linha/mailing, import inline + polling) substituiu `ListSection`/`ImportTable`/`ImportStatus`; criação unificada (some "Nova lista", `+ Novo mailing` faz tudo via wizard). + ImportErrorsDialog | ✅ | endpoint novo OK |
| **A8** | Wizard de import (Dialog + Tabs pill, 4 steps): `FileDropZone` (sem deps) → preview → mapping (auto-sugestão heurística + validação client) → activate (polling + KPIs). **Refinado pós-MVP:** estado client-side, upload temporário (`POST /dialer/uploads`) + finalize atômico (`POST /dialer/campaigns/{id}/imports`); mapping usa `field_id` | ✅ | end-to-end completo |

**Critério de "100% funcional" — atingido**: o admin consegue, sozinho, criar campanha → vincular agentes → configurar dispositions+fields → importar mailing → mapear → processar → ativar → ver discador ligando. Validado via smoke real com curl + `dialer:process-imports --once` no PR-A8.

### Componentes novos criados (candidatos a virar parte do design system futuramente)

| Componente | Onde | Quando promover |
|---|---|---|
| `FileDropZone` | `modules/dialer/imports/file-drop-zone.tsx` | Quando outra feature precisar de upload de arquivo |
| `KpiCard` (inline) | duplicado em `tab-overview.tsx` e `step-activate.tsx` | Quando aparecer 3º uso |
| `MailingTable` (tabela única + polling inline) | `modules/dialer/campaign-detail/mailing-table.tsx` | Quando outra feature tiver lista com processamento assíncrono. Substituiu `ImportStatus`/`ImportTable`/`ListSection`. |

### Endpoints novos no backend (adicionados durante o front)

| Endpoint | PR | Função |
|---|---|---|
| `GET /dialer/campaigns/{id}/imports` | A7 | Lista de mailings (1 linha/mailing) já com import inline + `can_activate` derivado. |
| `POST /dialer/uploads` | A8 | Upload temporário do arquivo; devolve `upload_ref` + colunas + preview (sem criar lista/import). |
| `POST /dialer/campaigns/{id}/imports` | A8 | Finalize atômico: cria lista + import a partir de `{name, upload_ref, mapping[]}` e dispara processamento. |
| `POST /dialer/campaigns/{id}/dispositions/bulk` | A5 | Copia modelos de tabulação selecionados para a campanha. |
| `GET /dialer/campaigns/{id}/leads/` | UX-2026-06-03 | Leads paginados da campanha; suporta `list_id`; eager-load `list:id,name`. |

### Descobertas críticas durante a implementação

Documentadas nas memórias do projeto. Os 5 gotchas que impactaram código:

1. **Trailing slash em coleções** (`/agents/`, `/dispositions/`, `/fields/`, `/lists/`) — sem o `/` → 404 silencioso. Memória `feedback_trailing_slash_routes`.
2. **Backend devolve `{data, count}` envelope** (não array direto) — tipos+hooks de sub-recurso ajustados no PR-A4.
3. **`useGenericData syncUrl=true` quebra paginação em Dialog** — não chegamos a usar paginação em dialog no MVP, mas vale lembrar.
4. **`Badge` catalogado NÃO tem variants semânticas** (success/warning/info/danger) — fallback para classes Tailwind inline (mesmo pattern de `pause-table`).
5. **`PageHeader.title` é `string`, não `ReactNode`** — usar `isLoading` prop em vez de meter `<SkeletonBar>` dentro.

### Pendências mapeadas (não bloqueantes; futuras)

| Pendência | Impacto | Quando atacar |
|---|---|---|
| `GET /dialer/campaigns/{id}/overview` (KPIs ao vivo) | Aba Visão geral mostraria leads na fila, sucesso hoje, taxa de esgotamento | Escopo B |
| `LeadActivationService.activated_by` é NULL | `PermissionMiddleware` ainda não expõe `user_id` no Controller | Sempre que tocar permissão |
| Drag-handle de reordenação (dispositions / fields) | Backend tem `PUT /reorder` mas UI usa só `display_order/field_order` ASC | Refinamento UX |
| Reativar lead `INVALID` manualmente | Requer botão "Reativar" + setar `queued_at=NULL` | Escopo C |
| Editar mapping de import existente | Hoje só cria de novo | Escopo C |
| Visualização do snapshot Redis do dialer no front | "Monitor ao vivo" do dialer já existe via blessed CLI | Escopo B |

### Próximos passos sugeridos

1. **Escopo B (acompanhamento ao vivo)** — Dashboard `/dialer`, KPIs em tempo real, drilldown de leads dentro da campanha, histórico de tabulações.
2. **Escopo C (correções operacionais)** — Reativar leads INVALID, editar mapping, ver gravação por attempt.
3. **Validação visual humana** — antes de escopo B, abrir cada tela no browser e confirmar UX. Smoke programático cobre HTTP+contratos, não UI.
