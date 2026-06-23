# Sistema de Autorização (por Área)

> Modelo de autorização do EzCall v2. Granularidade **por área/módulo lógico**, não por verbo, porque as roles são fixas e definidas internamente (não há tenant configurando combinações).

## Princípios

1. **Áreas, não permissões granulares** — 10 chaves no catálogo, cada uma representando um módulo do sistema (`admin`, `callcenter`, `pbx`, `monitor`, etc.). Quem tem a área, pode tudo que ela engloba.
2. **Source of truth em código** — [`ez-call-api/App/Config/permissions.php`](../../ez-call-api/App/Config/permissions.php). Espelho TS em [`src/lib/permissions.ts`](../src/lib/permissions.ts) (só para autocomplete).
3. **Mapa role → áreas resolvido no login** — backend grava lista achatada em `sessions:<id>.permissions[]`. Frontend e middleware fazem `includes()`.
4. **Se precisar de granularidade fina**, adicionar uma chave específica pontual (ex.: `callcenter.delete`) sem mexer no resto. Não é necessário hoje.

## Catálogo (10 áreas)

| Área | O que cobre |
|---|---|
| `admin` | Usuários, roles, configurações administrativas |
| `system` | Logs, reload Asterisk, stats avançados |
| `callcenter` | Projetos, pausas, agentes, eventos, notificações |
| `pbx` | Departamentos, ramais |
| `queues` | Filas de atendimento |
| `monitor` | Painel de supervisão + telemetria AMI |
| `reports` | Todos os relatórios (CC, PBX, chamadas, SLA, pausas, desbloqueios) + gravações |
| `flows` | URA/IVR e áudios |
| `integrations` | Integrações externas |
| `phone-list` | Lista telefônica |

## Mapa role → áreas (estado atual)

| Role | Áreas |
|---|---|
| `ADMIN` | `*` (todas) |
| `MANAGER` | callcenter, pbx, queues, monitor, reports, flows, integrations, phone-list (= admin sem `admin` e `system`) |
| `COORDINATOR` | monitor, reports |
| `SUPERVISOR` | `*` (legada, sem seed atual; mantida para compat) |
| `AGENT` | N/A — usa `/painel-agentes` com auth próprio |

Para alterar: editar [`permissions.php`](../../ez-call-api/App/Config/permissions.php) + relogar usuários afetados.

### Descrições dos grupos na UI (select de Grupo do cadastro de usuário)

O select **Grupo** do cadastro/edição de usuário ([`src/modules/users/user-form.tsx`](../src/modules/users/user-form.tsx)) renderiza cada opção em **2 linhas** (label + descrição curta) via o suporte a `description` do `Select` ([`Form/Fields/Select.tsx`](../src/components/Form/Fields/Select.tsx) — `DescriptionItem`; a descrição aparece só no dropdown, não no gatilho). As descrições vivem em `ROLE_DESCRIPTIONS` (chaveadas pela **label** normalizada, pois as roles são fixas e não há tela de renomear; papel sem entrada → 1 linha):

| Grupo | Descrição exibida |
| --- | --- |
| Administrador | Controle total |
| Gerente | Relatórios, Cadastros/Registros e Monitoramento |
| Coordenador | Registros e Monitoramento |

**Validado ao vivo (Playwright, 2026-06-16)** que o gating do frontend **respeita** essas descrições: Gerente vê todas as seções exceto admin (Usuários) e system (Configurações) → bloqueado em `/users` ("Você não tem permissão"); Coordenador vê **só Registros + Monitoramento** → bloqueado em `/pbx/extensions`. **Gating do nav é hierárquico** — os submenus "Relatórios" ficam aninhados sob PABX/Call Center/Filas; como o Coordenador não tem essas áreas, os "Relatórios" somem e sobra só "Registros" (seção própria de `reports`), apesar de o Coordenador TER a área `reports`. Por isso a descrição "Registros e Monitoramento" é fiel.

## Como usar

### Em rotas backend (`routes.php`)

```php
// Middleware no grupo — todas as rotas filhas exigem a área.
$app->group('/pbx', function ($group) {
  $group->get('/departments/', [...]);
  $group->get('/extensions/', [...]);
})->add(new PermissionMiddleware('pbx'));

// OR de áreas — basta uma.
$app->group('/dashboards', function ($g) { /* ... */ })
  ->add(new PermissionMiddleware(['admin', 'callcenter', 'pbx', 'queues', 'monitor', 'reports']));

// Sub-rotas que pertencem a outra área separam do grupo pai:
// /callcenter/reports/* é `reports`, não `callcenter` — fica fora do grupo /callcenter.
$app->group('/callcenter/reports', function ($g) { /* ... */ })
  ->add(new PermissionMiddleware('reports'));
```

### Em UI (esconder/desabilitar)

```tsx
import { Can } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

<Can perm={PERMISSIONS.ADMIN}>
  <Button onClick={onDelete}>Excluir usuário</Button>
</Can>

<Can anyOf={[PERMISSIONS.CALLCENTER, PERMISSIONS.PBX]}>
  <ConfigButton />
</Can>
```

### Em rota/página inteira

```tsx
import { RequirePermission } from "@/components";

export default function UsersPage() {
  return (
    <RequirePermission perm={PERMISSIONS.ADMIN}>
      <UsersView />
    </RequirePermission>
  );
}
```

### Em lógica programática

```ts
const { hasPermission } = useAdminAuth();

const columns = [
  { id: "name", ... },
  ...(hasPermission(PERMISSIONS.ADMIN) ? [adminActionsColumn] : []),
];
```

### No sidebar (`config/nav.ts`)

```ts
{
  title: "PABX",
  requires: "pbx",
  items: [
    { label: "Departamentos", href: "/pbx/departamentos", icon: Building2 },
    // Item pode ter `requires` própria que sobrescreve:
    { label: "SLA", href: "/queues/sla", icon: Target, requires: "reports" },
  ],
}
```

## Invalidação

Mudou o mapa role → áreas? **Refazer login** dos usuários afetados — o snapshot Redis é recalculado nesse momento. Não há push de invalidação ativo.

## Middlewares de autorização

Há dois middlewares com escopos bem separados:

| Middleware | Onde se aplica | O que verifica |
|---|---|---|
| `PermissionMiddleware` | Todas as rotas administrativas (`/users`, `/callcenter`, `/pbx`, `/monitor`, etc.) | Sessão válida + usuário ativo no banco + área permitida |
| `AgentAuthMiddleware` | Apenas `/painel-agentes/*` (operador) | Sessão válida + role `AGENT` + agente ativo no banco |

`/auth/*` (login/logout/check/profile) não tem middleware de autorização — o `AuthMiddleware` global garante "tem sessão" e o login é público por nome de rota. Qualquer role autenticada acessa.

**Por que dois middlewares e não um?** AGENT é uma entidade independente: tabela própria, login próprio, sessão própria, e seu sistema de autorização é binário ("é AGENT logado e ativo? OK"). Misturar AGENT no mesmo middleware das áreas administrativas exigiria namespace ambíguo (`'AGENT'` é área ou role?) e tornaria a semântica menos clara.

## Coexistência com feature flags

`hasModule()` (feature flag do tenant via `Setting::getModules`) é **diferente** de área. Module = "essa feature está ativa nesta instalação". Área = "esse usuário pode usar". Coexistem no `NavGroup` (`module` + `requires`).

## Adicionando área nova

1. Adicionar entrada em `App/Config/permissions.php` → `catalog`.
2. Adicionar entrada em `App/Config/permissions.php` → `roles` (quem tem acesso).
3. Adicionar constante em `src/lib/permissions.ts`.
4. Aplicar `PermissionMiddleware('nova-area')` no grupo de rotas correspondente.
5. Refazer login dos usuários afetados.

## Por que área, e não permissão granular?

Decisão consciente baseada no perfil do EzCall:

- **Não é SaaS multi-tenant** — você decide as roles, não os clientes.
- **5-7 roles fixas no máximo.** Granularidade de 60+ permissões cobriria um espaço de decisão maior do que existe.
- **Diferenciação real entre roles é por módulo** ("manager vê cadastros, coordenador não"), não por verbo ("manager pode criar mas não deletar").
- **Adicionar granularidade depois é barato** — quando aparecer um caso real, adiciona uma chave específica ao catálogo.

A versão anterior usava ~63 permissões `modulo.recurso.acao`. Foi simplificada porque o custo de manutenção (sync manual PHP↔TS, decidir qual permissão usar em cada endpoint novo) não pagava o benefício (zero, já que MANAGER/COORDINATOR tinham wildcard `*` e ninguém usava a granularidade).

## Fases de evolução

| Fase | Status | O que entrega |
|---|---|---|
| 1 — Plumbing | ✅ feito | Catálogo + middleware + hook + `<Can>`/`<RequirePermission>`. |
| 2 — Aplicação por área | ✅ feito | 10 áreas. Todas as rotas (exceto `/auth` e `/painel-agentes`) gating via `PermissionMiddleware`. Sidebar dinâmica. Pages com gate. |
| 3 — Granularidade pontual | ⏳ sob demanda | Quando produto pedir "X não pode Y dentro da área Z", adicionar chave específica. **Sem trabalho prévio.** |
