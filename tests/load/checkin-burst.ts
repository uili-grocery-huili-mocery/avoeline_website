/**
 * P12 · Check-in burst against a LOCAL Supabase (docs/25 A5: 20 scanners × 5 scans/s
 * with double scans → each ticket checked in once, counters exact).
 *
 * Calls the app's real write path (writeCheckIn) directly — the same function the
 * check-in server action uses — so it measures the database race, not HTTP. A k6 HTTP
 * version follows once P9 adds the scanner API.
 *
 *   $env:APP_ENV="local"; $env:CHECKIN_BURST_RESET="1"
 *   $env:NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"   # plus local keys
 *   $env:EVENT_ID="<local test event with registrations>"
 *   npm run test:load:checkin
 *
 * Optional: SCANNERS, SCANS_PER_SECOND, DURATION_SEC, DOUBLE_RATE, TICKETS (max 1000), SEED.
 */
import fs from "node:fs";
import path from "node:path";
import { chunked } from "@/src/lib/concurrency";
import {
  DEFAULT_BURST,
  assertLocalSupabase,
  planScans,
  verdict,
  type ScanOutcome,
} from "./checkinBurst.logic";

async function main() {
  // Gate BEFORE importing anything that connects to Supabase.
  assertLocalSupabase(process.env);
  const eventId = String(process.env.EVENT_ID || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) throw new Error("Set EVENT_ID to a local event uuid");

  const { supabaseAdmin } = await import("@/data/supabase");
  const { TABLES } = await import("@/data/collections");
  const { writeCheckIn } = await import("@/src/features/event_attendee/checkInWrite");

  const cfg = {
    scanners: Number(process.env.SCANNERS || DEFAULT_BURST.scanners),
    scansPerSecond: Number(process.env.SCANS_PER_SECOND || DEFAULT_BURST.scansPerSecond),
    durationSec: Number(process.env.DURATION_SEC || DEFAULT_BURST.durationSec),
    doubleScanRate: Number(process.env.DOUBLE_RATE || DEFAULT_BURST.doubleScanRate),
  };
  const ticketLimit = Math.min(1000, Number(process.env.TICKETS || 300));
  const seed = Number(process.env.SEED || 1);

  const { data: regs, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id, status, checked_in, organizer_id")
    .eq("event_id", eventId)
    .not("status", "in", "(cancelled,rejected)")
    .limit(ticketLimit);
  if (error) throw error;
  const tickets = (regs ?? []).map((r) => String(r.id));
  if (tickets.length < 10)
    throw new Error(`Event has ${tickets.length} active registrations; need at least 10`);
  const actorId = String(regs![0]!.organizer_id || "");

  // Reset through the app's own undo path so status history stays coherent.
  const checked = (regs ?? []).filter((r) => r.checked_in).map((r) => String(r.id));
  for (const id of checked) await writeCheckIn({ registrationId: id, checkedIn: false, actorId });
  console.info(`[checkin-burst] ${tickets.length} tickets, reset ${checked.length}; config`, cfg);

  const plan = planScans(tickets, cfg, seed);
  const runStart = new Date().toISOString();
  const t0 = Date.now();
  const outcomes: ScanOutcome[] = [];
  const scan = async (ticket: string) => {
    const s = Date.now();
    try {
      const res = await writeCheckIn({
        registrationId: ticket,
        checkedIn: true,
        actorId,
        method: "qr",
      });
      outcomes.push({ ticket, kind: res.kind, ms: Date.now() - s });
    } catch (err) {
      outcomes.push({
        ticket,
        kind: "error",
        ms: Date.now() - s,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };
  await Promise.all(
    plan.map(
      (p) =>
        new Promise<void>((resolve) => {
          setTimeout(() => {
            const work = p.double ? Promise.all([scan(p.ticket), scan(p.ticket)]) : scan(p.ticket);
            void work.then(() => resolve());
          }, p.atMs);
        }),
    ),
  );
  const wallMs = Date.now() - t0;

  // Chunked: one .in() with every ticket id overflows the URL limit past ~250 ids.
  const after: { id: string; checked_in: boolean | null; status_history: unknown }[] = [];
  for (const ids of chunked([...new Set(outcomes.map((o) => o.ticket))])) {
    const { data, error: afterErr } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id, checked_in, status_history")
      .in("id", ids);
    if (afterErr) throw afterErr;
    after.push(...((data ?? []) as typeof after));
  }
  const db = (after ?? []).map((r) => ({
    ticket: String(r.id),
    checkedIn: Boolean(r.checked_in),
    newCheckInEntries: (Array.isArray(r.status_history) ? r.status_history : []).filter(
      (e: { status?: string; timestamp?: string }) =>
        e?.status === "checked_in" && String(e.timestamp || "") >= runStart,
    ).length,
  }));

  const result = { ...verdict(outcomes, db), wallMs, config: cfg, seed, at: runStart };
  const outDir = path.resolve("reports/load");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "checkin-burst.json"), JSON.stringify(result, null, 2));
  console.info(JSON.stringify({ ...result, problems: result.problems.slice(0, 10) }, null, 2));
  process.exit(result.ok ? 0 : 1);
}

main().catch((err) => {
  console.error("[checkin-burst]", err instanceof Error ? err.message : err);
  process.exit(2);
});
