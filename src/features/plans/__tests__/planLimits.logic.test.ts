import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addPeriod,
  billingPeriodOfPayment,
  effectivePlanKey,
  manualPlanExpiry,
  nextPlanExpiry,
  planLapseState,
  planNotice,
  planReadOnlyKey,
  renewalAmount,
  shouldDowngrade,
} from "@/src/lib/planLapse.logic";
import { isPaidAccountPlan, isPaidForEvent, trackingLinkLimit } from "../paidAccess.logic";
import { conversionPercent, parseRefCode, refCodeFromLabel } from "@/src/lib/trackingLinks.logic";
import {
  canBuyPass,
  creditablePass,
  passEndsAt,
  passInReadOnlyWindow,
  passIsActive,
} from "../eventPass.logic";
import { combineLimits } from "../effectiveLimits.logic";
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

const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = "2027-01-01T00:00:00.000Z";
const day = (n: number) => new Date(Date.parse(T0) + n * DAY_MS).toISOString();

describe("Event Pass dates (doc 30 §5, test 6)", () => {
  it("90 days with an event on day 120 ends on day 127", () => {
    assert.equal(passEndsAt(T0, day(120)), day(127));
  });
  it("short event: at least 90 days", () => {
    assert.equal(passEndsAt(T0, day(10)), day(90));
  });
  it("an event ending on day 200 cannot be bought yet, and says from when", () => {
    const r = canBuyPass(day(200), T0);
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.reason, "too_early");
    assert.equal(!r.ok && r.firstDate, day(27).slice(0, 10));
    assert.equal(canBuyPass(day(173), T0).ok, true);
    assert.equal(canBuyPass(day(-1), T0).ok, false);
  });
  it("never ends while its event is live, even after the date moves past the cap", () => {
    // Event moved to day 190 after buying: the cap (180) would end it mid-event.
    assert.ok(Date.parse(passEndsAt(T0, day(190))) > Date.parse(day(190)));
  });
  it("active, read-only for 30 days after, and the yearly-Pro credit window", () => {
    const pass = {
      id: "p",
      event_id: "A",
      status: "active",
      starts_at: T0,
      ends_at: day(90),
      source: "purchase",
      price_paid_pkr: 7999,
    };
    assert.equal(passIsActive(pass, day(1)), true);
    assert.equal(passIsActive(pass, day(90)), false);
    assert.equal(passInReadOnlyWindow(pass, day(100)), true);
    assert.equal(passInReadOnlyWindow(pass, day(121)), false);
    assert.equal(creditablePass([pass], day(29))?.id, "p");
    assert.equal(creditablePass([pass], day(31)), null);
    assert.equal(
      creditablePass([{ ...pass, source: "launch_offer", price_paid_pkr: 0 }], day(1)),
      null,
    );
  });
});

describe("effective limits with passes and top-ups (doc 30 §4.1, test 5)", () => {
  const plan = {
    max_active_events: 2,
    max_attendees_per_event: 200,
    storage_mb: 500,
    staff_seats: 3,
  };
  const pass = {
    max_active_events: 1,
    max_attendees_per_event: 1000,
    storage_mb: 5120,
    staff_seats: 10,
  };
  it("a pass on event A gives nothing extra to event B's registrations", () => {
    const a = combineLimits({
      plan,
      pass,
      activePasses: [{ event_id: "A" }],
      topups: [],
      eventId: "A",
    });
    const b = combineLimits({
      plan,
      pass,
      activePasses: [{ event_id: "A" }],
      topups: [],
      eventId: "B",
    });
    assert.equal(a.max_attendees_per_event, 1000);
    assert.equal(b.max_attendees_per_event, 200);
  });
  it("storage adds 5 GB per active pass plus storage top-ups; seats take the higher", () => {
    const l = combineLimits({
      plan,
      pass,
      activePasses: [{ event_id: "A" }],
      topups: [
        { kind: "storage", amount: 10240, event_id: null },
        { kind: "registrations", amount: 500, event_id: "A" },
      ],
      eventId: "A",
    });
    assert.equal(l.storage_mb, 500 + 5120 + 10240);
    assert.equal(l.staff_seats, 10);
    assert.equal(l.max_attendees_per_event, 1500);
  });
  it("no limit (null) always wins", () => {
    const l = combineLimits({
      plan: { ...plan, max_attendees_per_event: null, storage_mb: null },
      pass,
      activePasses: [{ event_id: "A" }],
      topups: [{ kind: "registrations", amount: 500, event_id: "A" }],
      eventId: "A",
    });
    assert.equal(l.max_attendees_per_event, null);
    assert.equal(l.storage_mb, null);
  });
});

describe("Phase 6: paid for this event (Event Pass, Pro, Campus)", () => {
  it("paid account plans and an active pass on the event count; Free and the pass row do not", () => {
    assert.equal(
      isPaidAccountPlan({ key: "pro", billing_kind: "recurring", price_monthly: 4999 }),
      true,
    );
    assert.equal(
      isPaidAccountPlan({
        key: "enterprise",
        billing_kind: "recurring",
        price_monthly: 14999,
        price_from: true,
      }),
      true,
    );
    assert.equal(isPaidAccountPlan({ key: "free", billing_kind: "free", price_monthly: 0 }), false);
    assert.equal(isPaidAccountPlan({ key: "event_pass", billing_kind: "one_time" }), false);
    assert.equal(
      isPaidForEvent({
        plan: { key: "free", billing_kind: "free" },
        passEventIds: ["e1"],
        eventId: "e1",
      }),
      true,
    );
    assert.equal(
      isPaidForEvent({
        plan: { key: "free", billing_kind: "free" },
        passEventIds: ["e1"],
        eventId: "e2",
      }),
      false,
    );
  });
  it("F6: Free gets the plan's number of links, paid tiers are unlimited", () => {
    assert.equal(trackingLinkLimit({ paid: false, planLimit: 3 }), 3);
    assert.equal(trackingLinkLimit({ paid: true, planLimit: 3 }), null);
    assert.equal(trackingLinkLimit({ paid: false, planLimit: null }), null);
  });
  it("F6: ref codes are safe and made from the label", () => {
    assert.equal(parseRefCode(" Instagram-Story "), "instagram-story");
    assert.equal(parseRefCode("<script>"), null);
    assert.equal(parseRefCode("a"), null);
    assert.equal(refCodeFromLabel("Instagram story!"), "instagram-story");
    assert.equal(conversionPercent({ clicks: 40, signups: 10, paidSignups: 4 }), 25);
    assert.equal(conversionPercent({ clicks: 0, signups: 0, paidSignups: 0 }), 0);
  });
});

describe("Account plan lapse: read-only for 30 days, then Free", () => {
  const now = new Date("2027-03-15T12:00:00Z");
  const days = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString();
  it("active before the end date, read-only for 30 days after, then lapsed", () => {
    assert.equal(planLapseState(null, now), "active");
    assert.equal(planLapseState(days(1), now), "active");
    assert.equal(planLapseState(days(-1), now), "read_only");
    assert.equal(planLapseState(days(-29.9), now), "read_only");
    assert.equal(planLapseState(days(-30), now), "lapsed");
  });
  it("after the end date access and limits are Free's; the ended plan stays readable", () => {
    assert.equal(effectivePlanKey({ plan_type: "pro", plan_expires_at: days(3) }, now), "pro");
    assert.equal(effectivePlanKey({ plan_type: "pro", plan_expires_at: null }, now), "pro");
    assert.equal(effectivePlanKey({ plan_type: "pro", plan_expires_at: days(-2) }, now), "free");
    assert.equal(effectivePlanKey(null, now), "free");
    assert.equal(planReadOnlyKey({ plan_type: "pro", plan_expires_at: days(-2) }, now), "pro");
    assert.equal(planReadOnlyKey({ plan_type: "pro", plan_expires_at: days(-31) }, now), null);
    assert.equal(planReadOnlyKey({ plan_type: "pro", plan_expires_at: days(2) }, now), null);
    assert.equal(shouldDowngrade({ plan_type: "pro", plan_expires_at: days(-31) }, now), true);
    assert.equal(shouldDowngrade({ plan_type: "pro", plan_expires_at: days(-5) }, now), false);
    assert.equal(shouldDowngrade({ plan_type: "free", plan_expires_at: days(-90) }, now), false);
  });
  it("a month from the 31st ends on the month's last day; renewing early extends", () => {
    assert.equal(
      addPeriod(new Date("2027-01-31T10:00:00Z"), "month").toISOString(),
      "2027-02-28T10:00:00.000Z",
    );
    assert.equal(
      addPeriod(new Date("2028-02-29T00:00:00Z"), "year").toISOString(),
      "2029-02-28T00:00:00.000Z",
    );
    const early = nextPlanExpiry({
      currentPlan: "pro",
      currentExpiresAt: "2027-03-20T00:00:00.000Z",
      newPlan: "pro",
      period: "month",
      now,
    });
    assert.equal(early, "2027-04-20T00:00:00.000Z", "no paid days lost");
    const change = nextPlanExpiry({
      currentPlan: "pro",
      currentExpiresAt: "2027-03-20T00:00:00.000Z",
      newPlan: "enterprise",
      period: "year",
      now,
    });
    assert.equal(change, "2028-03-15T12:00:00.000Z", "a new plan starts now");
    const late = nextPlanExpiry({
      currentPlan: "pro",
      currentExpiresAt: "2027-03-01T00:00:00.000Z",
      newPlan: "pro",
      period: "month",
      now,
    });
    assert.equal(late, "2027-04-15T12:00:00.000Z", "after the end date it starts now");
  });
  it("payment period: recorded, or read from the amount for older payments", () => {
    const pro = { price_monthly: 4999, price_yearly: 49999 };
    assert.equal(billingPeriodOfPayment({ billing_period: "year" }, 1, pro), "year");
    assert.equal(billingPeriodOfPayment({}, 49999, pro), "year");
    assert.equal(billingPeriodOfPayment(null, 4999, pro), "month");
    assert.equal(renewalAmount(pro, "year"), 49999);
    assert.equal(renewalAmount({ price_monthly: 0, price_yearly: null }, "month"), null);
  });
  it("owner-set plans keep only a paid end date that is still ahead", () => {
    assert.equal(manualPlanExpiry(days(10), "enterprise", now), days(10));
    assert.equal(manualPlanExpiry(days(-3), "pro", now), null);
    assert.equal(manualPlanExpiry(days(10), "free", now), null);
    assert.equal(manualPlanExpiry(null, "pro", now), null);
  });
  it("notices: waiting payment, ending within 7 days, read-only with both dates", () => {
    const fmt = (iso: string) => iso.slice(0, 10);
    const base = { planName: "Pro", planKey: "pro" };
    assert.match(
      String(planNotice({ ...base, expiresAt: days(-1), pendingPlanName: "Pro" }, fmt, now)?.text),
      /waiting for approval/,
    );
    assert.equal(planNotice({ ...base, expiresAt: days(20) }, fmt, now), null);
    assert.match(
      String(planNotice({ ...base, expiresAt: days(5) }, fmt, now)?.text),
      /ends on 2027-03-20/,
    );
    const ro = planNotice({ ...base, expiresAt: days(-2) }, fmt, now);
    assert.match(String(ro?.text), /ended on 2027-03-13.*read-only until 2027-04-12/);
    assert.equal(
      planNotice({ planName: "Free", planKey: "free", expiresAt: days(-2) }, fmt, now),
      null,
    );
  });
});

describe("Vendor plan end date", () => {
  const now = new Date("2027-03-15T12:00:00Z");
  const days = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString();
  it("an ended Vendor Pro falls back to Vendor Free, never to the organizer Free plan", () => {
    assert.equal(
      effectivePlanKey({ plan_type: "vendor_pro", plan_expires_at: days(-1) }, now, "vendor_free"),
      "vendor_free",
    );
    assert.equal(
      effectivePlanKey({ plan_type: "vendor_pro", plan_expires_at: days(1) }, now, "vendor_free"),
      "vendor_pro",
    );
    assert.equal(effectivePlanKey(null, now, "vendor_free"), "vendor_free");
    assert.equal(
      shouldDowngrade({ plan_type: "vendor_pro", plan_expires_at: days(-31) }, now, "vendor_free"),
      true,
    );
    assert.equal(
      shouldDowngrade({ plan_type: "vendor_free", plan_expires_at: days(-31) }, now, "vendor_free"),
      false,
    );
    assert.equal(manualPlanExpiry(days(9), "vendor_free", now, "vendor_free"), null);
  });
  it("vendor notices name Vendor Free; Vendor Free itself has no notice", () => {
    const fmt = (iso: string) => iso.slice(0, 10);
    const ro = planNotice(
      {
        planName: "Vendor Pro",
        planKey: "vendor_pro",
        expiresAt: days(-2),
        freeKey: "vendor_free",
      },
      fmt,
      now,
    );
    assert.match(String(ro?.text), /moves to Vendor Free/);
    assert.equal(
      planNotice(
        {
          planName: "Vendor Free",
          planKey: "vendor_free",
          expiresAt: days(-2),
          freeKey: "vendor_free",
        },
        fmt,
        now,
      ),
      null,
    );
  });
});
