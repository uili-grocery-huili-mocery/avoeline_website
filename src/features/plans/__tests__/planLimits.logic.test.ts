import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  QUOTAS,
  decideQuota,
  quotaLine,
  resolveQuotaLimit,
  type ModuleLimitRow,
} from "../moduleLimits.logic";

const LIMIT_ROWS: ModuleLimitRow[] = [
  {
    module_key: "certificates",
    plan_key: null,
    metric: "issued_per_event",
    period: "event",
    limit_value: 50,
  },
  {
    module_key: "sponsors_basic",
    plan_key: null,
    metric: "items_per_event",
    period: "event",
    limit_value: 3,
  },
  {
    module_key: "vendor_store",
    plan_key: null,
    metric: "open_requests",
    period: "open",
    limit_value: 3,
  },
  {
    module_key: "ai_planner",
    plan_key: null,
    metric: "messages",
    period: "month",
    limit_value: 20,
  },
  {
    module_key: "ai_planner_full",
    plan_key: null,
    metric: "messages",
    period: "month",
    limit_value: 200,
  },
  {
    module_key: "ai_planner_full",
    plan_key: "enterprise",
    metric: "messages",
    period: "month",
    limit_value: 1000,
  },
];

describe("module limits (doc 30 §4.2, tests 1–3)", () => {
  const lim = (
    kind: keyof typeof QUOTAS,
    hasFull: boolean,
    planKey = "free",
    signupLimit?: number,
  ) => resolveQuotaLimit({ spec: QUOTAS[kind], rows: LIMIT_ROWS, hasFull, planKey, signupLimit });

  it("Free: 50 certificates per event; the 51st is stopped only in enforce", () => {
    assert.equal(lim("certificates", false), 50);
    assert.equal(decideQuota({ limit: 50, used: 49, adding: 1, mode: "enforce" }).allowed, true);
    const over = decideQuota({ limit: 50, used: 50, adding: 1, mode: "enforce" });
    assert.equal(over.allowed, false);
    assert.equal(over.over, true);
    // warn (the default rollout) allows and flags.
    const warn = decideQuota({ limit: 50, used: 50, adding: 1, mode: "warn" });
    assert.equal(warn.allowed, true);
    assert.equal(warn.over, true);
  });
  it("full Certificates: up to the event's sign-up limit (no mark is separate)", () => {
    assert.equal(lim("certificates", true, "free", 200), 200);
    assert.equal(lim("certificates", true, "pro", 2000), 2000);
  });
  it("Free: the fourth sponsor and fourth open quote are stopped; full has no limit", () => {
    assert.equal(lim("sponsors", false), 3);
    assert.equal(decideQuota({ limit: 3, used: 3, mode: "enforce" }).allowed, false);
    // An event that already has five sponsors keeps them: only adding is checked.
    assert.equal(decideQuota({ limit: 3, used: 5, adding: 0, mode: "enforce" }).allowed, true);
    assert.equal(lim("vendor_quotes", false), 3);
    assert.equal(lim("sponsors", true), null);
    assert.equal(lim("vendor_quotes", true), null);
  });
  it("AI messages: 20 free, 200 full, 1,000 on Campus; full replaces the free limit", () => {
    assert.equal(lim("ai_messages", false), 20);
    assert.equal(lim("ai_messages", true, "pro"), 200);
    assert.equal(lim("ai_messages", true, "enterprise"), 1000);
  });
  it("usage lines and the 80% notice", () => {
    assert.equal(
      quotaLine(QUOTAS.ai_messages, 20, 6),
      "14 of 20 AI Planner messages left this month",
    );
    assert.equal(
      quotaLine(QUOTAS.certificates, 50, 12),
      "12 of 50 certificates used for this event",
    );
    assert.equal(quotaLine(QUOTAS.sponsors, null, 9), null);
    assert.equal(
      quotaLine(QUOTAS.sponsors, 3, 12),
      "12 sponsors for this event; this level includes 3",
    );
    assert.equal(decideQuota({ limit: 50, used: 40, adding: 0 }).nearLimit, true);
    assert.equal(decideQuota({ limit: 50, used: 39, adding: 0 }).nearLimit, false);
  });
});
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
