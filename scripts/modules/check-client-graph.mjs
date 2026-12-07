#!/usr/bin/env node
/**
 * Client graph check (Phase C). Walks every value import reachable from a 'use client'
 * file (through barrels like a module's index.ts / ui.ts) and fails if it reaches code
 * that must stay on the server: `import "server-only"`, `@/data/supabase`, `next/headers`.
 * "use server" files are a boundary (the browser only gets an RPC stub).
 *
 * This is what `next build` would reject, checked statically so module barrels can be
 * used safely without running a build.
 *
 *   node scripts/modules/check-client-graph.mjs          fail on any leak
 *   node scripts/modules/check-client-graph.mjs --list   print the chain for each leak
 */
import { buildGraph, clientGraph, directServerMarker, isClientFile } from "./importGraph.mjs";

const args = new Set(process.argv.slice(2));
const graph = buildGraph();
const reachable = clientGraph(graph);

// For a readable report, find one path from a client entry to each leaking file.
const leaks = [...reachable].filter((f) => directServerMarker(graph.get(f).src));

function chainTo(target) {
  const prev = new Map();
  const queue = [...graph.entries()].filter(([, n]) => isClientFile(n.src)).map(([f]) => f);
  for (const q of queue) prev.set(q, null);
  while (queue.length) {
    const f = queue.shift();
    if (f === target) break;
    for (const d of graph.get(f)?.deps ?? []) {
      if (prev.has(d) || !reachable.has(d)) continue;
      prev.set(d, f);
      queue.push(d);
    }
  }
  const chain = [];
  for (let c = target; c; c = prev.get(c)) chain.unshift(c);
  return chain;
}

if (leaks.length) {
  console.error(`Client graph: ${leaks.length} server-only file(s) reachable from client code:`);
  for (const f of leaks) {
    console.error(`  ${f} (${directServerMarker(graph.get(f).src)})`);
    if (args.has("--list")) console.error(`    via ${chainTo(f).join("\n      → ")}`);
  }
  process.exit(1);
}
console.info(
  `Client graph: ok — ${reachable.size} files reachable from client code, none server-only.`,
);
