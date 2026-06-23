# Player + download de gravação na timeline do Lead 360 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar player de áudio + botão de download da gravação a cada tentativa na aba Histórico do Lead 360 (admin), reusando os componentes já existentes em `@/modules/common`.

**Architecture:** A tabela `dialer_campaign_call_attempts` já guarda `asterisk_uniqueid`/`asterisk_linkedid` (escritos pelo `ez-call-dialer`). O endpoint de attempts passa a expô-los (aliasados para `uniqueid`/`linkedid`); o tipo TS os declara; o `TimelineItem` monta o `fileId` (`` `${uniqueid}|${linkedid}` ``) e renderiza `AudioPlayButton`/`AudioDownloadButton`. Nenhum endpoint novo, nenhuma mudança no dialer Node.

**Tech Stack:** PHP 7.4 (Slim 4 + Eloquent), Next.js 14 + TypeScript, componentes de áudio já homologados nos Registros.

**Spec:** [`docs/superpowers/specs/2026-06-17-lead-history-recording-player-design.md`](../specs/2026-06-17-lead-history-recording-player-design.md)

## Global Constraints

- **Variáveis/identificadores em inglês; texto visível em PT-BR** (convenção do projeto).
- **Backend roda PHP 7.4** — NÃO usar sintaxe 8.x (`str_contains`, enum, named args, etc.).
- **Convenção do `fileId`:** `` `${uniqueid}|${linkedid}` `` — idêntica a `cc-analytic-table.tsx`/`call-record-table.tsx`. NÃO inventar formato.
- **`AudioPlayButton` retorna `null` quando `fileId` é vazio** (guarda interna `if (!fileId) return null`). Logo o estado "desabilitado" só é renderizável quando há `fileId`; tentativas sem `uniqueid`/`linkedid` simplesmente não mostram botões. **NÃO** alterar o componente compartilhado para contornar isso (risco aos Registros).
- **Gate frontend obrigatório:** `npx tsc --noEmit` sem erro após qualquer mudança.
- **Gate backend:** `php -l` no arquivo + restart do container `ez-call-api` (o `php -S` do dev não revalida bind mount de forma confiável — sintoma: edição confirmada mas request devolve comportamento antigo).
- **Commits:** o projeto mantém o trabalho "NÃO commitado" e a raiz não é repo git. **NÃO commitar automaticamente** — cada task termina em checkpoint de validação; commit só se o usuário pedir.
- **Acesso dev:** UI/API em `http://localhost:88`; login admin **admin / 123123**.

---

### Task 1: Backend — expor `uniqueid`/`linkedid` no endpoint de attempts

**Files:**
- Modify: `ez-call-api/App/Controller/DialerCampaignLeadController.php` (método `attempts()`, array do `->select([...])`, ~linha 412-417)

**Interfaces:**
- Consumes: tabela `dialer_campaign_call_attempts` (colunas `asterisk_uniqueid`, `asterisk_linkedid`, STRING(80) nullable — escritas pelo dialer Node).
- Produces: o JSON de `GET /dialer/campaigns/{id}/leads/{lead_id}/attempts` passa a incluir, por item, `uniqueid: string|null` e `linkedid: string|null` (consumidos pela Task 2).

- [ ] **Step 1: Verificar o estado atual (campo ausente)**

Descobrir um candidato de teste (campanha + lead com tentativa atendida e IDs presentes) — guarde esses ids para a Task 2:

```bash
# Use a senha do MySQL do .env-dev (var MYSQL_ROOT_PASSWORD do compose).
docker exec ez-call-mysql sh -lc \
  'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ezcall -N -e \
   "SELECT campaign_id, lead_id, asterisk_uniqueid, asterisk_linkedid, answered_at \
    FROM dialer_campaign_call_attempts \
    WHERE answered_at IS NOT NULL AND asterisk_uniqueid IS NOT NULL \
    ORDER BY id DESC LIMIT 5;"'
```

Expected: ≥1 linha com `asterisk_uniqueid`/`asterisk_linkedid` não-nulos. Se **zero linhas**, NÃO há nenhuma chamada do discador atendida no ambiente → pare e avise o usuário (a feature não tem como ser validada ao vivo sem dado; a mudança de código segue válida, mas o e2e da Task 2 fica bloqueado).

- [ ] **Step 2: Adicionar as 2 colunas aliasadas ao SELECT**

No método `attempts()`, dentro do array passado a `->select([...])`, acrescentar duas entradas (logo após `'talk_seconds', 'total_seconds', 'hangup_cause',`):

```php
      ->select([
        'id', 'campaign_id', 'lead_id', 'phone_id', 'agent_id', 'extension',
        'phone', 'phone_normalized', 'status', 'failure_reason', 'disposition_id',
        'recycle_id', 'started_at', 'answered_at', 'ended_at',
        'talk_seconds', 'total_seconds', 'hangup_cause',
        'asterisk_uniqueid as uniqueid',
        'asterisk_linkedid as linkedid',
      ])
```

- [ ] **Step 3: Lint + restart do container**

```bash
docker exec ez-call-api php -l /var/www/html/App/Controller/DialerCampaignLeadController.php
docker restart ez-call-api   # ~5s; obrigatório (php -S não revalida bind mount)
```

Expected: `No syntax errors detected` e o container volta a responder.

- [ ] **Step 4: Smoke — o campo agora aparece no JSON**

Logar e bater no endpoint com os ids descobertos no Step 1 (substitua `<CID>`/`<LID>`):

```bash
TOKEN=$(curl -s -X POST http://localhost:88/ezcall/api/auth/login/ \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"123123"}' \
  | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')

curl -s http://localhost:88/ezcall/api/dialer/campaigns/<CID>/leads/<LID>/attempts \
  -H "Authorization: Bearer $TOKEN" | grep -o '"uniqueid":[^,]*' | head
```

Expected: ao menos uma ocorrência `"uniqueid":"<algum-id>"` (não-null) para a tentativa atendida. Confirma que o contrato agora carrega os IDs.

- [ ] **Step 5: Checkpoint de validação**

Backend pronto. NÃO commitar (ver Global Constraints). Anote os ids `<CID>`/`<LID>` do lead atendido — a Task 2 os reusa no Playwright.

---

### Task 2: Frontend — tipo + botões de áudio na timeline

**Files:**
- Modify: `ez-call-frontend/src/types/dialer.ts` (`DialerLeadAttempt`, ~linha 818)
- Modify: `ez-call-frontend/src/modules/dialer/campaign-detail/lead-history-tab.tsx` (`TimelineItem`)

**Interfaces:**
- Consumes: o JSON do endpoint de attempts com `uniqueid`/`linkedid` (Task 1).
- Produces: UI final — par `[▶ ouvir] [⬇ baixar]` por tentativa na aba Histórico do Lead 360.

- [ ] **Step 1: Declarar os campos no tipo**

Em `src/types/dialer.ts`, dentro da interface `DialerLeadAttempt`, acrescentar duas linhas (logo após `hangup_cause: string | null;`):

```ts
  hangup_cause: string | null;
  uniqueid: string | null;
  linkedid: string | null;
  agent: DialerLeadAttemptAgent | null;
  disposition: Disposition | null;
```

- [ ] **Step 2: Importar os componentes de áudio no `lead-history-tab.tsx`**

Acrescentar `AudioPlayButton` e `AudioDownloadButton` ao import existente de `@/modules/common` (que hoje traz `EmptyState`):

```tsx
import { EmptyState, AudioPlayButton, AudioDownloadButton } from "@/modules/common";
```

- [ ] **Step 3: Montar o `fileId` e renderizar os botões no `TimelineItem`**

Dentro de `TimelineItem`, logo após a linha `const dur = answered ? ... ;`, calcular o `fileId`:

```tsx
  const answered = !!attempt.answered_at;
  const dur = answered ? `fala ${fmtDuration(attempt.talk_seconds)}` : fmtDuration(attempt.total_seconds);

  const fileId =
    attempt.uniqueid && attempt.linkedid
      ? `${attempt.uniqueid}|${attempt.linkedid}`
      : null;
```

Na linha de metadados (a `<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">`), depois do `<span>{dur}</span>`, adicionar o bloco dos botões empurrado para a direita:

```tsx
        <span>{dur}</span>
        {fileId && (
          <div className="ml-auto flex items-center gap-1">
            <AudioPlayButton
              fileId={fileId}
              disabled={!answered}
              title={`Gravação · ${attempt.phone}`}
            />
            <AudioDownloadButton fileId={fileId} disabled={!answered} />
          </div>
        )}
```

Comportamento resultante: tentativa **atendida** com IDs → botões ativos; tentativa com IDs mas **não atendida** (ex.: BUSY/NO_ANSWER que virou canal) → botões cinza com tooltip (sem gravação útil); tentativa **sem IDs** (originate falhou) → nenhum botão (guarda do componente).

- [ ] **Step 4: Gate TypeScript**

```bash
cd ez-call-frontend && npx tsc --noEmit
```

Expected: sem erros.

- [ ] **Step 5: Validação e2e (Playwright)**

Com o frontend dev rodando (já está, em `localhost:88`), validar via browser logado como admin (admin/123123):

1. Navegar para o detalhe da campanha `<CID>` → aba **Leads** → abrir o lead `<LID>` (o atendido descoberto na Task 1) → aba **Histórico**.
2. Confirmar que a tentativa **atendida** mostra `[▶]` e `[⬇]` **ativos**; clicar em `[▶]` abre o player flutuante e toca; o `[⬇]` aponta para `/files/download-record/...`.
3. Abrir um lead com tentativa **NO_ANSWER** (sem `answered_at`): confirmar que os botões aparecem **desabilitados** (cinza + tooltip "sem gravação") quando há IDs, ou não aparecem quando não há IDs.

Snapshot de acessibilidade + screenshot do card com os botões para registro.

- [ ] **Step 6: Checkpoint de validação**

Frontend pronto e validado ao vivo. NÃO commitar (ver Global Constraints) — reportar ao usuário o que mudou + resultado do Playwright e perguntar se deseja commitar.

---

## Notas de validação ao vivo (risco da spec)

A spec sinaliza que o discador tem 3 topologias (Preditivo/Automático/URA). O Step 5 da Task 2
valida o caminho mais provável de ter gravação (Preditivo atendido). Se ao tocar o player
der erro/404 para algum tipo específico (ex.: URA sem agente), isso confirma "sem gravação
para essa topologia" — comportamento aceitável (toast/desabilitado já cobre), NÃO é regressão.
Registrar qual topologia foi testada no checkpoint.
