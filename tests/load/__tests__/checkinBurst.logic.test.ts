import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_BURST,
  assertLocalSupabase,
  percentile,
  planScans,
  verdict,
} from "../checkinBurst.logic";

const local = {
  APP_ENV: "local",
  CHECKIN_BURST_RESET: "1",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
};

describe("check-in burst harness (P12)", () => {
  it("only runs against a local Supabase with explicit reset consent", () => {
    assert.deepEqual(assertLocalSupabase(local), { supabaseHost: "127.0.0.1" });
    assert.throws(() => assertLocalSupabase({ ...local, APP_ENV: "production" }), /APP_ENV/);
    assert.throws(() => assertLocalSupabase({ ...local, APP_ENV: "staging" }), /APP_ENV/);
    assert.throws(() => assertLocalSupabase({ ...local, CHECKIN_BURST_RESET: "" }), /RESET/);
    assert.throws(
      () => assertLocalSupabase({ ...local, NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co" }),
      /not a local/,
    );
    assert.throws(
      () =>
        assertLocalSupabase({ ...local, NEXT_PUBLIC_SUPABASE_URL: "https://avoeline.aroxes.com" }),
      /not a local/,
    );
    assert.throws(
      () => assertLocalSupabase({ ...local, NEXT_PUBLIC_SUPABASE_URL: "http://10.0.0.5:54321" }),
      /ALLOWLIST/,
    );
  });

  it("plans 20 scanners × 5/s × 10 s = 1000 scans, deterministic per seed", () => {
    const tickets = Array.from({ length: 300 }, (_, i) => `t${i}`);
    const a = planScans(tickets, DEFAULT_BURST, 7);
    const b = planScans(tickets, DEFAULT_BURST, 7);
    assert.equal(a.length, 1000);
    assert.deepEqual(a, b);
    assert.ok(a.every((s) => s.atMs >= 0 && s.atMs < 10_000));
    const doubles = a.filter((s) => s.double).length;
    assert.ok(doubles > 200 && doubles < 400, `doubles ${doubles}`);
    // Wraps: with 300 tickets and 1000 scans every ticket is scanned more than once.
    assert.equal(new Set(a.map((s) => s.ticket)).size, 300);
  });

  it("percentile", () => {
    assert.equal(percentile([], 95), 0);
    assert.equal(percentile([5, 1, 3, 2, 4], 50), 3);
    assert.equal(
      percentile(
        Array.from({ length: 100 }, (_, i) => i + 1),
        95,
      ),
      95,
    );
  });

  it("verdict passes exactly-once and flags double wins, misses and errors", () => {
    const good = verdict(
      [
        { ticket: "a", kind: "changed", ms: 10 },
        { ticket: "a", kind: "already", ms: 12 },
        { ticket: "b", kind: "changed", ms: 20 },
      ],
      [
        { ticket: "a", checkedIn: true, newCheckInEntries: 1 },
        { ticket: "b", checkedIn: true, newCheckInEntries: 1 },
      ],
    );
    assert.equal(good.ok, true);
    assert.equal(good.wins, 2);
    assert.equal(good.already, 1);

    const bad = verdict(
      [
        { ticket: "a", kind: "changed", ms: 10 },
        { ticket: "a", kind: "changed", ms: 11 },
        { ticket: "b", kind: "error", ms: 3000, error: "timeout" },
      ],
      [
        { ticket: "a", checkedIn: true, newCheckInEntries: 2 },
        { ticket: "b", checkedIn: false, newCheckInEntries: 0 },
      ],
    );
    assert.equal(bad.ok, false);
    const text = bad.problems.join("\n");
    assert.match(text, /ticket a: 2 winning scans/);
    assert.match(text, /ticket b: 0 winning scans/);
    assert.match(text, /ticket b: not checked in/);
    assert.match(text, /ticket a: 2 check-in history entries/);
    assert.match(text, /1 scans errored/);
    assert.match(text, /p95/);
  });
});
