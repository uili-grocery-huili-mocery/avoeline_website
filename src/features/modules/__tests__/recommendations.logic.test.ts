import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bestFitPlan,
  moduleHintsFor,
  recommendedFor,
  type EventTypeOption,
} from "@/src/features/modules/recommendations.logic";

const TYPES: EventTypeOption[] = [
  { id: "wedding", name: "Wedding", recommended: ["access_control", "teams_advanced_roles"] },
  {
    id: "hackathon",
    name: "Hackathon",
    recommended: [
      "registrations",
      "teams_basic",
      "hackathon_ops",
      "certificates",
      "teams_advanced_roles",
    ],
  },
  {
    id: "conference",
    name: "Conference",
    recommended: ["registrations", "sponsors_basic", "certificates"],
  },
  { id: "meetup", name: "Meetup", recommended: [] },
];

const FREE = [
  "events_dashboard",
  "registrations",
  "access_control",
  "sponsors_basic",
  "teams_basic",
];
const PLANS = [
  { key: "free", included_modules: FREE, price_monthly: 0 },
  {
    key: "basic",
    included_modules: [...FREE, "teams_advanced_roles"],
    price_monthly: 3000,
    is_active: false,
  },
  { key: "pro", included_modules: [...FREE, "certificates", "vendor_store"], price_monthly: 15000 },
  {
    key: "enterprise",
    included_modules: [...FREE, "certificates", "teams_advanced_roles", "hackathon_ops"],
    price_monthly: 45000,
  },
];

describe("recommendedFor", () => {
  it("unions in first-seen order without duplicates", () => {
    assert.deepEqual(recommendedFor(["wedding", "conference"], TYPES), [
      "access_control",
      "teams_advanced_roles",
      "registrations",
      "sponsors_basic",
      "certificates",
    ]);
  });
  it("ignores unknown ids and empty types", () => {
    assert.deepEqual(recommendedFor(["nope", "meetup"], TYPES), []);
  });
});

describe("coming-soon modules (Phase E)", () => {
  it("are never recommended", () => {
    const types: EventTypeOption[] = [
      { id: "gala", name: "Gala", recommended: ["ushers_ops", "access_control", "ai_designer"] },
    ];
    assert.deepEqual(recommendedFor(["gala"], types), ["access_control"]);
  });
});

describe("bestFitPlan", () => {
  it("picks the plan covering the most recommended modules", () => {
    assert.equal(bestFitPlan(PLANS, recommendedFor(["hackathon"], TYPES)), "enterprise");
  });
  it("ties go to the cheaper plan; inactive plans are skipped", () => {
    // wedding: access_control (all) + teams_advanced_roles (basic inactive, enterprise) → enterprise
    assert.equal(bestFitPlan(PLANS, recommendedFor(["wedding"], TYPES)), "enterprise");
    // conference: free covers 2, pro & enterprise cover 3 → pro (cheaper)
    assert.equal(bestFitPlan(PLANS, recommendedFor(["conference"], TYPES)), "pro");
  });
  it("null when nothing recommended", () => {
    assert.equal(bestFitPlan(PLANS, []), null);
  });
});

describe("moduleHintsFor", () => {
  it("marks each recommended module available or not", () => {
    const hints = moduleHintsFor(
      "wedding",
      TYPES,
      { access_control: true, teams_advanced_roles: false },
      { access_control: "Invites & Access" },
    );
    assert.deepEqual(hints, [
      { key: "access_control", name: "Invites & Access", available: true },
      { key: "teams_advanced_roles", name: "teams_advanced_roles", available: false },
    ]);
  });
});
