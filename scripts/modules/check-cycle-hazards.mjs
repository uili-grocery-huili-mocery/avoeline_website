#!/usr/bin/env node
/**
 * Import-cycle hazard check (Phase C).
 *
 * Module barrels (index/server/actions/ui) can join files into import cycles. A cycle
 * is harmless while imported bindings are only used inside functions (called later),
 * but a binding used at module load time — a top-level `const x = imported(...)`,
 * `class A extends Imported`, an object literal holding an imported value — can be read
 * before the other module has run, giving `undefined` or a TDZ ReferenceError at runtime.
 *
 * This finds strongly connected components of the value-import graph and, inside them,
 * every load-time use of a binding imported from another file in the same cycle.
 *
 *   node scripts/modules/check-cycle-hazards.mjs          fail on any hazard
 *   node scripts/modules/check-cycle-hazards.mjs --list   also print cycle sizes
 */
import { createRequire } from "node:module";
import { buildGraph, resolveSpec } from "./importGraph.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const args = new Set(process.argv.slice(2));

const graph = buildGraph();

// Tarjan SCC (iterative enough for this graph size)
let idx = 0;
const stack = [];
const onStack = new Set();
const index = new Map();
const low = new Map();
const comp = new Map();
const sccs = [];
function strong(v) {
  index.set(v, idx);
  low.set(v, idx);
  idx++;
  stack.push(v);
  onStack.add(v);
  for (const w of graph.get(v)?.deps ?? []) {
    if (!graph.has(w)) continue;
    if (!index.has(w)) {
      strong(w);
      low.set(v, Math.min(low.get(v), low.get(w)));
    } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
  }
  if (low.get(v) === index.get(v)) {
    const c = [];
    let w;
    do {
      w = stack.pop();
      onStack.delete(w);
      c.push(w);
    } while (w !== v);
    if (c.length > 1) {
      sccs.push(c);
      for (const f of c) comp.set(f, sccs.length - 1);
    }
  }
}
for (const v of graph.keys()) if (!index.has(v)) strong(v);

/** Identifiers used at module load time (outside function bodies). */
function loadTimeIdentifiers(sf) {
  const used = [];
  const visit = (node, deferred) => {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessor(node) ||
      ts.isSetAccessor(node) ||
      ts.isConstructorDeclaration(node)
    )
      deferred = true;
    // `class A extends B` evaluates B at load time (TS models it as a type node)
    if (
      ts.isExpressionWithTypeArguments(node) &&
      ts.isHeritageClause(node.parent) &&
      node.parent.token === ts.SyntaxKind.ExtendsKeyword &&
      ts.isClassLike(node.parent.parent)
    ) {
      visit(node.expression, deferred);
      return;
    }
    // type positions never run
    if (ts.isTypeNode(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node))
      return;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (!deferred && ts.isIdentifier(node)) {
      const p = node.parent;
      // skip property names in `a.b` (b) and object keys
      const isPropName =
        (p && ts.isPropertyAccessExpression(p) && p.name === node) ||
        (p && ts.isPropertyAssignment(p) && p.name === node) ||
        (p && ts.isVariableDeclaration(p) && p.name === node) ||
        (p && ts.isClassDeclaration(p) && p.name === node) ||
        (p && ts.isEnumDeclaration(p) && p.name === node) ||
        (p && ts.isEnumMember(p) && p.name === node) ||
        (p && ts.isPropertyDeclaration(p) && p.name === node);
      if (!isPropName) used.push({ name: node.text, pos: node.getStart(sf) });
    }
    // class property initialisers of static members run at load time; instance ones later
    if (ts.isPropertyDeclaration(node)) {
      const isStatic = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword);
      if (!isStatic) deferred = true;
    }
    ts.forEachChild(node, (c) => visit(c, deferred));
  };
  ts.forEachChild(sf, (c) => visit(c, false));
  return used;
}

const hazards = [];
for (const [file, node] of graph) {
  if (!comp.has(file)) continue;
  const c = comp.get(file);
  const sf = ts.createSourceFile(file, node.src, ts.ScriptTarget.Latest, true);
  // local name → resolved import file (value imports only)
  const imported = new Map();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !st.importClause || st.importClause.isTypeOnly) continue;
    const target = resolveSpec(file, st.moduleSpecifier.text);
    if (!target || comp.get(target) !== c) continue;
    const ic = st.importClause;
    if (ic.name) imported.set(ic.name.text, target);
    const nb = ic.namedBindings;
    if (nb && ts.isNamespaceImport(nb)) imported.set(nb.name.text, target);
    if (nb && ts.isNamedImports(nb))
      for (const el of nb.elements) if (!el.isTypeOnly) imported.set(el.name.text, target);
  }
  if (!imported.size) continue;
  for (const u of loadTimeIdentifiers(sf)) {
    const target = imported.get(u.name);
    if (!target) continue;
    const line = sf.getLineAndCharacterOfPosition(u.pos).line + 1;
    hazards.push(
      `${file}:${line}: "${u.name}" from ${target} is used at load time inside an import cycle`,
    );
  }
}

if (args.has("--list"))
  console.info(`Import cycles: ${sccs.length} (sizes ${sccs.map((c) => c.length).join(", ")})`);
if (hazards.length) {
  console.error(
    `Cycle hazards: ${hazards.length} load-time use(s) of a binding inside an import cycle:`,
  );
  for (const h of [...new Set(hazards)]) console.error(`  ${h}`);
  process.exit(1);
}
console.info(
  `Cycle hazards: ok — ${sccs.length} import cycle(s), no binding used at load time inside one.`,
);
