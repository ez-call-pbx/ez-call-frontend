/**
 * demo-dynamic — codemod transitório do build estático de apresentação.
 *
 * Alterna `export const dynamic` entre "force-dynamic" (build normal/dev, em
 * repouso) e "force-static" (necessário no `output: "export"`, que proíbe
 * force-dynamic). O Next exige que `dynamic` seja string LITERAL, então não dá
 * para condicionar por env no próprio arquivo — daí este swap no build.
 *
 * Escopo: apenas `src/app/(protected)` e `src/app/(agent)`. O route handler do
 * seed (`src/app/demo-data/[dataset]/route.ts`) usa force-static PERMANENTE e
 * fica FORA de escopo — nunca é tocado aqui.
 *
 * Uso (ver package.json → build:demo):
 *   node scripts/demo-dynamic.mjs static    # antes do build de export
 *   node scripts/demo-dynamic.mjs dynamic   # sempre depois (restaura repouso)
 *
 * @module scripts/demo-dynamic
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
if (dir !== "static" && dir !== "dynamic") {
  console.error("usage: node scripts/demo-dynamic.mjs static|dynamic");
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(__dirname, "..", "src", "app");
const SCOPES = ["(protected)", "(agent)"].map((s) => path.join(APP, s));

const FORCE_DYNAMIC = 'export const dynamic = "force-dynamic";';
const FORCE_STATIC = 'export const dynamic = "force-static";';
const [from, to] =
  dir === "static" ? [FORCE_DYNAMIC, FORCE_STATIC] : [FORCE_STATIC, FORCE_DYNAMIC];

let count = 0;
function walk(d) {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(e.name)) {
      const s = fs.readFileSync(p, "utf8");
      if (s.includes(from)) {
        fs.writeFileSync(p, s.split(from).join(to));
        count += 1;
      }
    }
  }
}
SCOPES.forEach(walk);
console.log(`[demo-dynamic] ${dir}: ${count} arquivos`);
