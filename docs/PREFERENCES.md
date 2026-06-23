# Preferências de UI por usuário

Sistema centralizado para persistir preferências de UI (filtros aplicados, visibilidade de blocos, ordenação, etc.) com namespace por usuário, tipagem forte e propagação automática entre componentes.

> **Quando usar:** qualquer estado de UI que o usuário escolhe e espera ver de novo na próxima visita — filtros de painel, toggles "exibir/ocultar", ordenação preferida, qual aba estava ativa.
>
> **Quando não usar:** estado efêmero (texto sendo digitado num input, "pending" do FilterDrawer antes de Aplicar, posição de scroll). Esse fica em `useState` local.

---

## TL;DR

```tsx
import { usePreference } from "@/lib/preferences";

const [filters, setFilters] = usePreference(
  "monitoring.queues.filters",
  DEFAULT_QUEUE_FILTERS,
);
```

Igual a `useState`, mas:
- Persiste por usuário no `localStorage`.
- Hidrata no primeiro render (sem flicker).
- Múltiplos consumers do mesmo path ficam em sync via EventTarget.

---

## Arquitetura

### Estrutura de chaves

```
pref.u_<jwt-uid>.<module>.<panel>.<key>
```

Exemplo real:
```
pref.u_1.monitoring.queues.filters
pref.u_1.monitoring.queues.kpiVisible
```

- `u_<uid>` — extraído do payload do JWT (`uid` no token EzCall). Estável entre logins do mesmo usuário, isolado entre usuários diferentes na mesma máquina.
- `<module>.<panel>.<key>` — caminho hierárquico declarado no schema.

### Diagrama

```
┌─────────────────────────────────────────────────┐
│  PreferenceProvider  (envolve toda a /protected) │
│  ─ lê uid do JWT no primeiro render             │
│  ─ polling 500ms detecta login/logout           │
└─────────────────┬───────────────────────────────┘
                  │ userId
                  ▼
┌─────────────────────────────────────────────────┐
│  preferences singleton                          │
│  ─ getPreference(path, fallback)                │
│  ─ setPreference(path, value) → emit change     │
│  ─ subscribePreference(path, handler)           │
└────┬────────────────────────────────────────────┘
     │
     ├─► PreferenceStorage (localStorage backend)
     │   Future: backend sync, IndexedDB, etc.
     │
     └─► EventTarget (pub/sub interno)
         Quem chama setPreference dispara
         re-render em todos os consumers do path.
```

### Componentes

| Arquivo | Responsabilidade |
|---|---|
| [`schema.ts`](../src/lib/preferences/schema.ts) | Schema tipado central + defaults consolidados. Fonte única de "o que existe". |
| [`storage.ts`](../src/lib/preferences/storage.ts) | Interface `PreferenceStorage` + `localStorageBackend`. Falha silenciosa em modo privado/quota cheia. |
| [`preferences.tsx`](../src/lib/preferences/preferences.tsx) | Singleton + `PreferenceProvider`. Pub/sub via EventTarget. |
| [`use-preference.ts`](../src/lib/preferences/use-preference.ts) | Hook React `[value, setValue]`. Lazy initial state. |
| [`index.ts`](../src/lib/preferences/index.ts) | Barrel — importe sempre por `@/lib/preferences`. |

---

## Adicionando uma nova preferência

### 1. Declare no schema

Em [`src/lib/preferences/schema.ts`](../src/lib/preferences/schema.ts), adicione a entrada na hierarquia:

```ts
export interface PreferenceSchema {
  monitoring: {
    // ... existentes ...
  };
  callcenter: {
    pauses: {
      sortOrder: "asc" | "desc";
      visibleColumns: string[];
    };
  };
}

export const PREFERENCE_DEFAULTS: PreferenceSchema = {
  // ... existentes ...
  callcenter: {
    pauses: {
      sortOrder: "asc",
      visibleColumns: ["name", "duration", "type"],
    },
  },
};
```

### 2. Use no componente

```tsx
import { usePreference } from "@/lib/preferences";

const [sortOrder, setSortOrder] = usePreference(
  "callcenter.pauses.sortOrder",
  "asc",
);
```

O tipo do valor é **inferido** do schema — TS pega digitação errada no path.

---

## Padrão: estado APLICADO vs PENDENTE

Painéis com `FilterDrawer` (Aplicar/Limpar) seguem o padrão:

```tsx
// `filters` (APLICADO) → persiste no storage, dirige a UI principal
const [filters, setFilters] = usePreference("path", DEFAULT);

// `pending` (EDITADO NO SHEET) → estado local efêmero
const [pending, setPending] = useState(filters);

// Sincroniza pending com filters em troca de login / sync externo
useEffect(() => {
  setPending(filters);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [filters]);

// Apply commita pending→filters (grava no storage)
<FilterDrawer
  onApplyFilters={() => setFilters(pending)}
  onClearFilters={() => {
    setPending(DEFAULT);
    setFilters(DEFAULT);
  }}
/>
```

---

## Padrão: KpiVisible

Toggle do KpiStrip no header dos painéis de monitoring:

```tsx
const [kpiVisible, setKpiVisible] = usePreference(
  "monitoring.queues.kpiVisible",
  true,
);
const toggleKpi = useCallback(
  () => setKpiVisible(!kpiVisible),
  [kpiVisible, setKpiVisible],
);
```

> **Não use** o hook legado `useKpiVisibility` dos `_shared/kpi-toggle-button` — ele grava em chave global `monitoring:kpi:<panel>` sem prefixo de usuário. Foi mantido por compat mas todos os 4 painéis de monitoring já migraram.

---

## Decisões de design

### Por que `uid` do JWT como prefixo?

**Considerados e descartados:**

1. **`useAdminAuth().user.id`** — `/auth/check` lê snapshot da sessão Redis e nem sempre devolve `id`. Durante o primeiro render, `user` é `null` → cai em `"anonymous"` → grava preferências com prefixo errado → perde estado na hidratação. Vide `feedback-cache-layers-to-check`.
2. **Hash do JWT inteiro** — muda a cada login (token regenerado), perderia preferências entre sessões.
3. **`payload.uid` do JWT** ✓ — estável entre logins do mesmo usuário, instantâneo no primeiro paint, EzCall já usa esse campo no token.

### Por que EventTarget em vez de Context com Map?

Context com `Map<path, value>` re-renderizaria TODOS os consumers a cada `setPreference` em qualquer chave. EventTarget é nativo, custo zero, e escala bem com muitas chaves — só os subscribers do path específico re-renderizam.

### Por que lazy initial state em `useState(() => getPreference(...))`?

Evita o anti-pattern `useState(fallback) + useEffect(() => setValue(stored))` que causa **um primeiro paint com o fallback** antes da hidratação. Em painéis onde a visibilidade depende do estado (ex.: "Selecione uma fila" se `queueIds = []`), esse paint inicial flickerava entre empty state e conteúdo. Lazy initial state lê do storage SÍNCRONO no primeiro render.

### Por que polling para detectar login/logout?

O token é gravado/removido em `localStorage` pelo `AdminAuthProvider`. Poderia usar `storage` event, mas ele só dispara em **outras abas**, não na própria. Polling de 500ms é suficiente (login é evento raro) e o custo é desprezível.

---

## Migração de chaves antigas

Painéis migrados (todos em `monitoring/`):

| Antes (localStorage) | Agora (usePreference) |
|---|---|
| `showIdle` | parte de `monitoring.<panel>.filters.idleEnabled` |
| `idleTimeFilter` | parte de `monitoring.<panel>.filters.idleMinutes` |
| `queues:selectedIds` | parte de `monitoring.queues.filters.queueIds` |
| `monitoring:kpi:<panel>` | `monitoring.<panel>.kpiVisible` |

> **Importante:** não há migração automática das chaves antigas. Usuários que tinham preferências em chaves legadas começam com defaults na nova estrutura. Aceitamos a perda — preferências são fáceis de reconfigurar e a migração automática adicionaria complexidade desproporcional.

---

## Limitações conhecidas

1. **Sem sync entre máquinas** — todo o storage é local. Para sync entre dispositivos, implementar `PreferenceStorage` que fala com API backend (interface já preparada).
2. **Sem versionamento de schema** — se um campo é removido/renomeado, dados antigos podem causar shape mismatch no TS (`as T`). Em produção, vale adicionar `schema.version` e migrate-on-read.
3. **localStorage tem ~5MB total** — não armazenar payloads grandes aqui. Use IndexedDB se precisar.

---

## Testando manualmente

Inspecione no DevTools (Application → Local Storage):

```
pref.u_<seu-uid>.monitoring.queues.filters
pref.u_<seu-uid>.monitoring.dashboard.filters
...
```

Para resetar tudo:

```js
Object.keys(localStorage)
  .filter(k => k.startsWith('pref.'))
  .forEach(k => localStorage.removeItem(k));
```

---

## Roadmap

- [ ] Migrar `useKpiVisibility` (`monitoring:kpi:*`) ou removê-lo.
- [ ] Backend storage opcional (sync entre máquinas para admins multi-device).
- [ ] Schema versioning + migrate-on-read.
- [ ] Estender para outros módulos: `callcenter`, `pbx`, `reports`.

Quando estender para um novo módulo, **siga o mesmo padrão**: declare no schema, use `usePreference("modulo.painel.chave", DEFAULT)`. Tipos derivam automaticamente.
