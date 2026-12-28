import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  annualMonthsFree,
  annualSavingsLabel,
  buildLlmsTxt,
  buildPlanOffers,
  fillPlanTokens,
  fillPlanTokensDeep,
  filterStatsByThreshold,
  formatPlanPrice,
  formatStatValue,
  moduleLevelCell,
  moduleLimitWords,
  modulesVersusProLine,
  planLimitLines,
  planPriceShort,
  shouldHideEmptySection,
  sortPublicPlans,
  type PublicModuleLimit,
  type TokenPlan,
} from "../marketingData.logic";

const nbsp = (s: string) => s.replace(/\u00a0/g, " ");

const PLANS: TokenPlan[] = [
  {
    key: "free",
    name: "Free",
    currency: "PKR",
    price_monthly: 0,
    price_yearly: 0,
    limits: {
      max_active_events: 2,
      max_attendees_per_event: 200,
      storage_mb: 500,
      staff_seats: 3,
      email_daily_cap: 100,
      email_monthly_cap: 300,
    },
  },
  { key: "pro", name: "Pro", currency: "PKR", price_monthly: 4999, price_yearly: 49999 },
  {
    key: "enterprise",
    name: "Campus & Enterprise",
    currency: "PKR",
    price_monthly: 14999,
    price_yearly: 149999,
    price_from: true,
    limits: {
      max_active_events: null,
      max_attendees_per_event: 10000,
      storage_mb: 102400,
      staff_seats: 50,
    },
  },
];

describe("plan prices (doc 30 §9.2)", () => {
  it("months free is calculated, not a fixed 20%", () => {
    assert.equal(annualMonthsFree({ price_monthly: 4999, price_yearly: 49999 }), 2);
    assert.equal(annualSavingsLabel(2), "2 months free");
    // 12 × monthly: no saving, no badge.
    assert.equal(annualMonthsFree({ price_monthly: 1000, price_yearly: 12000 }), null);
    assert.equal(annualSavingsLabel(null), null);
  });
  it("Campus can show a starting price; a missing price is a custom quote", () => {
    assert.equal(
      nbsp(formatPlanPrice({ currency: "PKR", price_monthly: 14999, price_from: true })),
      "From PKR 14,999 /month",
    );
    assert.equal(formatPlanPrice({ currency: "PKR", price_monthly: null }), "Custom quote");
    assert.equal(
      nbsp(formatPlanPrice({ currency: "PKR", price_monthly: 4999 })),
      "PKR 4,999 /month",
    );
  });
});

describe("planLimitLines", () => {
  it("comes from the enforced limits, so Free never says unlimited registrations", () => {
    assert.deepEqual(planLimitLines(PLANS[0].limits), [
      "2 active events",
      "Up to 200 registrations per event",
      "500 MB storage",
      "3 staff seats",
      "Up to 100 emails a day, 300 a month",
    ]);
  });
  it("null is unlimited, GB storage, and no row means no line", () => {
    const lines = planLimitLines(PLANS[2].limits);
    assert.equal(lines[0], "Unlimited active events");
    assert.equal(lines[2], "100 GB storage");
    assert.deepEqual(planLimitLines(undefined), []);
  });
});

describe("CMS plan tokens", () => {
  it("fills prices, limits and months free from the plan rows", () => {
    const out = nbsp(
      fillPlanTokens(
        "Free up to {{limit:free:registrations}}; Pro {{price:pro}} or {{price:pro:year}} ({{monthsfree:pro}} free); Campus from {{price:enterprise}}; {{limit:enterprise:storage}}; events {{limit:enterprise:events}}.",
        PLANS,
      ),
    );
    assert.equal(
      out,
      "Free up to 200; Pro PKR 4,999 or PKR 49,999 (2 months free); Campus from PKR 14,999; 100 GB; events unlimited.",
    );
  });
  it("unknown plans become empty, text without tokens is unchanged, deep fill reaches arrays", () => {
    assert.equal(fillPlanTokens("x{{price:nope}}y", PLANS), "xy");
    assert.equal(fillPlanTokens("No tokens", PLANS), "No tokens");
    const deep = fillPlanTokensDeep({ items: [{ answer: "{{limit:free:events}} events" }] }, PLANS);
    assert.equal(deep.items[0].answer, "2 events");
  });
});

describe("buildPlanOffers (JSON-LD from the same rows)", () => {
  it("free is price 0, Pro has a monthly price, Campus a minimum price", () => {
    const offers = buildPlanOffers(PLANS);
    assert.deepEqual(offers[0], {
      "@type": "Offer",
      name: "Free",
      priceCurrency: "PKR",
      price: "0",
    });
    assert.equal(offers[1].price, "4999");
    assert.equal((offers[1].priceSpecification as Record<string, string>).billingDuration, "P1M");
    assert.equal(offers[2].price, undefined);
    assert.equal((offers[2].priceSpecification as Record<string, string>).minPrice, "14999");
  });
});
import type { PublicStats } from "../publicStats";

const stats: PublicStats = {
  events_count: 12,
  registrations_count: 3,
  active_organizers_count: 8,
  institutions_count: 0,
  certificates_count: 100,
};

describe("filterStatsByThreshold", () => {
  it("keeps visible stats at or above threshold", () => {
    const items = filterStatsByThreshold(stats, [
      { key: "events_count", label: "Events", visible: true, min_threshold: 10 },
      { key: "registrations_count", label: "Regs", visible: true, min_threshold: 10 },
      { key: "institutions_count", label: "Orgs", visible: true, min_threshold: 0 },
      { key: "active_organizers_count", label: "Organizers", visible: false, min_threshold: 0 },
    ]);
    assert.deepEqual(
      items.map((i) => i.key),
      ["events_count", "institutions_count"],
    );
    assert.equal(items[0].value, "12");
    assert.equal(items[1].raw, 0);
  });

  it("returns empty when stats or settings missing", () => {
    assert.deepEqual(filterStatsByThreshold(null, []), []);
    assert.deepEqual(filterStatsByThreshold(stats, null), []);
  });
});

describe("formatStatValue", () => {
  it("supports compact notation", () => {
    assert.match(formatStatValue(1200, "compact"), /1(\.|,)?2?\s?K/i);
  });
});

describe("sortPublicPlans", () => {
  it("orders by sort_order then recommended", () => {
    const sorted = sortPublicPlans([
      { sort_order: 2, is_recommended: true, key: "b" },
      { sort_order: 1, is_recommended: false, key: "a" },
      { sort_order: 2, is_recommended: false, key: "c" },
    ]);
    assert.deepEqual(
      sorted.map((p) => p.key),
      ["a", "b", "c"],
    );
  });
});

describe("shouldHideEmptySection", () => {
  it("hides null, undefined, and empty arrays", () => {
    assert.equal(shouldHideEmptySection([]), true);
    assert.equal(shouldHideEmptySection(null), true);
    assert.equal(shouldHideEmptySection(undefined), true);
    assert.equal(shouldHideEmptySection([{ id: 1 }]), false);
  });
});

// ── Phase 4 (doc 30 §9): one-time prices, module limits in words, llms.txt ──

const PASS = {
  key: "event_pass",
  name: "Event Pass",
  currency: "PKR",
  price_monthly: null,
  price_yearly: null,
  price_once: 7999,
  billing_kind: "one_time",
};

const MODULE_LIMITS: PublicModuleLimit[] = [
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
  {
    module_key: "ai_planner_full",
    plan_key: "event_pass",
    metric: "messages",
    period: "pass",
    limit_value: 200,
  },
];

describe("one-time (Event Pass) prices", () => {
  it("formats a one-time price as paid once", () => {
    assert.equal(nbsp(formatPlanPrice(PASS)), "PKR 7,999 once");
    assert.equal(nbsp(formatPlanPrice(PASS, "year")), "PKR 7,999 once");
    assert.equal(formatPlanPrice({ ...PASS, price_once: null }), "Custom quote");
  });

  it("fills {{price:event_pass}} from price_once", () => {
    const out = fillPlanTokens("Event Pass {{price:event_pass}} once", [...PLANS, PASS]);
    assert.equal(nbsp(out), "Event Pass PKR 7,999 once");
  });

  it("gives the pass a plain JSON-LD price with no billing period", () => {
    const [offer] = buildPlanOffers([PASS]);
    assert.equal(offer.price, "7999");
    assert.equal(offer.priceSpecification, undefined);
  });

  it("writes pass limit lines for one event and emails in total", () => {
    const lines = planLimitLines(
      {
        max_active_events: 1,
        max_attendees_per_event: 1000,
        storage_mb: 5120,
        staff_seats: 10,
        email_daily_cap: 500,
        email_monthly_cap: 5000,
      },
      { oneTime: true },
    );
    assert.deepEqual(lines, [
      "One event",
      "1,000 registrations",
      "5 GB more storage",
      "10 staff seats",
      "500 emails a day and 5,000 in total",
    ]);
  });

  it("short prices for llms.txt", () => {
    assert.equal(nbsp(planPriceShort(PASS)), "PKR 7,999 per event");
    assert.equal(nbsp(planPriceShort({ currency: "PKR", price_monthly: 0 })), "PKR 0");
    assert.equal(nbsp(planPriceShort({ currency: "PKR", price_monthly: 4999 })), "PKR 4,999/month");
    assert.equal(
      nbsp(planPriceShort({ currency: "PKR", price_monthly: 14999, price_from: true })),
      "from PKR 14,999/month",
    );
  });
});

describe("{{mlimit:…}} tokens", () => {
  it("reads the every-plan row, or a plan's own row", () => {
    const text =
      "{{mlimit:certificates}} certificates, {{mlimit:ai_planner_full:enterprise}} messages";
    assert.equal(fillPlanTokens(text, PLANS, MODULE_LIMITS), "50 certificates, 1,000 messages");
  });

  it("unknown modules become empty text, deep fill passes limits down", () => {
    assert.equal(fillPlanTokens("[{{mlimit:nope}}]", PLANS, MODULE_LIMITS), "[]");
    const deep = fillPlanTokensDeep({ a: ["{{mlimit:sponsors_basic}}"] }, PLANS, MODULE_LIMITS);
    assert.deepEqual(deep, { a: ["3"] });
  });
});

describe("module levels in words", () => {
  const free = {
    key: "free",
    billing_kind: "free",
    included_modules: [
      "certificates",
      "sponsors_basic",
      "vendor_store",
      "ai_planner",
      "teams_basic",
    ],
  };
  const pro = {
    key: "pro",
    billing_kind: "recurring",
    included_modules: [
      ...free.included_modules,
      "certificates_full",
      "sponsors_full",
      "hackathon_ops",
      "ai_planner_full",
      "teams_advanced_roles",
    ],
  };
  const pass = { ...pro, key: "event_pass", billing_kind: "one_time" };
  const campus = { ...pro, key: "enterprise" };
  const cert = { freeKey: "certificates", fullKey: "certificates_full", comingSoon: false };
  const ai = { freeKey: "ai_planner", fullKey: "ai_planner_full", comingSoon: false };

  it("uses limit words for the free level and Full for the full level", () => {
    assert.equal(moduleLevelCell(cert, free, MODULE_LIMITS), "50 per event");
    assert.equal(moduleLevelCell(cert, pro, MODULE_LIMITS), "Full");
    assert.equal(
      moduleLevelCell(
        { freeKey: "sponsors_basic", fullKey: "sponsors_full", comingSoon: false },
        free,
        MODULE_LIMITS,
      ),
      "Up to 3",
    );
    assert.equal(
      moduleLevelCell(
        { freeKey: "vendor_store", fullKey: "vendor_store_full", comingSoon: false },
        free,
        MODULE_LIMITS,
      ),
      "Up to 3 open",
    );
  });

  it("shows the full level's own limit per plan", () => {
    assert.equal(moduleLevelCell(ai, free, MODULE_LIMITS), "20 a month");
    assert.equal(moduleLevelCell(ai, pro, MODULE_LIMITS), "200 a month");
    assert.equal(moduleLevelCell(ai, campus, MODULE_LIMITS), "1,000 a month");
    assert.equal(moduleLevelCell(ai, pass, MODULE_LIMITS), "200 for the event");
  });

  it("dash when missing, Included for single-level modules, Soon in paid columns", () => {
    const hack = { freeKey: null, fullKey: "hackathon_ops", comingSoon: false };
    assert.equal(moduleLevelCell(hack, free, MODULE_LIMITS), "—");
    assert.equal(moduleLevelCell(hack, pro, MODULE_LIMITS), "Included");
    assert.equal(
      moduleLevelCell(
        { freeKey: "teams_basic", fullKey: "teams_advanced_roles", comingSoon: false },
        free,
        MODULE_LIMITS,
      ),
      "Included",
    );
    const ushers = { freeKey: null, fullKey: "ushers_ops", comingSoon: true };
    assert.equal(moduleLevelCell(ushers, free, MODULE_LIMITS), "—");
    assert.equal(moduleLevelCell(ushers, pro, MODULE_LIMITS), "Soon");
    assert.equal(
      moduleLimitWords({ module_key: "x", plan_key: null, limit_value: null }),
      "Unlimited",
    );
  });

  it("shows a saving against Pro only when the sum proves it", () => {
    const pro4999 = { currency: "PKR", price_monthly: 4999 };
    const base = "Need three or more? Pro is usually the better price.";
    assert.equal(modulesVersusProLine([499, 499], pro4999), base);
    const all = nbsp(modulesVersusProLine([1499, 2999, 999, 999, 499, 499, 499], pro4999));
    assert.equal(all, `${base} All 7 cost PKR 7,993 a month; Pro includes them for PKR 4,999.`);
  });
});

describe("buildLlmsTxt", () => {
  it("lists plans, modules and pages from the rows", () => {
    const txt = nbsp(
      buildLlmsTxt({
        origin: "https://example.test",
        description: "Event software.",
        plans: [
          { name: "Free", currency: "PKR", price_monthly: 0 },
          { ...PASS },
          { name: "Pro", currency: "PKR", price_monthly: 4999 },
        ],
        modules: [
          { label: "Certificates", tagline: "Issue and verify", comingSoon: false },
          { label: "Ushers", tagline: "", comingSoon: true },
        ],
        pages: [{ title: "Plans", path: "/plans" }],
      }),
    );
    assert.match(
      txt,
      /Plans: Free \(PKR 0\), Event Pass \(PKR 7,999 per event\), Pro \(PKR 4,999\/month\)\./,
    );
    assert.match(txt, /- Certificates: Issue and verify/);
    assert.match(txt, /- Ushers \(coming soon\)/);
    assert.match(txt, /- \[Plans\]\(https:\/\/example\.test\/plans\)/);
  });
});
