/**
 * npm audit, osv-scanner, gitleaks — records results; exits 0 when tools missing.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditGate } from "./auditGate.mjs";
import { assertSecurityTarget } from "./guard.mjs";

const outDir = path.join(process.cwd(), "reports", "security");
mkdirSync(outDir, { recursive: true });

try {
  assertSecurityTarget({
    ...process.env,
    BASE_URL: process.env.BASE_URL || "http://127.0.0.1:3000",
  });
} catch (err) {
  writeFileSync(
    path.join(outDir, "deps.json"),
    JSON.stringify(
      { executed: false, reason: err instanceof Error ? err.message : String(err) },
      null,
      2,
    ),
  );
  process.exit(0);
}

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    shell: process.platform === "win32",
    timeout: opts.timeout ?? 90_000,
    ...opts,
  });
  return {
    cmd: [cmd, ...args].join(" "),
    status: result.status,
    error: result.error ? result.error.message : null,
    timedOut: result.signal === "SIGTERM" || result.error?.code === "ETIMEDOUT",
    stdout: (result.stdout || "").slice(0, 50_000),
    stderr: (result.stderr || "").slice(0, 20_000),
  };
}

const audit = run("npm", ["audit", "--json", "--audit-level=high"], { timeout: 120_000 });
let auditSummary = { available: !audit.error, status: audit.status };
let auditReport = null;
try {
  const parsed = JSON.parse(audit.stdout || "{}");
  auditReport = parsed;
  auditSummary = {
    available: true,
    status: audit.status,
    vulnerabilities: parsed.metadata?.vulnerabilities || parsed.vulnerabilities || null,
    high: parsed.metadata?.vulnerabilities?.high ?? null,
    critical: parsed.metadata?.vulnerabilities?.critical ?? null,
  };
} catch {
  auditSummary.rawTail = (audit.stdout || audit.stderr || "").slice(-2000);
}

const osv = run("osv-scanner", ["-r", ".", "--format", "json"], {
  cwd: process.cwd(),
});
const gitleaks = run(
  "gitleaks",
  [
    "detect",
    "--source",
    ".",
    "--report-format",
    "json",
    "--report-path",
    path.join(outDir, "gitleaks.json"),
    "-v",
  ],
  {
    cwd: process.cwd(),
  },
);

const status = {
  executed: true,
  npmAudit: auditSummary,
  osvScanner: {
    available: toolPresent(osv),
    status: osv.status,
    error: osv.error,
    stdoutTail: (osv.stdout || osv.stderr || "").slice(-3000),
  },
  gitleaks: {
    available: toolPresent(gitleaks),
    status: gitleaks.status,
    error: gitleaks.error,
    stdoutTail: (gitleaks.stdout || gitleaks.stderr || "").slice(-3000),
  },
};

function toolPresent(result) {
  if (result.error) return false;
  const text = `${result.stdout || ""}${result.stderr || ""}`;
  if (/not recognized|not found|ENOENT/i.test(text)) return false;
  return true;
}

// Gate: every high/critical advisory must be accepted (with a reason and a review-by
// date) in audit-allowlist.json. A new one, an expired one, or one that now has a normal
// fix fails the run. An unreadable audit report fails too, rather than passing silently.
const allowlist = JSON.parse(
  readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "audit-allowlist.json"),
    "utf8",
  ),
);
const gate = auditReport
  ? auditGate(auditReport, allowlist)
  : { ok: false, problems: ["npm audit output could not be read"], accepted: [] };
status.npmAudit.gate = gate;

writeFileSync(path.join(outDir, "deps.json"), JSON.stringify(status, null, 2));
console.log(JSON.stringify(status, null, 2));
if (gate.accepted.length) console.log(`Accepted advisories: ${gate.accepted.join(", ")}`);
for (const p of gate.problems) console.error(`::error::npm audit: ${p}`);
process.exit(gate.ok ? 0 : 1);
