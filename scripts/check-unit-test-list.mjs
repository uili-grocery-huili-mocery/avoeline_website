#!/usr/bin/env node
/**
 * Every file listed in `test:unit` must exist. `node --test` silently skips a missing
 * path, so a listed-but-missing test reads as coverage that never runs (2026-12-09 QA
 * found six, including the mail guard and registration-state edge tests).
 */
import { existsSync, readFileSync } from "node:fs";

const script = JSON.parse(readFileSync("package.json", "utf8")).scripts["test:unit"] || "";
const listed = (script.split(" --test ")[1] || "")
  .split(/\s+/)
  .filter((f) => /\.(m?[jt]s)$/.test(f));
const missing = listed.filter((f) => !existsSync(f));
if (missing.length) {
  console.error(
    `test:unit lists ${missing.length} file(s) that do not exist:\n  ${missing.join("\n  ")}`,
  );
  process.exit(1);
}
console.log(`Unit test list: ok — ${listed.length} file(s).`);
