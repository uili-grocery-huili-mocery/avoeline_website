#!/usr/bin/env node
/**
 * Run a command against the LOCAL Supabase stack (Docker), never the cloud project.
 *
 *   npm run dev:local          → next dev on http://127.0.0.1:3000 with local DB/Auth/Storage
 *   npm run seed:local         → demo data into the local DB
 *
 * Reads URL + keys from `supabase status`, puts them in the child's environment
 * (process env beats .env.local in Next.js and dotenv), sets APP_ENV=local so mail
 * goes to the local sink, and refuses to run if the URL is not on this machine.
 * .env.local is never read for Supabase values here and never modified.
 */
import { execSync, spawn } from "node:child_process";

function localStatus() {
  let out;
  try {
    out = execSync("npx --yes supabase status -o env", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    console.error(
      "Local Supabase is not running. Start Docker Desktop, then: npm run db:local:start",
    );
    process.exit(1);
  }
  const env = {};
  for (const line of out.split(/\r?\n/)) {
    const m = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const cmd = process.argv.slice(2);
if (!cmd.length) {
  console.error("Usage: node scripts/with-local-supabase.mjs <command> [args…]");
  process.exit(1);
}

const s = localStatus();
const url = s.API_URL;
if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
  console.error(`Refusing to run: Supabase URL is not local (${url || "missing"}).`);
  process.exit(1);
}

const childEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: s.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: s.SERVICE_ROLE_KEY,
  APP_ENV: "local",
  NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
  // Platform mail stays local: no Resend key, so sends go to the dev sink/log.
  RESEND_API_KEY: "",
  // Every non-allowlisted send lands in the stack's Mailpit (UI: http://127.0.0.1:54324).
  MAILPIT_SMTP_URL: "smtp://127.0.0.1:54325",
  EMAIL_TEST_ALLOWLIST: "",
  // Local-only value so `npm run cron:once` / the runner can call /api/cron/* here; the
  // real CRON_SECRET in .env.local is never used against the local stack.
  CRON_SECRET: "local-only-cron-secret",
};

console.info(`→ local Supabase ${url} (Studio: ${s.STUDIO_URL || "http://127.0.0.1:54323"})`);
const child = spawn(cmd[0], cmd.slice(1), { stdio: "inherit", env: childEnv, shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
