#!/usr/bin/env node
/**
 * Job runner: calls each /api/cron/* route on its schedule (scripts/cron/jobs.mjs).
 *
 *   node scripts/cron/run.mjs                 # long-running (docker `worker` service)
 *   node scripts/cron/run.mjs --once          # every job once, then exit
 *   node scripts/cron/run.mjs --once email-outbox
 *
 * Env: APP_URL (default http://127.0.0.1:3000), CRON_SECRET (required; sent as a Bearer
 * header, never in the URL, never logged). Jobs never overlap with themselves; one
 * failing job does not stop the others.
 */
import { CRON_JOBS } from "./jobs.mjs";

const APP_URL = (
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "http://127.0.0.1:3000"
).replace(/\/+$/, "");
const SECRET = process.env.CRON_SECRET?.trim();
if (!SECRET) {
  console.error("CRON_SECRET is not set — refusing to run (the routes would answer 401).");
  process.exit(1);
}

const args = process.argv.slice(2);
const once = args.includes("--once");
const only = args.filter((a) => !a.startsWith("--"));
const jobs = CRON_JOBS.filter((j) => !only.length || only.includes(j.name));
if (!jobs.length) {
  console.error(`No such job. Known: ${CRON_JOBS.map((j) => j.name).join(", ")}`);
  process.exit(1);
}

const running = new Set();
const lastRun = new Map();

async function run(job) {
  if (running.has(job.name)) return;
  running.add(job.name);
  const started = Date.now();
  try {
    const res = await fetch(`${APP_URL}/api/cron/${job.name}`, {
      method: "GET",
      headers: { authorization: `Bearer ${SECRET}` },
      signal: AbortSignal.timeout(120_000),
    });
    const body = await res.text();
    const summary = body.length > 300 ? `${body.slice(0, 300)}…` : body;
    console.log(`[cron] ${job.name} ${res.status} ${Date.now() - started}ms ${summary}`);
    return res.ok;
  } catch (err) {
    console.error(`[cron] ${job.name} failed: ${err instanceof Error ? err.message : err}`);
    return false;
  } finally {
    lastRun.set(job.name, Date.now());
    running.delete(job.name);
  }
}

if (once) {
  const results = [];
  for (const job of jobs) results.push(await run(job));
  process.exit(results.every(Boolean) ? 0 : 1);
}

console.log(`[cron] runner → ${APP_URL} (${jobs.length} jobs)`);
const tick = () => {
  const now = Date.now();
  for (const job of jobs) {
    const last = lastRun.get(job.name) ?? 0;
    if (now - last >= job.every) void run(job);
  }
};
tick();
const timer = setInterval(tick, 15_000);
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    clearInterval(timer);
    console.log("[cron] stopping");
    process.exit(0);
  });
}
