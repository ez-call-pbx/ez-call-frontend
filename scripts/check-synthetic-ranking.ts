/**
 * Runnable assertions for buildRanking (this repo has no unit-test runner).
 * Run: npx tsx scripts/check-synthetic-ranking.ts
 */
import { buildRanking } from "../src/modules/common/synthetic-ranking/build-ranking";
import type { RankingMetric } from "../src/modules/common/synthetic-ranking/ranking-metrics";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

const rows = [
  { extension: "1001", name: "Joao", agent_name: "Joao", call_total: 10, billsec: 100, tma: 30 },
  { extension: "1002", name: "Ana", agent_name: "Ana", call_total: 0, billsec: 0, tma: 5 },
  { extension: "1003", name: "Bia", agent_name: "Bia", call_total: 20, billsec: 50, tma: 90 },
] as any;

const higher: RankingMetric = { key: "calls", label: "Chamadas", field: "call_total", format: "int", direction: "higher", excludeZeroCalls: false, color: "" };
const lowerAvg: RankingMetric = { key: "tma", label: "TMA", field: "tma", format: "duration", direction: "lower", excludeZeroCalls: true, color: "" };

// higher → desc by value
const a = buildRanking(rows, higher, "name");
assert(a.map((i) => i.extension).join(",") === "1003,1001,1002", "higher must sort desc by value");
assert(a[0].label === "1003 · Bia", "label is `ext · name`");

// lower + excludeZeroCalls → asc by value, zero-call ramal dropped
const b = buildRanking(rows, lowerAvg, "name");
assert(b.length === 2, "excludeZeroCalls drops call_total==0 rows");
assert(b.map((i) => i.extension).join(",") === "1001,1003", "lower must sort asc by value");

console.log("OK: buildRanking assertions passed");
