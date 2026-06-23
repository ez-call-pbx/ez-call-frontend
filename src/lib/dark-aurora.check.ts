/**
 * Test harness (no jest) — run with `npx tsx src/lib/dark-aurora.check.ts`.
 * Covers the pure decision logic + constants. DOM-bound functions
 * (applyDarkAurora/isDarkAuroraEnabled/resolveBaseDark) are validated via
 * Playwright in Task 4.
 */
import assert from "node:assert";
import {
  DARK_AURORA_KEY,
  DARK_AURORA_VALUE,
  shouldBeDark,
} from "./dark-aurora";

assert.equal(DARK_AURORA_KEY, "ezcall_skin");
assert.equal(DARK_AURORA_VALUE, "dark-aurora");

// Explicit base-theme preference wins over the OS setting.
assert.equal(shouldBeDark("dark", false), true, "pref dark → dark");
assert.equal(shouldBeDark("light", true), false, "pref light → light (ignores OS)");

// No stored preference → fall back to the OS preference.
assert.equal(shouldBeDark(null, true), true, "no pref + OS dark → dark");
assert.equal(shouldBeDark(null, false), false, "no pref + OS light → light");
assert.equal(shouldBeDark("", true), true, "empty string treated as unset → OS");

console.log("dark-aurora.check.ts OK");
