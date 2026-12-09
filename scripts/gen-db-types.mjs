#!/usr/bin/env node
/**
 * Regenerate src/lib/database.types.ts from the LOCAL Supabase stack.
 *
 *   npm run types:db
 *
 * Supabase CLI 3.x dropped the file-output flag (`-o` is now a status format),
 * so types come from stdout (pinned to CLI 2.x, the generator the file was built with). They are written only after the CLI succeeds and
 * prints a real `Database` type, so a failed run never truncates the file.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const OUT = "src/lib/database.types.ts";

let ts;
try {
  ts = execFileSync("npx", ["--yes", "supabase@2", "gen", "types", "typescript", "--local"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    shell: process.platform === "win32",
    maxBuffer: 64 * 1024 * 1024,
  });
} catch {
  console.error("Type generation failed. Is the local stack running? npm run db:local:start");
  process.exit(1);
}

if (!/export type Database\b/.test(ts)) {
  console.error(`Unexpected CLI output; ${OUT} left unchanged.`);
  process.exit(1);
}

writeFileSync(OUT, ts.replace(/\r\n/g, "\n"));
console.info(`✓ ${OUT} regenerated (${ts.split("\n").length} lines)`);
