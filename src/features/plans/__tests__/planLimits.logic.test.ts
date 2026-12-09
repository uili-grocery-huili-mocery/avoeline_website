import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateLimit,
  limitFor,
  limitMessage,
  NO_LIMITS,
  parseLimitMode,
} from "@/src/features/plans/planLimits.logic";

describe("parseLimitMode", () => {
  it("defaults to warn; accepts off/enforce", () => {
    assert.equal(parseLimitMode(undefined), "warn");
    assert.equal(parseLimitMode("bogus"), "warn");
    assert.equal(parseLimitMode(" ENFORCE "), "enforce");
    assert.equal(parseLimitMode("off"), "off");
  });
});

describe("evaluateLimit", () => {
  it("null limit is unlimited", () => {
    const d = evaluateLimit({ limit: null, current: 10_000, adding: 1, mode: "enforce" });
    assert.equal(d.allowed, true);
    assert.equal(d.over, false);
  });

  it("enforce refuses only when current + adding exceeds the limit", () => {
    assert.equal(
      evaluateLimit({ limit: 100, current: 99, adding: 1, mode: "enforce" }).allowed,
      true,
    );
    assert.equal(
      evaluateLimit({ limit: 100, current: 100, adding: 1, mode: "enforce" }).allowed,
      false,
    );
    assert.equal(
      evaluateLimit({ limit: 100, current: 60, adding: 41, mode: "enforce" }).allowed,
      false,
    );
  });

  it("warn allows but flags over", () => {
    const d = evaluateLimit({ limit: 1, current: 1, adding: 1, mode: "warn" });
    assert.equal(d.allowed, true);
    assert.equal(d.over, true);
  });

  it("off never flags", () => {
    const d = evaluateLimit({ limit: 1, current: 50, adding: 1, mode: "off" });
    assert.deepEqual([d.allowed, d.over], [true, false]);
  });

  it("zero limit blocks any addition under enforce", () => {
    assert.equal(
      evaluateLimit({ limit: 0, current: 0, adding: 1, mode: "enforce" }).allowed,
      false,
    );
  });

  it("clamps negative / fractional inputs", () => {
    const d = evaluateLimit({ limit: 5, current: -3, adding: 2.9, mode: "enforce" });
    assert.deepEqual([d.current, d.adding, d.allowed], [0, 2, true]);
  });
});

describe("limitFor / limitMessage", () => {
  it("maps kinds to columns", () => {
    const limits = {
      max_active_events: 3,
      max_attendees_per_event: 500,
      storage_mb: 5120,
      staff_seats: 5,
    };
    assert.equal(limitFor(limits, "events"), 3);
    assert.equal(limitFor(limits, "attendees"), 500);
    assert.equal(limitFor(limits, "storage_mb"), 5120);
    assert.equal(limitFor(limits, "staff"), 5);
    assert.equal(limitFor(NO_LIMITS, "events"), null);
  });

  it("messages say the limit and what to do", () => {
    const ev = evaluateLimit({ limit: 1, current: 1, adding: 1, mode: "enforce" });
    assert.match(limitMessage("events", ev), /1 active event\. Archive/);
    const att = evaluateLimit({ limit: 100, current: 95, adding: 10, mode: "enforce" });
    assert.match(limitMessage("attendees", att), /100 attendees per event\. 5 places left/);
  });
});
