/**
 * Static import graph of src/ (Phase C). Shared by the module generator (transitive
 * server classification), the client-graph check and the import rewriter.
 *
 * Resolves `@/…` (repo root) and relative specifiers to files; ignores packages.
 * `import type` / `export type` are dropped — they do not reach the bundle.
 */
import fs from "node:fs";
import path from "node:path";

const EXT = [".ts", ".tsx", ".js", ".mjs"];

export function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name === ".next") continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) {
      out.push(p.split(path.sep).join("/"));
    }
  }
  return out;
}

export function resolveSpec(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) base = spec.slice(2);
  else if (spec.startsWith(".")) base = path.posix.join(path.posix.dirname(fromFile), spec);
  else return null;
  base = path.posix.normalize(base);
  for (const c of [base, ...EXT.map((e) => base + e), ...EXT.map((e) => `${base}/index${e}`)])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return null;
}

const typeNameCache = new Map();
/** Does `file` export `name` only as a type (type alias, interface, or `export type {}`)? */
function exportsAsType(file, name, depth = 0) {
  const key = `${file}#${name}`;
  if (typeNameCache.has(key)) return typeNameCache.get(key);
  let res = false;
  if (file && fs.existsSync(file) && depth < 4) {
    const src = fs.readFileSync(file, "utf8");
    const n = name.replace(/[$]/g, "\\$");
    if (new RegExp(String.raw`export\s+(declare\s+)?(type|interface)\s+${n}\b`).test(src))
      res = true;
    else if (new RegExp(String.raw`export\s+type\s*\{[^}]*\b${n}\b[^}]*\}`).test(src)) res = true;
    else if (
      !new RegExp(
        String.raw`export\s+(declare\s+)?(const|let|var|function|class|enum|async\s+function|default)\s+${n}\b`,
      ).test(src)
    ) {
      // follow `export { name } from "./x"` / `export * from "./x"` one hop at a time
      for (const m of src.matchAll(/export\s*(\*|\{([^}]*)\})\s*from\s*["']([^"']+)["']/g)) {
        const names = m[2]
          ? m[2].split(",").map((s) =>
              s
                .trim()
                .split(/\s+as\s+/)
                .pop(),
            )
          : null;
        if (names && !names.includes(name)) continue;
        const target = resolveSpec(file, m[3]);
        if (target && exportsAsType(target, name, depth + 1)) {
          res = true;
          break;
        }
      }
    }
  }
  typeNameCache.set(key, res);
  return res;
}

/**
 * Value imports/re-exports of a file (type-only ones removed). A named import without
 * `type` still counts as type-only when every name is exported as a type by its target,
 * because the compiler drops it (e.g. `import { ActionResult } from "@/src/lib/action"`).
 */
export function valueSpecifiers(src, fromFile = null) {
  const out = [];
  const re =
    /(?:^|[;\n])\s*(import|export)\s+(type\s+)?([^;'"]*?)\s*from\s*["']([^"']+)["']|(?:^|[;\n])\s*import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
  for (const m of src.matchAll(re)) {
    if (m[5]) out.push(m[5]);
    else if (m[6]) out.push(m[6]);
    else {
      if (m[2]) continue; // import type / export type
      const clause = (m[3] ?? "").trim();
      const inner = /^\{([^}]*)\}$/.exec(clause);
      if (inner) {
        const specs = inner[1]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const target = fromFile ? resolveSpec(fromFile, m[4]) : null;
        const allTypes = specs.every((s) => {
          if (/^type\s/.test(s)) return true;
          const name = s.split(/\s+as\s+/)[0].trim();
          return target ? exportsAsType(target, name) : false;
        });
        if (allTypes) continue;
      }
      out.push(m[4]);
    }
  }
  return out;
}

export const isClientFile = (src) =>
  /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(src);
export const isServerActionFile = (src) =>
  /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use server["']/.test(src);

/** Direct server markers: things that must never reach a browser bundle. */
export function directServerMarker(src) {
  if (/import\s+["']server-only["']/.test(src)) return "server-only";
  if (/from\s+["']@\/data\/supabase["']/.test(src)) return "@/data/supabase";
  if (/from\s+["']next\/headers["']/.test(src)) return "next/headers";
  return null;
}

/** Build { file → { src, deps[] } } for every TS file under the roots. */
export function buildGraph(roots = ["src", "data"]) {
  const files = roots.flatMap((r) => walk(r));
  const graph = new Map();
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const deps = [];
    for (const spec of valueSpecifiers(src, f)) {
      const r = resolveSpec(f, spec);
      if (r) deps.push(r);
    }
    graph.set(f, { src, deps });
  }
  return graph;
}

/**
 * Files whose value-import closure reaches a server marker. "use server" files are a
 * boundary (the client gets an RPC stub), so their deps do not propagate.
 */
export function serverReach(graph) {
  const memo = new Map();
  const visit = (f, stack) => {
    if (memo.has(f)) return memo.get(f);
    const node = graph.get(f);
    if (!node) return null;
    const direct = directServerMarker(node.src);
    if (direct) {
      memo.set(f, [f, direct]);
      return memo.get(f);
    }
    if (stack.has(f)) return null;
    stack.add(f);
    let found = null;
    for (const d of node.deps) {
      const dn = graph.get(d);
      if (dn && isServerActionFile(dn.src)) continue;
      const r = visit(d, stack);
      if (r) {
        found = [f, ...r];
        break;
      }
    }
    stack.delete(f);
    memo.set(f, found);
    return found;
  };
  return (f) => visit(f, new Set());
}

/** Every file reachable (value imports) from a 'use client' file, stopping at "use server". */
export function clientGraph(graph) {
  const seen = new Set();
  const stack = [...graph.entries()].filter(([, n]) => isClientFile(n.src)).map(([f]) => f);
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const d of graph.get(f)?.deps ?? []) {
      const dn = graph.get(d);
      if (!dn || isServerActionFile(dn.src)) continue;
      stack.push(d);
    }
  }
  return seen;
}
