/**
 * Params estáticos para generateStaticParams das rotas dinâmicas no build de
 * export. Ids derivados das factories (auto-sincroniza com a seed canônica).
 *
 * @module lib/presentation/static-params
 */
import { datasets } from "./datasets";
import { factoryFor } from "./factories";

function rows(key: string): Record<string, unknown>[] {
  const f = factoryFor(key);
  return f ? (f() as Record<string, unknown>[]) : [];
}
function idField(key: string): string {
  const ds = Object.values(datasets).find((d) => d.key === key);
  return ds ? String(ds.idField) : "id";
}

export const demoAgentParams = () =>
  rows("call-center-agents").map((r) => ({ id: String(r[idField("call-center-agents")]) }));
export const demoProjectParams = () =>
  rows("call-center-projects").map((r) => ({ id: String(r[idField("call-center-projects")]) }));
export const demoDepartmentParams = () =>
  rows("pbx-departments").map((r) => ({ id: String(r[idField("pbx-departments")]) }));
export const demoExtensionParams = () =>
  rows("pbx-extensions").map((r) => ({ extension: String(r[idField("pbx-extensions")]) }));
export const demoQueueParams = () =>
  rows("queues").map((r) => ({ extension: String(r[idField("queues")]) }));
// Campanhas: o handler do dialer semeia 4 campanhas (ids 1..4).
// Confirmado via: grep -n "id:" src/lib/presentation/handlers/dialer.ts | head
// Resultado: CAMPAIGNS = [{id:1},{id:2},{id:3},{id:4}]
export const demoCampaignParams = () => ["1", "2", "3", "4"].map((id) => ({ id }));
