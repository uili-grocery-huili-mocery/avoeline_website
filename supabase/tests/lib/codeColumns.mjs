/**
 * Columns the code names in literal Supabase calls, for checking against the migrated
 * schema (2026-12-09 QA). The service-role client is untyped, so a wrong column name only
 * fails at runtime — and PostgREST rejects the whole query or write. That is how task
 * saving, task submissions, judge invites, the outbox and several admin queues broke.
 *
 * Covers `.from(TABLES.X | "x").select("…")` (top-level columns) and
 * `.insert / .update / .upsert({ key: … })` object literals (top-level keys).
 */
import fs from "node:fs";
import path from "node:path";

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (!/node_modules|__tests__/.test(p)) walk(p, out);
    } else if (/\.(ts|tsx)$/.test(f.name) && !/\.test\.|database\.types/.test(f.name)) out.push(p);
  }
  return out;
}

function tablesMap(root) {
  const src = fs.readFileSync(path.join(root, "data/collections.ts"), "utf8");
  const map = {};
  for (const m of src.matchAll(/(\w+):\s*"(\w+)"/g)) map[m[1]] = m[2];
  return map;
}

function splitTop(body) {
  const parts = [];
  let depth = 0;
  let cur = "";
  let str = null;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (str) {
      cur += ch;
      if (ch === str && body[i - 1] !== "\\") str = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      str = ch;
      cur += ch;
      continue;
    }
    if ("{[(".includes(ch)) depth++;
    if ("}])".includes(ch)) depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  return parts;
}

function objectBody(src, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(openIdx + 1, i);
    }
  }
  return null;
}

/** [{ file, line, table, column, op }] for every literal column the code names. */
export function codeColumnRefs(root) {
  const TABLES = tablesMap(root);
  const refs = [];
  for (const file of walk(path.join(root, "src"))) {
    const src = fs.readFileSync(file, "utf8");
    const rel = path.relative(root, file).split(path.sep).join("/");
    const lineOf = (idx) => src.slice(0, idx).split("\n").length;

    const sel = /\.from\(\s*(?:TABLES\.(\w+)|"(\w+)")\s*\)\s*\.select\(\s*(["`])([^"`]*)\3/g;
    for (const m of src.matchAll(sel)) {
      const table = m[1] ? TABLES[m[1]] : m[2];
      if (!table || m[4].includes("${")) continue;
      for (let p of splitTop(m[4])) {
        p = p.trim();
        if (!p || p === "*" || p.includes("(")) continue;
        p = p
          .split(":")
          .pop()
          .trim()
          .split("->")[0]
          .trim()
          .replace(/::\w+$/, "");
        if (/^\w+$/.test(p))
          refs.push({ file: rel, line: lineOf(m.index), table, column: p, op: "select" });
      }
    }

    // Filters / ordering in the same chain (a bad column errors the whole query too).
    const chain =
      /\.from\(\s*(?:TABLES\.(\w+)|"(\w+)")\s*\)([\s\S]*?)(?=;|\n\s*\n|\.from\(|supabaseAdmin|\bawait\b|\breturn\b)/g;
    for (const m of src.matchAll(chain)) {
      const table = m[1] ? TABLES[m[1]] : m[2];
      if (!table) continue;
      const filt =
        /\.(eq|neq|gt|gte|lt|lte|in|is|like|ilike|contains|order|not)\(\s*["'](\w+)["']/g;
      for (const f of m[3].matchAll(filt)) {
        refs.push({ file: rel, line: lineOf(m.index), table, column: f[2], op: f[1] });
      }
    }

    const wr = /\.from\(\s*(?:TABLES\.(\w+)|"(\w+)")\s*\)\s*\.(insert|update|upsert)\(\s*\{/g;
    for (const m of src.matchAll(wr)) {
      const table = m[1] ? TABLES[m[1]] : m[2];
      if (!table) continue;
      const body = objectBody(src, m.index + m[0].length - 1);
      if (!body) continue;
      for (const part of splitTop(body)) {
        const km = /^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*(\w+)\s*:/.exec(part);
        if (km) refs.push({ file: rel, line: lineOf(m.index), table, column: km[1], op: m[3] });
      }
    }
  }
  return refs;
}
