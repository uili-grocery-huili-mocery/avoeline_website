/**
 * P12 · Pure parts of the check-in burst harness: safety gate, scan plan, and the
 * correctness verdict. Unit-tested in tests/load/__tests__/checkinBurst.logic.test.ts.
 */

export type BurstConfig = {
  scanners: number;
  scansPerSecond: number;
  durationSec: number;
  doubleScanRate: number;
};

export const DEFAULT_BURST: BurstConfig = {
  scanners: 20,
  scansPerSecond: 5,
  durationSec: 10,
  doubleScanRate: 0.3,
};

const BLOCKED_HOSTS = new Set(["avoeline.aroxes.com"]);

/** Throws unless APP_ENV=local and the Supabase URL is on the local allowlist. */
export function assertLocalSupabase(env: Record<string, string | undefined>): {
  supabaseHost: string;
} {
  const appEnv = (env.APP_ENV || "").trim().toLowerCase();
  if (appEnv !== "local") throw new Error(`Refusing: APP_ENV must be local (got "${appEnv}")`);
  if (env.CHECKIN_BURST_RESET !== "1") {
    throw new Error(
      "Refusing: set CHECKIN_BURST_RESET=1 (the harness un-checks-in the event's tickets first)",
    );
  }
  let host: string;
  try {
    host = new URL(String(env.NEXT_PUBLIC_SUPABASE_URL || "")).hostname.toLowerCase();
  } catch {
    throw new Error("Refusing: NEXT_PUBLIC_SUPABASE_URL is not a URL");
  }
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".supabase.co")) {
    throw new Error(`Refusing: ${host} is not a local Supabase`);
  }
  const allow = (env.TEST_HOST_ALLOWLIST || "localhost,127.0.0.1")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!allow.some((a) => host === a || host.endsWith(`.${a}`))) {
    throw new Error(`Refusing: ${host} is not on TEST_HOST_ALLOWLIST`);
  }
  return { supabaseHost: host };
}

/** Deterministic PRNG so a failing run can be replayed with the same SEED. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type PlannedScan = { atMs: number; scanner: number; ticket: string; double: boolean };

/**
 * Every scanner fires `scansPerSecond` for `durationSec`. Tickets are handed out in a
 * shuffled order (like a queue at the door), wrapping around so late scans re-hit
 * early tickets; `double` scans fire a second, simultaneous scan of the same ticket.
 */
export function planScans(tickets: string[], cfg: BurstConfig, seed = 1): PlannedScan[] {
  if (!tickets.length) return [];
  const rand = mulberry32(seed);
  const order = [...tickets];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const out: PlannedScan[] = [];
  const interval = 1000 / cfg.scansPerSecond;
  const perScanner = Math.floor(cfg.durationSec * cfg.scansPerSecond);
  let next = 0;
  for (let k = 0; k < perScanner; k++) {
    for (let s = 0; s < cfg.scanners; s++) {
      const ticket = order[next % order.length]!;
      next += 1;
      out.push({
        atMs: Math.round(k * interval),
        scanner: s,
        ticket,
        double: rand() < cfg.doubleScanRate,
      });
    }
  }
  return out;
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

export type ScanOutcome = { ticket: string; kind: string; ms: number; error?: string };

export type BurstVerdict = {
  ok: boolean;
  scans: number;
  distinctTickets: number;
  wins: number;
  already: number;
  errors: number;
  p50: number;
  p95: number;
  problems: string[];
};

/**
 * Exactly-once: every scanned ticket won exactly once, the database shows each as
 * checked in once (one new checked_in history entry), and nothing errored.
 */
export function verdict(
  outcomes: ScanOutcome[],
  db: { ticket: string; checkedIn: boolean; newCheckInEntries: number }[],
  maxP95Ms = 2000,
): BurstVerdict {
  const problems: string[] = [];
  const scanned = new Set(outcomes.map((o) => o.ticket));
  const winsByTicket = new Map<string, number>();
  for (const o of outcomes) {
    if (o.kind === "changed") winsByTicket.set(o.ticket, (winsByTicket.get(o.ticket) ?? 0) + 1);
  }
  for (const t of scanned) {
    const w = winsByTicket.get(t) ?? 0;
    if (w !== 1) problems.push(`ticket ${t}: ${w} winning scans (expected 1)`);
  }
  const dbBy = new Map(db.map((r) => [r.ticket, r]));
  for (const t of scanned) {
    const r = dbBy.get(t);
    if (!r?.checkedIn) problems.push(`ticket ${t}: not checked in in the database`);
    else if (r.newCheckInEntries !== 1) {
      problems.push(`ticket ${t}: ${r.newCheckInEntries} check-in history entries (expected 1)`);
    }
  }
  const errors = outcomes.filter((o) => o.kind === "error");
  if (errors.length) problems.push(`${errors.length} scans errored (first: ${errors[0]!.error})`);
  const ms = outcomes.map((o) => o.ms);
  const p95 = percentile(ms, 95);
  if (p95 > maxP95Ms) problems.push(`p95 ${p95} ms over ${maxP95Ms} ms`);
  return {
    ok: problems.length === 0,
    scans: outcomes.length,
    distinctTickets: scanned.size,
    wins: [...winsByTicket.values()].reduce((a, b) => a + b, 0),
    already: outcomes.filter((o) => o.kind === "already").length,
    errors: errors.length,
    p50: percentile(ms, 50),
    p95,
    problems: problems.slice(0, 50),
  };
}
