#!/usr/bin/env node
/**
 * Module boundary check (docs/architecture/modules.md).
 *
 * Rule: code outside src/features/<m>/ may import that module only through
 *   @/src/features/<m>/index | server | ui | module
 * Anything deeper (components/, *.service, actions/, logic files…) is a violation.
 * Relative imports that climb out of a module into another count too.
 *
 * Phase A runs against a baseline: existing violations are listed in
 * scripts/modules/boundary-baseline.json and only NEW ones fail. Phase C burns
 * the baseline down to zero, then `--strict` becomes the CI mode.
 *
 *   node scripts/modules/check-module-boundaries.mjs            # compare to baseline
 *   node scripts/modules/check-module-boundaries.mjs --update   # rewrite baseline (after a clean-up)
 *   node scripts/modules/check-module-boundaries.mjs --strict   # any violation fails
 *   node scripts/modules/check-module-boundaries.mjs --list     # print every violation
 */
import fs from "node:fs";
import path from "node:path";

const BASELINE = "scripts/modules/boundary-baseline.json";
const PUBLIC = new Set(["index", "server", "actions", "ui", "module"]);
const args = new Set(process.argv.slice(2));

function walk(d, out = []) {
  if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d)) {
    const p = path.join(d, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e)) out.push(p.split(path.sep).join("/"));
  }
  return out;
}

const owner = (file) => /^src\/features\/([^/]+)\//.exec(file)?.[1] ?? null;
const area = (file) => owner(file) ?? file.split("/").slice(0, 2).join("/");
const isTest = (file) => /(__tests__|\.test\.)/.test(file);

const files = ["src/features", "src/app", "src/shared_components", "src/lib", "src/services"]
  .flatMap((d) => walk(d))
  .filter((f) => !isTest(f));

const violations = [];
const importRe = /(?:from\s+|import\(\s*)["']([^"']+)["']/g;
for (const file of files) {
  const from = owner(file);
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(importRe)) {
    const spec = m[1];
    let target = null;
    if (spec.startsWith("@/src/features/")) target = spec.slice("@/src/features/".length);
    else if (spec.startsWith(".")) {
      const abs = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      if (abs.startsWith("src/features/")) target = abs.slice("src/features/".length);
    }
    if (!target) continue;
    const [to, ...rest] = target.split("/");
    if (!to || to === from) continue;
    const sub = rest.join("/").replace(/\.(tsx?|mjs)$/, "");
    if (!sub || PUBLIC.has(sub)) continue;
    violations.push({ from: area(file), to, file, spec });
  }
}

const counts = {};
for (const v of violations) {
  const k = `${v.from} -> ${v.to}`;
  counts[k] = (counts[k] || 0) + 1;
}

if (args.has("--list")) for (const v of violations) console.log(`${v.file}: ${v.spec}`);

if (args.has("--update")) {
  const sorted = Object.fromEntries(Object.entries(counts).sort());
  fs.writeFileSync(
    BASELINE,
    JSON.stringify({ total: violations.length, pairs: sorted }, null, 2) + "\n",
  );
  console.info(`Module boundaries: baseline written (${violations.length} violations).`);
  process.exit(0);
}

if (args.has("--strict")) {
  if (violations.length) {
    console.error(`Module boundaries: ${violations.length} violation(s). Run with --list.`);
    process.exit(1);
  }
  console.info("Module boundaries: ok (strict)");
  process.exit(0);
}

const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")).pairs : {};
const worse = Object.entries(counts).filter(([k, n]) => n > (base[k] ?? 0));
if (worse.length) {
  console.error("Module boundaries: new cross-module imports (use the module's index/server/ui):");
  for (const [k, n] of worse) {
    console.error(`  ${k}: ${n} (baseline ${base[k] ?? 0})`);
    for (const v of violations.filter((x) => `${x.from} -> ${x.to}` === k).slice(0, 5))
      console.error(`    ${v.file}: ${v.spec}`);
  }
  process.exit(1);
}
const better = Object.entries(base).filter(([k, n]) => (counts[k] ?? 0) < n).length;
console.info(
  `Module boundaries: ok — ${violations.length} known violation(s)` +
    (better ? `; ${better} pair(s) improved, run --update to lock it in` : ""),
);
