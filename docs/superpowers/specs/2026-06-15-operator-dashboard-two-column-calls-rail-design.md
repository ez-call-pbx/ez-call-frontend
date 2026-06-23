# Painel do Operador — Layout 2 colunas + rail de chamadas

> **Data:** 2026-06-15 · **Status:** design aprovado (aguardando revisão do spec) · **Repos:** `ez-call-frontend` (Fase 1 + 2), `ez-call-api` (Fase 2)

## Problema

O botão **"Minhas chamadas"** no topo do painel do operador (`operator-dashboard.tsx:202-213`) abre um SlideOver (`operator-calls-slideover.tsx`) que promete *todas as minhas chamadas*, mas só lista **chamadas do discador (dialer)**. O nome super-promete porque o dado está sub-escopado. Além disso:

- As **chamadas agendadas** (callbacks do discador) ficam escondidas atrás de um clique — são compromissos que o operador não pode esquecer, mas hoje não estão em evidência.
- Não existe lugar no painel para o **histórico das chamadas de hoje** (recebidas + originadas), só do discador.

## Objetivo

Reestruturar o corpo do painel em **duas colunas** sem perder nada do que já existe:

- **Coluna esquerda (~70%)** — tudo o que já temos (jornada, KPIs, resumo do dia, últimos eventos), intacto.
- **Rail direita (~30%, fixa/sticky)** — *coisas para agir agora*: no topo as **chamadas agendadas do dia**, abaixo a **lista das últimas chamadas de hoje**.

Princípio de IA: a coluna larga é onde se **analisa**; a rail é onde se **age**. A rail ser permanente é o que resolve o "não esquecer" — melhor que um badge atrás de aba/botão.

### Não-objetivos

- Não mexer no header (status/pausa/lista telefônica/menu) além de **remover o botão "Minhas chamadas"**.
- Não mexer no card de chamada entrante do discador (`DialerIncomingCard`), nos modais de bloqueio, nem no fluxo de tabulação em si.
- Fase 1 **não** cria endpoint novo — só relayouta. A unificação dos dados é Fase 2.

## Faseamento

| Fase | Escopo | Backend? |
|---|---|---|
| **Fase 1 — Layout** | Grid 70/30, container mais largo, rail com Agendadas (topo) + Últimas chamadas (6), "Ver todas" em Dialog. Aposenta botão + SlideOver. Lista alimentada pelo dado **existente** (`my-calls` do discador). | ❌ nenhum |
| **Fase 2 — Unificação** | Endpoint novo `GET /painel-agentes/calls/today` (call_processed + join discador), troca a fonte da lista + Dialog, filtro `Todas · Discador · Manuais`. | ✅ `ez-call-api` |

Fase 1 é entregável e validável sozinha (layout ao vivo via HMR/Playwright). Fase 2 só troca a fonte de dados de um componente já pronto.

---

## Fase 1 — Layout (frontend only)

### Container mais largo

Hoje header e main usam `max-w-7xl` (1280px). Para acomodar o 70/30 com folga, **alargar para `max-w-[1600px]`** (≈ +25% de área útil) — aplicado **tanto no header** (`operator-dashboard.tsx:189`) **quanto no main** (`:343`) para manterem alinhamento. Padding lateral preservado (`px-4 sm:px-6`).

### Estrutura do `<main>`

`operator-dashboard.tsx:343-423` deixa de ser `space-y-6` empilhado e vira grid:

```
<main class="max-w-[1600px] mx-auto px-4 sm:px-6 py-6
             grid grid-cols-1 gap-6
             xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">

  <div class="space-y-6">              ← COLUNA ESQUERDA (inalterada)
    <Card><ScheduleDisplay/></Card>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4"> 3 KPIs </div>
    <Card title="Jornada de Trabalho"><WorkJourneyChart/></Card>
    <DailySummary/>
    <Card title="Últimos Eventos"><LastEvents/></Card>
  </div>

  <aside class="xl:sticky xl:top-[88px] xl:self-start
                space-y-4 xl:max-h-[calc(100vh-104px)] xl:overflow-y-auto">
    <OperatorCallsRail .../>          ← RAIL NOVA
  </aside>

</main>
```

- **Breakpoint `xl` (≥1280px):** duas colunas, rail **sticky** logo abaixo do header (que é `sticky top-0`). A rail rola internamente se seu conteúdo passar da viewport.
- **< xl:** coluna única. **Agendadas sobem para o topo** (operador vê o compromisso primeiro), depois o dashboard, depois as últimas chamadas. Operadores usam desktop (workstation) — o empilhado é fallback; detalhe de `order` decidido na implementação.

### Componente novo: `OperatorCallsRail`

`src/modules/operator/operator-calls-rail.tsx` — compõe duas seções (não é um Card único):

1. **Agendadas (`ScheduledCallsPanel`)** no topo
   - Fonte: `useMyScheduledDialerCalls()` (existente, sem mudança).
   - Header da seção: `Agendadas · hoje (N)` + indicador `🔴 X atrasada(s)` quando há `overdue` — **substitui o badge** que ficava no botão removido. Vermelho só com atrasada; âmbar/neutro se todas futuras.
   - Linhas compactas: `hora · nome/telefone · campanha`; atrasada destacada.
   - Ações por linha **preservadas do SlideOver atual**: Discar (`make-call`), Desligar (`/hangup`), Tabular (abre `TabulationModal` source `callback`). Os handlers continuam **levantados na dashboard** e passados por props (mesma fiação que ia para o SlideOver).
   - Agendadas costumam ser poucas → lista rolável dentro da rail; sem "ver todas" próprio na Fase 1.

2. **Últimas chamadas de hoje (`TodayCallsPanel`)** abaixo
   - **Fase 1:** fonte = `useMyDialerCalls()` (existente) → mostra as **6 mais recentes**. Como hoje só temos dado do discador, todas saem com a tag `Discador` (honesto; recebidas/originadas chegam na Fase 2). Linhas compactas: `hora · ↘/↗ direção · nome/número · duração · tag origem`. Chamadas pendentes de tabulação ficam destacadas (âmbar + "Tabular").
   - **"Ver todas →"** abre `OperatorCallsDialog` (a lista completa paginada não cabe em 30%).

### Componente novo: `OperatorCallsDialog`

`src/modules/operator/operator-calls-dialog.tsx` — `Dialog` (centralizado, ~`max-w-2xl`) com a lista **completa e paginada** das chamadas de hoje.

- **Fase 1:** reusa `useMyDialerCalls(page)` (essencialmente o conteúdo "Chamadas" do antigo SlideOver, agora num Dialog roomier). Paginação via `Pagination`.
- **Fase 2:** troca para `useMyCallsToday(...)` + barra de filtro `Tabs variant="pill"`: `Todas · Discador · Manuais`. Player de gravação opcional aqui (há espaço; `fileId = uniqueid|linkedid`, reusa `AudioPlayButton` de `@/modules/common`).

### Remoções

- Botão **"Minhas chamadas"** + `pendingCount` badge (`operator-dashboard.tsx:202-213`).
- `<OperatorCallsSlideOver>` (`:428-433`) e o estado `callsOpen`/`setCallsOpen`.
- O arquivo `operator-calls-slideover.tsx` é **aposentado** (deletado) após a rail absorver suas duas seções e o Dialog absorver a lista paginada.

### Estados (loading / vazio)

- Cada seção da rail usa `SkeletonBar` no loading e `EmptyState` quando vazia ("Nenhuma chamada agendada para hoje" / "Nenhuma chamada hoje ainda"). **Nunca** `<div>Carregando…</div>` (regra do projeto).

---

## Fase 2 — Unificação dos dados (backend + troca de fonte)

### Endpoint novo

`GET /painel-agentes/calls/today?origin=all|dialer|manual&page=N&limit=20`

- Registrado no grupo `/painel-agentes` (`ez-call-api/App/Config/routes.php:552-586`), sob `AgentAuthMiddleware` (já aplicado ao grupo pai). Handler em `AgentPanelController` (ou `DialerTabulationController`), padrão `resolveAgent()` + `Paginate::shape()`.
- Resolve o agente → `extension` (`call_processed` indexa o agente por **ramal**, não por `agent_id`).

**Query base** (conn `data_reports`, tabela `call_processed`):

```
WHERE extension = :ext
  AND calldate >= :hoje00              -- início do dia em America/Sao_Paulo
  AND type IN ('INCOMING','OUTGOING','ANSWEREDINQUEUE','INTERNALIN','INTERNALOUT')
ORDER BY calldate DESC
```

`ABANDONEDINQUEUE`/`ABANDONEDINIVR` ficam **fora** (não há agente envolvido).

**Flag de discador (sem multiplicar linhas):** o LEFT JOIN direto em `dialer_campaign_call_attempts` por `(uniqueid = asterisk_uniqueid OR linkedid = asterisk_linkedid)` pode fan-out (várias tentativas casam um `linkedid`). Para evitar duplicar a chamada:

- `from_dialer` via `EXISTS (SELECT 1 FROM dialer_campaign_call_attempts dca WHERE dca.asterisk_uniqueid = cp.uniqueid OR dca.asterisk_linkedid = cp.linkedid)`.
- `campaign_name` / `lead_name` via subquery correlacionada que pega **uma** tentativa casada (ex.: `ORDER BY dca.id LIMIT 1`).

**Filtro `origin`:** `dialer` → só `from_dialer`; `manual` → só `NOT from_dialer`; `all` → sem filtro. (No banco, traduzir para a condição `EXISTS`/`NOT EXISTS`.)

### Shape da linha

```jsonc
{
  "id": 123,
  "calldate": "2026-06-15 09:12:30",
  "direction": "in",            // in = INCOMING/ANSWEREDINQUEUE/INTERNALIN ; out = OUTGOING/INTERNALOUT
  "type": "INCOMING",
  "peer_number": "1199...",     // recebida → src (quem ligou) ; originada → dst (quem recebeu)
  "duration": 95,
  "billsec": 42,                // tempo de conversa
  "disposition": "ANSWERED",
  "from_dialer": true,
  "campaign_name": "Cobrança Maio",   // null se manual
  "lead_name": "João Silva",          // null se manual
  "recording_file_id": "169...-uid"   // uniqueid|linkedid p/ player no Dialog
}
```

### Troca de fonte no frontend

- Novo hook `useMyCallsToday(origin, page)` em `src/hooks/` + `src/lib/api/*` (segue contrato paginado `{data, pagination}`).
- `TodayCallsPanel` (rail) passa a ler `useMyCallsToday('all', 1)` e renderiza as 6 primeiras.
- `OperatorCallsDialog` lê `useMyCallsToday(origin, page)` e ativa o filtro `Todas · Discador · Manuais`.
- O matcher de revalidação do `TabulationModal` (`operator-dashboard.tsx:449-456`) ganha a chave `/painel-agentes/calls/today` além das duas atuais.

### Caveat de freshness (documentar na UI)

`call_processed` é repovoado pelo `ez-call-report-generate` a cada ~10 min, então a lista de histórico tem **lag de até ~10 min** — uma chamada recém-encerrada pode não aparecer imediatamente. É o mesmo lag que todo o resto da camada de relatórios/resumos já aceita. As coisas que o operador age em tempo real (card de toque do discador, fluxo de tabulação) vêm de tabelas real-time e **não** são afetadas. Exibir um rótulo discreto na lista (ex.: "atualizado há X min") em vez de tentar ler CDR cru (`cdr_recents` não tem classificação de `type`).

---

## Arquivos

**Fase 1 (frontend):**
- `src/modules/operator/operator-dashboard.tsx` — grid 70/30, container 1600, remove botão + SlideOver + estado `callsOpen`, monta `<aside><OperatorCallsRail/></aside>`, mantém handlers de tabulação/discar/hangup levantados.
- `src/modules/operator/operator-calls-rail.tsx` — **novo** (compõe `ScheduledCallsPanel` + `TodayCallsPanel`).
- `src/modules/operator/operator-calls-dialog.tsx` — **novo** ("Ver todas").
- `src/modules/operator/operator-calls-slideover.tsx` — **deletado** (conteúdo migrado).

**Fase 2:**
- `ez-call-api/App/Config/routes.php` — rota nova no grupo `/painel-agentes`.
- `ez-call-api/App/Controller/AgentPanelController.php` (ou `DialerTabulationController.php`) — método `myCallsToday`.
- `src/hooks/use-my-calls-today.ts` + `src/lib/api/operator-calls.ts` — **novos**.
- `src/modules/operator/{operator-calls-rail,operator-calls-dialog}.tsx` — troca de fonte + filtro.

## Riscos / pontos de atenção

- **Sticky + altura:** a rail sticky precisa de `max-h`/`overflow-y-auto` para não estourar a viewport quando houver muitas agendadas; validar com lista longa.
- **Charts no 70%:** `WorkJourneyChart` e o `BarChart` do `DailySummary` precisam re-medir ao perder largura (de ~1280 cheio para ~70% de 1600 ≈ 1100px) — recharts `ResponsiveContainer` já cobre, mas validar no Playwright.
- **Fan-out do join (Fase 2):** usar `EXISTS` + subquery correlacionada, não LEFT JOIN direto, senão a chamada duplica por tentativa.
- **Lag ~10 min** explícito na UI (acima).
- **TypeScript limpo** (`npx tsc --noEmit`) é gate obrigatório; validação visual via Playwright em `localhost:88` (não 3000 — cookie EZCALL).

## Futuro (fora de escopo agora)

- Filtro por **direção** (Recebidas/Originadas) no Dialog, se sentirem falta (hoje vira só ícone na linha).
- Aumentar as 6 chamadas da rail (decisão deixada para depois).
- Player de gravação inline na rail (hoje só no Dialog).
