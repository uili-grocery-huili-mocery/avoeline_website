import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  annualMonthsFree,
  annualSavingsLabel,
  buildPlanOffers,
  fillPlanTokens,
  fillPlanTokensDeep,
  filterStatsByThreshold,
  formatPlanPrice,
  formatStatValue,
  planLimitLines,
  shouldHideEmptySection,
  sortPublicPlans,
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
