#!/usr/bin/env node
/**
 * UI kit check (Phase U, docs/architecture/theme.md §UI kit).
 *
 * Pages and feature components should use the kit in src/shared_components/ui
 * (PageShell, PageHeader, Card/CardBody, DetailCard, Heading, Eyebrow, Muted…)
 * rather than writing the same class strings out again. Existing hand-written
 * copies are recorded per file in scripts/ui/ui-kit-baseline.json; a file that
 * gains MORE of them fails. Burn the baseline down with --update after clean-ups.
 *
 *   node scripts/ui/check-ui-kit.mjs            compare to baseline
 *   node scripts/ui/check-ui-kit.mjs --update   rewrite baseline
 *   node scripts/ui/check-ui-kit.mjs --list     print every hit
 */
import fs from "node:fs";
import path from "node:path";

const BASELINE = "scripts/ui/ui-kit-baseline.json";
const KIT = "src/shared_components/ui/";
const args = new Set(process.argv.slice(2));

/** rule → [regex, what to use instead] */
const RULES = {
  card: [/rounded-(?:lg|xl|2xl) border border-line bg-paper/g, "Card / CardBody / DetailCard"],
  heading: [
    /<h[1-4]\s+className="[^"]*\bfont-display\b/g,
    "Heading (or PageHeader for page titles)",
  ],
  eyebrow: [/text-2xs font-medium uppercase/g, "Eyebrow"],
  pagePadding: [/px-4 py-8 sm:px-6 lg:px-8/g, "PageShell"],
};
/** Always an error: the old kit was merged into src/shared_components/ui. */
const LEGACY_KIT = /from\s+["']@\/(?:src\/)?components(?:\/|["'])/;

function walk(d, out = []) {
  if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__") continue;
      walk(p, out);
    } else if (/\.tsx?$/.test(e.name)) out.push(p.split(path.sep).join("/"));
  }
  return out;
}

const counts = {}; // file -> rule -> n
const hits = [];
const legacy = [];
for (const file of walk("src")) {
  const src = fs.readFileSync(file, "utf8");
  if (LEGACY_KIT.test(src)) legacy.push(file);
  if (file.startsWith(KIT)) continue;
  for (const [rule, [re]] of Object.entries(RULES)) {
    const n = (src.match(re) ?? []).length;
    if (!n) continue;
    (counts[file] ??= {})[rule] = n;
    hits.push(`${file}: ${rule} ×${n}`);
  }
}

if (args.has("--list")) for (const h of hits) console.log(h);

if (legacy.length) {
  console.error(
    "UI kit: imports from the removed src/components kit — use src/shared_components/ui:",
  );
  for (const f of legacy) console.error(`  ${f}`);
  process.exit(1);
}

const total = (c) =>
  Object.values(c).reduce((s, r) => s + Object.values(r).reduce((a, b) => a + b, 0), 0);

if (args.has("--update")) {
  const sorted = Object.fromEntries(Object.entries(counts).sort());
  fs.writeFileSync(
    BASELINE,
    JSON.stringify({ total: total(counts), files: sorted }, null, 2) + "\n",
  );
  console.info(`UI kit: baseline written (${total(counts)} hand-written copies).`);
  process.exit(0);
}

const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")).files : {};
const worse = [];
for (const [file, rules] of Object.entries(counts))
  for (const [rule, n] of Object.entries(rules)) {
    const was = base[file]?.[rule] ?? 0;
    if (n > was) worse.push(`  ${file}: ${rule} ${n} (baseline ${was}) → use ${RULES[rule][1]}`);
  }
if (worse.length) {
  console.error("UI kit: new hand-written UI patterns (use the kit in src/shared_components/ui):");
  for (const w of worse) console.error(w);
  process.exit(1);
}
const now = total(counts);
const was = total(base);
console.info(
  `UI kit: ok — ${now} known hand-written copies` +
    (now < was ? `; down from ${was}, run --update to lock it in` : ""),
);
