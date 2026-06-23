/**
 * Verificação de integridade do registro de ajuda.
 * Rode com `npx tsx src/help/registry.check.ts`.
 *
 * @module help/registry.check
 */
import assert from "node:assert/strict";
import { helpRegistry } from "./index";
import { homeHelp } from "./content/home";
import { pbxHelp } from "./content/pbx";
import { callCenterHelp } from "./content/call-center";
import { dialerHelp } from "./content/dialer";
import { queuesHelp } from "./content/queues";
import { monitoringHelp } from "./content/monitoring";
import { recordsHelp } from "./content/records";
import { settingsHelp } from "./content/settings";
import { operatorHelp } from "./content/operator";
import { modalsHelp } from "./content/modals";

const entries = Object.entries(helpRegistry);
assert.ok(entries.length > 0, "registro vazio");

for (const [key, entry] of entries) {
  assert.equal(
    entry.key,
    key,
    `entry.key ('${entry.key}') difere da chave do registro ('${key}')`,
  );
  assert.ok(entry.title?.trim(), `entry '${key}' sem title`);
  assert.ok(entry.overview?.trim(), `entry '${key}' sem overview`);
  assert.ok(
    key.startsWith("/") || key.startsWith("modal:"),
    `entry '${key}' com formato de chave inválido (deve começar com '/' ou 'modal:')`,
  );
}

// Colisão de chaves entre módulos: o spread silenciosamente sobrescreveria
// duplicatas. Soma das chaves por módulo deve bater com o tamanho final.
const modules = [
  homeHelp, pbxHelp, callCenterHelp, dialerHelp, queuesHelp,
  monitoringHelp, recordsHelp, settingsHelp, operatorHelp, modalsHelp,
];
const sum = modules.reduce((n, m) => n + Object.keys(m).length, 0);
assert.equal(
  sum,
  entries.length,
  "há chaves de ajuda duplicadas entre módulos",
);

console.log(`registry.check.ts OK — ${entries.length} entradas`);
