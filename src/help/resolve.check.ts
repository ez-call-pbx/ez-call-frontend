/**
 * Verificação executável da lógica de resolução (o frontend não tem test
 * runner; rode com `npx tsx src/help/resolve.check.ts`).
 *
 * @module help/resolve.check
 */
import assert from "node:assert/strict";
import { matchRouteKey } from "./resolve";

const KEYS = [
  "/call-center/agents",
  "/call-center/projects/[id]/summary",
  "/dialer/campaigns",
  "/dialer/campaigns/[id]",
  "/dialer/campaigns/[id]?tab=leads",
  "modal:campaign-form",
];

// rota estática
assert.equal(
  matchRouteKey("/call-center/agents", "", KEYS),
  "/call-center/agents",
);
// rota dinâmica
assert.equal(
  matchRouteKey("/call-center/projects/42/summary", "", KEYS),
  "/call-center/projects/[id]/summary",
);
// estática vence dinâmica quando ambas casariam o mesmo path
assert.equal(
  matchRouteKey("/dialer/campaigns", "", KEYS),
  "/dialer/campaigns",
);
// aba específica vence quando casa a aba atual
assert.equal(
  matchRouteKey("/dialer/campaigns/9", "?tab=leads", KEYS),
  "/dialer/campaigns/[id]?tab=leads",
);
// aba ausente → cai na chave genérica da página
assert.equal(
  matchRouteKey("/dialer/campaigns/9", "", KEYS),
  "/dialer/campaigns/[id]",
);
// aba diferente da cadastrada → também cai na genérica
assert.equal(
  matchRouteKey("/dialer/campaigns/9", "?tab=mailing", KEYS),
  "/dialer/campaigns/[id]",
);
// sem match
assert.equal(matchRouteKey("/inexistente", "", KEYS), null);
// chaves modal:* são ignoradas no match de rota
assert.equal(
  matchRouteKey("/call-center/agents", "", ["modal:campaign-form"]),
  null,
);

console.log("resolve.check.ts OK");
