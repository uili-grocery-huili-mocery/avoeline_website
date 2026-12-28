import {
  moduleCheckout as _mcCheckout,
  buildModuleCards as _mcBuild,
  type CatalogModule as _McModule,
} from "../modulesCatalog.logic";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DISPLAY_MODULES,
  HIDDEN_KEYS,
  displayModuleFor,
  keyDisplayLabel,
  levelOf,
  organizerKeyGroups,
  unclassifiedOrganizerKeys,
} from "../displayCatalog";
import { groupModuleCards } from "../moduleCardGroups.logic";

describe("display catalog (doc 30 §2, Phase 1)", () => {
  it("has exactly the 11 public modules in order", () => {
    assert.deepEqual(
      DISPLAY_MODULES.map((m) => m.name),
      [
        "Registration & Ticketing",
        "Invites & Access",
        "Teams",
        "Sponsors",
        "Expenses",
        "Certificates",
        "Hackathon & CTF",
        "Vendor Marketplace",
        "AI Planner",
        "Ushers",
        "AI Designer",
      ],
    );
    assert.deepEqual(
      DISPLAY_MODULES.filter((m) => m.comingSoon).map((m) => m.slug),
      ["ushers", "ai-designer"],
    );
  });
  it("every organizer key is in the list or explicitly hidden", () => {
    assert.deepEqual(unclassifiedOrganizerKeys(), []);
    for (const k of HIDDEN_KEYS) assert.equal(displayModuleFor(k), null);
  });
  it("Teams folds two levels into one module", () => {
    assert.equal(displayModuleFor("teams_advanced_roles")?.slug, "teams");
    assert.equal(levelOf("teams_basic"), "free");
    assert.equal(levelOf("teams_advanced_roles"), "full");
    assert.equal(keyDisplayLabel("teams_advanced_roles"), "Teams (full level)");
    assert.equal(keyDisplayLabel("vendor_store_full"), "Vendor Marketplace (full level)");
    assert.equal(keyDisplayLabel("hackathon_ops"), "Hackathon & CTF");
  });
  it("admin key groups cover every organizer key once", () => {
    const keys = organizerKeyGroups().flatMap((g) => g.keys.map((k) => k.key));
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(keys.includes("expenses_basic"));
    assert.ok(keys.includes("events_dashboard"));
  });
});
import {
  buildModuleCards,
  canRequestInstall,
  currencyForCountry,
  modulePrice,
  nextPeriodEnd,
  type CatalogModule,
} from "@/src/features/modules/modulesCatalog.logic";
import { activeInstalledKeys } from "@/src/features/modules/tenantModules.logic";

const NOW = "2026-12-06T12:00:00.000Z";

function mod(key: string, extra: Partial<CatalogModule> = {}): CatalogModule {
  return {
    key,
    name: key,
    description: null,
    audience: "organizer",
    depends_on: [],
    price_monthly_pkr: 1000,
    price_yearly_pkr: 10000,
    price_monthly_usd: 5,
    price_yearly_usd: 50,
    is_active: true,
    coming_soon: false,
    sort_order: 10,
    ...extra,
  };
}

const catalog = [
  mod("registrations", { sort_order: 1 }),
  mod("teams_basic", { sort_order: 2 }),
  mod("hackathon_ops", { depends_on: ["registrations", "teams_basic"], sort_order: 3 }),
  mod("certificates", { price_monthly_pkr: null, sort_order: 4 }),
  mod("ai_designer", { coming_soon: true, sort_order: 5 }),
  mod("analytics_basic", { price_monthly_pkr: 0, sort_order: 6 }),
  mod("vendor_portfolio", { audience: "vendor" }),
  mod("website_builder", { is_active: false }),
];

function cards(
  installs: Parameters<typeof buildModuleCards>[0]["installs"] = [],
  included = ["registrations"],
) {
  return buildModuleCards({
    catalog,
    audience: "organizer",
    includedKeys: new Set(included),
    installs,
    currency: "PKR",
    period: "month",
    nowIso: NOW,
  });
}

const status = (list: ReturnType<typeof cards>, key: string) =>
  list.find((c) => c.module.key === key)?.status;

describe("currencyForCountry / modulePrice", () => {
  it("PK or unknown → PKR, else USD", () => {
    assert.equal(currencyForCountry(null), "PKR");
    assert.equal(currencyForCountry("Pakistan"), "PKR");
    assert.equal(currencyForCountry("PK"), "PKR");
    assert.equal(currencyForCountry("United Kingdom"), "USD");
  });
  it("picks the right column", () => {
    assert.equal(modulePrice(mod("x"), "PKR", "year"), 10000);
    assert.equal(modulePrice(mod("x"), "USD", "month"), 5);
    assert.equal(modulePrice(mod("x", { price_monthly_usd: null }), "USD", "month"), null);
  });
});

describe("groupModuleCards (one card per module)", () => {
  const mod = (key: string, name: string, audience = "organizer"): _McModule => ({
    key,
    name,
    description: null,
    audience,
    depends_on: [],
    price_monthly_pkr: 999,
    price_yearly_pkr: 9990,
    price_monthly_usd: null,
    price_yearly_usd: null,
    is_active: true,
    coming_soon: false,
    sort_order: 1,
  });
  it("no screen shows more than 11 organizer modules; hidden keys never show", () => {
    const catalog = [
      mod("events_dashboard", "Event Dashboard"),
      mod("analytics_basic", "Analytics"),
      mod("api_access", "API"),
      mod("teams_basic", "Teams"),
      mod("teams_advanced_roles", "Advanced Team Roles"),
      mod("registrations", "Registration & Ticketing"),
      mod("vendor_quotes", "Quotes", "vendor"),
    ];
    const cards = _mcBuild({
      catalog,
      audience: "organizer",
      includedKeys: new Set(["teams_basic", "registrations", "events_dashboard"]),
      installs: [],
      currency: "PKR",
      period: "month",
      nowIso: "2026-12-27T00:00:00.000Z",
    });
    const groups = groupModuleCards(cards);
    assert.deepEqual(
      groups.map((g) => g.slug),
      ["registration", "teams"],
    );
    const teams = groups[1];
    assert.equal(teams.name, "Teams");
    assert.equal(teams.free?.status, "included");
    assert.equal(teams.full?.status, "available");
    assert.ok(groups.length <= 11);
  });
});

describe("buildModuleCards", () => {
  it("filters by audience and active, sorts by sort_order", () => {
    const keys = cards().map((c) => c.module.key);
    assert.deepEqual(keys, [
      "registrations",
      "teams_basic",
      "hackathon_ops",
      "certificates",
      "ai_designer",
      "analytics_basic",
    ]);
  });

  it("maps statuses", () => {
    const list = cards();
    assert.equal(status(list, "registrations"), "included");
    assert.equal(status(list, "teams_basic"), "available");
    assert.equal(status(list, "hackathon_ops"), "needs_dependency");
    assert.equal(status(list, "certificates"), "unpriced");
    assert.equal(status(list, "ai_designer"), "coming_soon");
    assert.equal(status(list, "analytics_basic"), "available");
  });

  it("unbuilt modules are coming soon even when included or not flagged (Phase E)", () => {
    const list = buildModuleCards({
      catalog: [mod("ushers_ops"), mod("api_access", { sort_order: 2 })],
      audience: "organizer",
      includedKeys: new Set(["ushers_ops"]),
      installs: [],
      currency: "PKR",
      period: "month",
      nowIso: NOW,
    });
    assert.deepEqual(
      list.map((c) => c.status),
      ["coming_soon", "coming_soon"],
    );
    assert.equal(canRequestInstall(list[1]).ok, false);
  });

  it("an active install satisfies dependencies; pending does not", () => {
    const withTeams = cards([{ module_key: "teams_basic", status: "active" }]);
    assert.equal(status(withTeams, "teams_basic"), "active");
    assert.equal(status(withTeams, "hackathon_ops"), "available");
    const pendingTeams = cards([{ module_key: "teams_basic", status: "pending_payment" }]);
    assert.equal(status(pendingTeams, "teams_basic"), "pending");
    assert.equal(status(pendingTeams, "hackathon_ops"), "needs_dependency");
  });

  it("grace shows as grace until grace_until", () => {
    const list = cards([
      { module_key: "teams_basic", status: "grace", grace_until: "2026-12-20T00:00:00Z" },
    ]);
    assert.equal(status(list, "teams_basic"), "grace");
    const expired = cards([
      { module_key: "teams_basic", status: "grace", grace_until: "2026-12-01T00:00:00Z" },
    ]);
    assert.equal(status(expired, "teams_basic"), "available");
  });
});

describe("canRequestInstall", () => {
  it("allows available/active/grace, refuses the rest with a reason", () => {
    const list = cards([{ module_key: "teams_basic", status: "active" }]);
    assert.equal(canRequestInstall(list.find((c) => c.module.key === "teams_basic")).ok, true);
    const deps = canRequestInstall(cards().find((c) => c.module.key === "hackathon_ops"));
    assert.equal(deps.ok, false);
    assert.match(deps.ok ? "" : deps.error, /Install teams_basic first/);
    assert.equal(
      canRequestInstall(cards().find((c) => c.module.key === "registrations")).ok,
      false,
    );
    assert.equal(canRequestInstall(undefined).ok, false);
  });
});

describe("nextPeriodEnd", () => {
  it("adds a month or a year from now", () => {
    assert.equal(nextPeriodEnd(NOW, "month"), "2027-01-06T12:00:00.000Z");
    assert.equal(nextPeriodEnd(NOW, "year"), "2027-12-06T12:00:00.000Z");
  });
  it("extends an unexpired term from its end, not from now", () => {
    assert.equal(
      nextPeriodEnd(NOW, "month", "2026-12-20T00:00:00.000Z"),
      "2027-01-20T00:00:00.000Z",
    );
    assert.equal(
      nextPeriodEnd(NOW, "month", "2026-11-01T00:00:00.000Z"),
      "2027-01-06T12:00:00.000Z",
    );
  });
});

describe("activeInstalledKeys — paid term expiry", () => {
  it("active purchase works until period end + 7 days, then stops", () => {
    const row = (end: string) => [{ module_key: "x", status: "active", current_period_end: end }];
    assert.equal(activeInstalledKeys(row("2026-12-01T12:00:00Z"), NOW).has("x"), true); // 5 days past
    assert.equal(activeInstalledKeys(row("2026-11-25T12:00:00Z"), NOW).has("x"), false); // 11 days past
    assert.equal(
      activeInstalledKeys(
        [{ module_key: "x", status: "active", current_period_end: null }],
        NOW,
      ).has("x"),
      true,
    );
  });
});

function ckMod(key: string, price: number | null, depends: string[] = [], sort = 10): _McModule {
  return {
    key,
    name: key,
    description: null,
    audience: "organizer",
    depends_on: depends,
    price_monthly_pkr: price,
    price_yearly_pkr: price == null ? null : price * 10,
    price_monthly_usd: null,
    price_yearly_usd: null,
    is_active: true,
    coming_soon: false,
    sort_order: sort,
  };
}

const ckCatalog = [
  ckMod("registrations", 2000, [], 20),
  ckMod("teams_basic", 1000, [], 50),
  ckMod("hackathon_ops", 5000, ["registrations", "teams_basic"], 60),
  ckMod("certificates", 1500, ["registrations"], 70),
  ckMod("sponsors_basic", null, [], 80),
];

function ckCards(included: string[] = [], period: "month" | "year" = "month") {
  return _mcBuild({
    catalog: ckCatalog,
    audience: "organizer",
    includedKeys: new Set(included),
    installs: [],
    currency: "PKR",
    period,
    nowIso: "2026-12-21T00:00:00.000Z",
  });
}

describe("moduleCheckout", () => {
  it("adds missing dependencies and totals the order", () => {
    const r = _mcCheckout(ckCards(), ["hackathon_ops"]);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.deepEqual(
      r.items.map((c) => c.module.key),
      ["registrations", "teams_basic", "hackathon_ops"],
    );
    assert.deepEqual(r.added.sort(), ["registrations", "teams_basic"]);
    assert.equal(r.total, 8000);
  });

  it("skips dependencies the plan already includes", () => {
    const r = _mcCheckout(ckCards(["registrations"]), ["certificates"]);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.deepEqual(
      r.items.map((c) => c.module.key),
      ["certificates"],
    );
    assert.equal(r.total, 1500);
  });

  it("uses yearly prices for a yearly order", () => {
    const r = _mcCheckout(ckCards([], "year"), ["registrations"]);
    assert.ok(r.ok && r.total === 20000 && r.period === "year");
  });

  it("refuses empty, unpriced and already-owned selections", () => {
    assert.equal(_mcCheckout(ckCards(), []).ok, false);
    assert.equal(_mcCheckout(ckCards(), ["sponsors_basic"]).ok, false);
    assert.equal(_mcCheckout(ckCards(["registrations"]), ["registrations"]).ok, false);
    assert.equal(_mcCheckout(ckCards(), ["nope"]).ok, false);
  });
});
