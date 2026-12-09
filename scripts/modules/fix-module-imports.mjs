#!/usr/bin/env node
/**
 * Phase C: rewrite deep cross-module imports to the module's public files.
 *
 *   import { X } from "@/src/features/hackathon/hackathon.service"
 *     → import { X } from "@/src/features/hackathon/server"
 *
 * Uses the export lines of each module's index.ts / server.ts / ui.ts (written by
 * generate-module-surface.mjs from these same imports). Only rewrites a statement when
 * every name it imports is public. Never points client code (anything reachable from a
 * 'use client' file) at server.ts.
 *
 *   node scripts/modules/fix-module-imports.mjs            dry run: counts by category
 *   node scripts/modules/fix-module-imports.mjs --write    rewrite
 *   node scripts/modules/fix-module-imports.mjs --write --server-only
 *        only rewrite files that are not reachable from client code
 */
import fs from "node:fs";
import path from "node:path";
import { buildGraph, clientGraph, isServerActionFile } from "./importGraph.mjs";

const args = new Set(process.argv.slice(2));
const ROOT = "src/features";
const PUBLIC = ["index", "server", "actions", "ui"];

// 1. feature → sub → name → { file, publicName, type }
const exportsOf = {};
for (const feat of fs.readdirSync(ROOT)) {
  for (const pub of PUBLIC) {
    const p = `${ROOT}/${feat}/${pub}.ts`;
    if (!fs.existsSync(p)) continue;
    const src = fs.readFileSync(p, "utf8");
    for (const m of src.matchAll(/export\s+(type\s+)?\{([^}]*)\}\s*from\s*["']\.\/([^"']+)["']/g)) {
      const sub = m[3].replace(/\.(tsx?)$/, "").replace(/\/index$/, "");
      for (let spec of m[2].split(",")) {
        spec = spec.trim();
        if (!spec) continue;
        const [orig, alias] = spec.split(/\s+as\s+/).map((s) => s.trim());
        const entry = { file: pub, publicName: alias ?? orig, type: Boolean(m[1]) };
        ((exportsOf[feat] ??= {})[sub] ??= {})[orig] ??= entry;
      }
    }
  }
}

/**
 * Public entry for a name: exact source file first; otherwise the one public export of
 * that name in the module (a file that re-exports it from elsewhere, e.g. a service
 * re-exporting a logic helper). Ambiguous names are not rewritten.
 */
function lookup(feat, sub, name) {
  const exact = exportsOf[feat]?.[sub]?.[name];
  if (exact) return exact;
  if (name === "default") return undefined;
  const hits = Object.values(exportsOf[feat] ?? {})
    .map((t) => t[name])
    .filter(Boolean);
  const uniq = new Set(hits.map((h) => `${h.file}:${h.publicName}`));
  return uniq.size === 1 ? hits[0] : undefined;
}
const tableFor = (feat, sub) => new Proxy({}, { get: (_, n) => lookup(feat, sub, String(n)) });

const graph = buildGraph();
const client = clientGraph(graph);

/** Files a module public file pulls into a bundle (stops at "use server" stubs). */
const closureMemo = new Map();
function closure(file) {
  if (closureMemo.has(file)) return closureMemo.get(file);
  const seen = new Set();
  const stack = [file];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const d of graph.get(f)?.deps ?? []) {
      const dn = graph.get(d);
      if (dn && !isServerActionFile(dn.src)) stack.push(d);
    }
  }
  closureMemo.set(file, seen);
  return seen;
}
/** Client code may use a barrel only if it brings nothing new into the browser bundle. */
const barrelAddsToClient = (feat, pub) =>
  [...closure(`${ROOT}/${feat}/${pub}.ts`)].some(
    (f) => !client.has(f) && !f.endsWith(`/${pub}.ts`),
  );
const owner = (f) => /^src\/features\/([^/]+)\//.exec(f)?.[1] ?? null;
const isTest = (f) => /(__tests__|\.test\.)/.test(f);

const stats = {};
const bump = (k) => (stats[k] = (stats[k] ?? 0) + 1);
let filesChanged = 0;

// The clause may not contain ; or quotes, so a match never runs from a side-effect
// import (`import "server-only";`) into the next statement.
const IMPORT_RE = /import\s+(type\s+)?([^;"']*?)\s+from\s+["']([^"']+)["'];?/g;

for (const [file, node] of graph) {
  if (!file.startsWith("src/") || isTest(file)) continue;
  const from = owner(file);
  const inClient = client.has(file);
  if (args.has("--server-only") && inClient) continue;
  let changed = false;
  const out = node.src.replace(IMPORT_RE, (whole, typeKw, clause, spec) => {
    // target module + sub path
    let target = null;
    if (spec.startsWith("@/src/features/")) target = spec.slice("@/src/features/".length);
    else if (spec.startsWith(".")) {
      const abs = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      if (abs.startsWith(`${ROOT}/`)) target = abs.slice(ROOT.length + 1);
    }
    if (!target) return whole;
    const [to, ...rest] = target.split("/");
    const sub = rest
      .join("/")
      .replace(/\.(tsx?)$/, "")
      .replace(/\/index$/, "");
    if (!to || to === from || !sub || PUBLIC.includes(sub) || sub === "module") return whole;

    const kind = `${inClient ? "client" : "server"}-importer`;
    const table = tableFor(to, sub);
    if (!table) {
      bump(`${kind}: sub not public`);
      return whole;
    }
    clause = clause.trim();
    if (/^\*\s+as\s/.test(clause)) {
      bump(`${kind}: namespace import`);
      return whole;
    }
    // split default + named
    let def = null;
    let named = [];
    const brace = clause.indexOf("{");
    if (brace >= 0) {
      const head = clause.slice(0, brace).replace(/,\s*$/, "").trim();
      if (head) def = head;
      named = clause
        .slice(brace + 1, clause.lastIndexOf("}"))
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else def = clause;

    const groups = {}; // public file → [{spec, type}]
    const add = (pub, s, isType) => (groups[pub] ??= []).push({ s, isType });
    if (def) {
      const e = table.default;
      if (!e) {
        bump(`${kind}: default not public`);
        return whole;
      }
      add(e.file, e.publicName === def ? def : `${e.publicName} as ${def}`, Boolean(typeKw));
    }
    for (const n of named) {
      const isType = Boolean(typeKw) || /^type\s/.test(n);
      const bare = n.replace(/^type\s+/, "");
      const [orig, local] = bare.split(/\s+as\s+/).map((s) => s.trim());
      const e = table[orig];
      if (!e) {
        bump(`${kind}: name not public`);
        return whole;
      }
      const pubSpec =
        e.publicName === (local ?? orig) ? e.publicName : `${e.publicName} as ${local ?? orig}`;
      add(e.file, pubSpec, isType || e.type);
    }
    const valueTargets = Object.entries(groups).filter(([, specs]) => specs.some((x) => !x.isType));
    if (inClient && valueTargets.some(([pub]) => pub === "server")) {
      bump(`${kind}: would point client code at server.ts (skipped)`);
      return whole;
    }
    if (
      inClient &&
      valueTargets.some(([pub]) => pub !== "actions" && barrelAddsToClient(to, pub))
    ) {
      bump(`${kind}: barrel would grow the browser bundle (skipped)`);
      return whole;
    }
    bump(`${kind}: rewritten → ${Object.keys(groups).sort().join("+")}`);
    changed = true;
    return Object.entries(groups)
      .map(([pub, specs]) => {
        const path_ = pub === "index" ? `@/src/features/${to}` : `@/src/features/${to}/${pub}`;
        const allTypes = specs.every((x) => x.isType);
        const list = specs.map((x) => (allTypes || !x.isType ? x.s : `type ${x.s}`)).join(", ");
        return `import ${allTypes ? "type " : ""}{ ${list} } from "${path_}";`;
      })
      .join("\n");
  });
  // Dynamic form: const { a, b: c } = await import("@/src/features/m/sub");
  const DYN_RE = /const\s*\{([^}]*)\}\s*=\s*await\s+import\(\s*["']([^"']+)["']\s*\)/g;
  const out2 = out.replace(DYN_RE, (whole, names, spec) => {
    let target = null;
    if (spec.startsWith("@/src/features/")) target = spec.slice("@/src/features/".length);
    if (!target) return whole;
    const [to, ...rest] = target.split("/");
    const sub = rest
      .join("/")
      .replace(/\.(tsx?)$/, "")
      .replace(/\/index$/, "");
    if (!to || to === from || !sub || PUBLIC.includes(sub) || sub === "module") return whole;
    const kind = `${inClient ? "client" : "server"}-importer (dynamic)`;
    const table = tableFor(to, sub);
    const parts = names
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => s.split(/\s*:\s*/));
    const entries = parts.map(([orig]) => table?.[orig]);
    if (!table || entries.some((e) => !e || e.type)) {
      bump(`${kind}: not public`);
      return whole;
    }
    const pubs = new Set(entries.map((e) => e.file));
    if (pubs.size !== 1) {
      bump(`${kind}: spans public files`);
      return whole;
    }
    const pub = [...pubs][0];
    if (inClient && (pub === "server" || (pub !== "actions" && barrelAddsToClient(to, pub)))) {
      bump(`${kind}: client-side (skipped)`);
      return whole;
    }
    bump(`${kind}: rewritten → ${pub}`);
    changed = true;
    const list = parts
      .map(([orig, local], i) => {
        const p = entries[i].publicName;
        const l = local ?? orig;
        return p === l ? p : `${p}: ${l}`;
      })
      .join(", ");
    const path_ = pub === "index" ? `@/src/features/${to}` : `@/src/features/${to}/${pub}`;
    return `const { ${list} } = await import("${path_}")`;
  });
  // Reroute: an import from a module's public path whose names live in a different
  // public file (e.g. server code asked of index.ts after a module was split).
  const pubOf = (feat, name) => {
    const files = new Set();
    for (const t of Object.values(exportsOf[feat] ?? {}))
      for (const e of Object.values(t)) if (e.publicName === name) files.add(e.file);
    return files;
  };
  const pubPath = (to, pub) =>
    pub === "index" ? `@/src/features/${to}` : `@/src/features/${to}/${pub}`;
  const PUB_SPEC = /^@\/src\/features\/([^/]+)(?:\/(index|server|actions|ui))?$/;
  const out3 = out2
    .replace(IMPORT_RE, (whole, typeKw, clause, spec) => {
      const m = PUB_SPEC.exec(spec);
      if (!m || m[1] === from || typeKw) return whole;
      const [, to, pubRaw] = m;
      const cur = pubRaw ?? "index";
      const brace = clause.indexOf("{");
      if (brace < 0 || clause.slice(0, brace).replace(/,\s*$/, "").trim()) return whole;
      const specs = clause
        .slice(brace + 1, clause.lastIndexOf("}"))
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const groups = {};
      for (const s of specs) {
        const name = s
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/)[0]
          .trim();
        const files = pubOf(to, name);
        let pub = cur;
        if (!files.has(cur) && files.size === 1) pub = [...files][0];
        (groups[pub] ??= []).push(s);
      }
      const keys = Object.keys(groups);
      if (keys.length === 1 && keys[0] === cur) return whole;
      if (inClient && keys.includes("server")) {
        bump("reroute: client code would need server.ts (skipped)");
        return whole;
      }
      bump(`reroute → ${keys.sort().join("+")}`);
      changed = true;
      return keys
        .map((pub) => `import { ${groups[pub].join(", ")} } from "${pubPath(to, pub)}";`)
        .join("\n");
    })
    .replace(
      /\(\s*await\s+import\(\s*["'](@\/src\/features\/[^"']+)["']\s*\)\s*\)\.(\w+)/g,
      (whole, spec, name) => {
        const m = PUB_SPEC.exec(spec);
        let to;
        let pub;
        if (m) {
          if (m[1] === from) return whole;
          to = m[1];
          const cur = m[2] ?? "index";
          const files = pubOf(to, name);
          if (files.has(cur) || files.size !== 1) return whole;
          pub = [...files][0];
        } else {
          // deep path: (await import("@/src/features/m/x.service")).name
          const [t, ...rest] = spec.slice("@/src/features/".length).split("/");
          if (t === from) return whole;
          const sub = rest
            .join("/")
            .replace(/\.(tsx?)$/, "")
            .replace(/\/index$/, "");
          const e = lookup(t, sub, name);
          if (!e || e.publicName !== name) return whole;
          to = t;
          pub = e.file;
          if (inClient && pub !== "actions" && pub !== "server" && barrelAddsToClient(to, pub))
            return whole;
        }
        if (inClient && pub === "server") return whole;
        bump(`reroute (dynamic) → ${pub}`);
        changed = true;
        return `(await import("${pubPath(to, pub)}")).${name}`;
      },
    );
  if (changed) {
    filesChanged++;
    if (args.has("--write")) fs.writeFileSync(file, out3);
  }
}

for (const [k, v] of Object.entries(stats).sort()) console.log(`${String(v).padStart(5)}  ${k}`);
console.log(`${args.has("--write") ? "rewrote" : "would rewrite"} ${filesChanged} files`);
