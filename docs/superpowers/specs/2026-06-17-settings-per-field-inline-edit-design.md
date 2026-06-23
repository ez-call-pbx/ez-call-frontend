# Settings — edição por-campo (inline edit) na tela de Configurações

**Data:** 2026-06-17
**Escopo:** frontend-only (`ez-call-frontend`). Sem mudança em banco, backend ou contrato de API.
**Status:** design aprovado, pendente de implementação.

## Problema

A tela **Configurações do sistema** (`/settings`) agrupa settings por `prefix` (`module`,
`general`, `pause`, `dialer`). Cada prefixo é um `SettingsSectionCard` com um único par de
botões **Salvar / Cancelar** que salva em lote todos os campos alterados daquele prefixo.

Cenário relatado (prefixo `dialer`): o `trunk_prefix` é `required=1`, mas só é de fato
necessário quando se usa o modo **URA**. Ao tentar salvar a seção do discador com o
`trunk_prefix` vazio (ou ao limpá-lo), o salvamento **inteiro** falha — bloqueando até
edições válidas e independentes como `did` e `ura_min_answer_seconds`.

### Causa raiz

São **dois** defeitos, ambos no frontend:

1. **Batch-save aborta no primeiro erro.** `SettingsSectionCard.handleSave` faz
   `for (const s of changedSettings) await updateSetting(...)` em ordem de `position`.
   O `trunk_prefix` é `position 0` → salva primeiro → se o backend devolve
   `422 "Field is required"`, o `throw` aborta o loop e os campos seguintes nunca são
   salvos. Um campo inválido derruba os irmãos válidos. **Este é o efeito de "validação
   mútua / mesmo Form" percebido pelo usuário.**
2. **`required` é tratado como trava de seção**, não de campo. O `validateStandaloneField`
   marca o campo vermelho, mas é o batch-save que propaga o bloqueio para a seção toda.

O backend (`SettingController::update`) **já está correto**: valida por-id, por-campo, e a
obrigatoriedade real do `trunk_prefix` já é cobrada no lugar certo (ativação de campanha
URA → 422 se vazio). O conserto é puramente na orquestração de salvamento do frontend.

## Decisões tomadas (com o usuário)

- **Save por-campo**, mantendo o agrupamento visual por prefixo.
- **Remover os botões Salvar / Cancelar** de nível de seção.
- **Switch (Boolean):** alterar **persiste imediatamente** (com o `Confirm` existente no
  prefixo `module`).
- **Input / Number (String/Number):** nasce **read-only** + ícone de **lápis** (✏️); o
  lápis entra em modo edição e troca por **✓ (salvar o campo)** e **✕ (cancelar a edição)**.
- **Manter `required=1` do `trunk_prefix`** (e demais flags) — **sem mudança em banco**. A
  validação `required` passa a bloquear **apenas o próprio campo**, nunca os irmãos.

## Design

### Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/modules/settings/setting-field.tsx` | **Reescrita.** Cada campo passa a ser dono do próprio estado (modo view/edit, rascunho, saving, erro) e dispara seu próprio save. |
| `src/modules/settings/settings-section-card.tsx` | Remove `values`/`changedSettings`/`isSaving` e os botões Salvar/Cancelar. Vira layout (título + descrição + lista de `SettingField`) e repassa `onSave`/`onBeforeSave` por campo. |
| `src/views/Settings.tsx` | O `Confirm` do prefixo `module` migra de "antes do batch" para "ao togglar o switch" (continua sendo o gate de desligar módulo). |
| `src/hooks/use-settings.ts` | **Sem mudança** — `updateSetting(id, content)` já é por-id e faz `mutate("settings")`. |
| `src/modules/settings/prefix-metadata.ts` | **Sem mudança.** |
| Backend / DB | **Sem mudança.** |

### `SettingField` — máquina de estados por campo

Estado local do componente:

- `isEditing: boolean` (só para Input/Number)
- `draft: string` (valor em edição)
- `isSaving: boolean`
- `error: string | null` (erro de validação local ou mensagem do backend)

#### Boolean (Switch)

- Renderizado **sempre habilitado**, `controlled` (a prop `controlled` do `Switch` já existe
  exatamente para "decidir se a mudança acontece" — cancelar mantém o valor original).
  `checked` = `setting.content === "true"` (fonte de verdade = SWR).
- `onCheckedChange(next)` → chama `onSave(setting, next ? "true" : "false")`.
- Para o prefixo `module`, `onSave` passa antes pelo `onBeforeSave` (Confirm) injetado pela
  view; cancelar **não** persiste e, como o switch é `controlled` pelo valor persistido, ele
  permanece no estado original sem revert manual.
- `isSaving` desabilita o switch durante o PUT.
- **Polish opcional (não-bloqueante):** flip otimista para campos sem Confirm; hoje só
  `module` tem booleanos e o Confirm cobre a latência, então não é necessário na v1.

#### String / Number (Input / NumberInput)

Layout (refinado com o usuário): os botões de ação ficam **sobrepostos ao input**, no canto
direito, centralizados verticalmente — tanto o lápis quanto o ✓/✕. Para o overlay ser robusto
(o erro/label não deslocarem os botões), o `SettingField` renderiza **label e descrição por
fora** e usa o `Input`/`NumberInput` do catálogo "pelado" (sem `label`/`helpTip`/`required`
próprios) dentro de um wrapper `relative`; os botões são `absolute right-1.5 top-1/2
-translate-y-1/2`. A validação `required` e o erro são feitos pelo próprio `SettingField`.

- **Modo view (default):** input **desabilitado** mostrando o valor, com o botão **✏️ (lápis)**
  sobreposto à direita. `altText="Editar"` (Tooltip + `aria-label` via `Button`).
- **Modo edit:** input habilitado e focado (via `key` que força remount → `autoFocus`
  dispara); à direita, **✓** (`altText="Salvar"`) e **✕** (`altText="Cancelar edição"`).
- **Entrar em edição:** `draft = setting.content`, `isEditing = true`.
- **Salvar (✓):**
  1. valida `required` localmente (`setting.required && !draft.trim()` → `setError("Campo
     obrigatório")`, permanece em edição). `maxLength` continua no input.
  2. `await onSave(setting, draft)`. Sucesso → `isEditing = false`, `error = null` (SWR
     `mutate` atualiza `setting.content`). Falha → `setError(mensagem do backend)`, permanece
     em edição.
- **Cancelar (✕):** `isEditing = false`, descarta `draft`, `error = null`.
- **Teclado:** `Enter` = salvar, `Esc` = cancelar (além dos botões).
- O erro fica **inline, só nesse campo** (substitui a linha de descrição) — não afeta os irmãos.

### `SettingsSectionCard`

- Remove todo o estado de batch (`values`, `changedSettings`, `isDirty`, `isSaving`,
  `handleSave`, `handleCancel`) e os botões.
- Mantém o layout em grid 2 colunas (título/descrição à esquerda, lista de campos à direita).
- Recebe e repassa para cada `SettingField`:
  - `onSave(setting, content): Promise<void>` — wrapper sobre `updateSetting` que lança em erro
    (o campo captura e exibe).
  - `onBeforeSave(prefix, setting): Promise<boolean>` — gate opcional (Confirm do `module`).

### `Settings.tsx` — Confirm do `module` por-switch

- O `Confirm` deixa de envolver o lote e passa a ser disparado quando um switch do prefixo
  `module` é togglado. A mensagem se ajusta para um único setting (em vez de lista).
- Mecânica idêntica à atual (`Promise` + `confirmResolveRef`), só que ancorada em um setting:
  `onBeforeSave("module", setting)` resolve `true`/`false` conforme o usuário confirma/cancela.

## O que NÃO muda

- Schema/flags de settings no banco (`required` do `trunk_prefix` continua `1`).
- `SettingController::update` (já valida por-campo).
- `use-settings.ts`, `prefix-metadata.ts`, `types/setting.ts`.
- Seção "Saúde do processamento" (`ProcessingHealthSection`) — fora de escopo.

## Validação

- **`npx tsc --noEmit`** limpo (gate obrigatório).
- **Playwright (login admin):**
  1. Editar `ura_min_answer_seconds` com `trunk_prefix` preenchido → salva isolado; demais
     campos intactos. *(cenário original do usuário)*
  2. Entrar em edição do `trunk_prefix`, apagar, ✓ → erro inline "Campo obrigatório" só nele;
     `did`/`ura_min_answer_seconds` permanecem com seus valores e salváveis.
  3. ✕ no modo edição → reverte para o valor persistido, volta a read-only.
  4. Togglar um switch de `module` → `Confirm` → confirmar salva; cancelar mantém o estado.

## Riscos / atenção

- **Confirm do `module`:** preservar o gate é obrigatório (desligar módulo esconde abas para
  todos). Cobrir no Playwright (item 4).
- **Acessibilidade:** `aria-label` nos botões de ícone (lápis/✓/✕) + `Tooltip` (padrão do
  catálogo, ex.: ação "Remover" em queue-members).
- **Modo view = input `disabled`** (decisão do usuário) — aceitável visualmente; validado ao vivo.
- **Latência percebida no switch:** com `controlled`, o switch só reflete após o PUT; aceitável
  porque o único caso atual (`module`) tem `Confirm` cobrindo a latência. Otimismo fica como
  polish futuro.
- **Documentação:** atualizar o JSDoc dos componentes e, se aplicável, uma nota no
  `AGENTS.md`/`CLAUDE.md` do front sobre o padrão inline-edit de Settings.
