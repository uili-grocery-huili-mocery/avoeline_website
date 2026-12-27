import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveModuleAccessFromRows, withFreeLevelFallback } from "../resolveModuleAccess.logic";

describe("expenses_basic fallback (Phase 1: nobody loses Expenses)", () => {
  it("anyone with events_dashboard keeps Expenses", () => {
    const out = withFreeLevelFallback({ expenses_basic: false, events_dashboard: true });
    assert.equal(out.expenses_basic, true);
  });
  it("an explicit deny on expenses_basic still wins", () => {
    const out = withFreeLevelFallback(
      { expenses_basic: false, events_dashboard: true },
      new Set(["expenses_basic"]),
    );
    assert.equal(out.expenses_basic, false);
  });
  it("no events_dashboard, no plan key: no Expenses", () => {
    assert.equal(
      withFreeLevelFallback({ expenses_basic: false, events_dashboard: false }).expenses_basic,
      false,
    );
  });
});
import { overrideLive } from "../overrideLive.logic";
import { FREE_MODULE_KEYS, PAID_MODULE_KEYS } from "../moduleKeys";

const FREE = [...FREE_MODULE_KEYS];
// Phase 2: certificates and vendor_store are free levels; their full levels are paid.
const PARTIAL = [...FREE, "certificates_full", "hackathon_ops", "teams_advanced_roles"];
const FULL = [...FREE, ...PAID_MODULE_KEYS];
const NOW = "2026-11-15T12:00:00.000Z";

function resolve(
  partial: Partial<Parameters<typeof resolveModuleAccessFromRows>[0]> & {
    moduleKey: string;
  },
) {
  return resolveModuleAccessFromRows({
    nowIso: NOW,
    personalOverrides: [],
    orgOverrides: [],
    profileOrgId: null,
    clubAccessEnabled: false,
    planIncludedModules: FREE,
    planIsActive: true,
    overrideLive,
    ...partial,
  });
}

describe("resolveModuleAccessFromRows — plan matrix", () => {
  it("Social Lite denies full levels / ushers_ops / ai_designer", () => {
    for (const key of [
      "vendor_store_full",
      "certificates_full",
      "ushers_ops",
      "ai_designer",
    ] as const) {
      assert.equal(resolve({ moduleKey: key, planIncludedModules: FREE }), false);
    }
  });

  it("Social Lite allows free keys", () => {
    assert.equal(resolve({ moduleKey: "events_dashboard", planIncludedModules: FREE }), true);
    assert.equal(resolve({ moduleKey: "ai_planner", planIncludedModules: FREE }), true);
  });

  it("Partial Ops allows listed paid keys only", () => {
    assert.equal(resolve({ moduleKey: "certificates_full", planIncludedModules: PARTIAL }), true);
    assert.equal(resolve({ moduleKey: "hackathon_ops", planIncludedModules: PARTIAL }), true);
    assert.equal(
      resolve({ moduleKey: "teams_advanced_roles", planIncludedModules: PARTIAL }),
      true,
    );
    assert.equal(resolve({ moduleKey: "vendor_store_full", planIncludedModules: PARTIAL }), false);
    assert.equal(resolve({ moduleKey: "ai_designer", planIncludedModules: PARTIAL }), false);
    assert.equal(resolve({ moduleKey: "ushers_ops", planIncludedModules: PARTIAL }), false);
  });

  it("Full allows organizer paid keys", () => {
    for (const key of PAID_MODULE_KEYS) {
      assert.equal(resolve({ moduleKey: key, planIncludedModules: FULL }), true);
    }
  });

  it("inactive plan denies after overrides/club", () => {
    assert.equal(
      resolve({
        moduleKey: "vendor_store",
        planIncludedModules: FULL,
        planIsActive: false,
      }),
      false,
    );
  });
});

describe("resolveModuleAccessFromRows — overrides", () => {
  it("grant unlocks Social Lite module", () => {
    assert.equal(
      resolve({
        moduleKey: "certificates",
        planIncludedModules: FREE,
        personalOverrides: [{ denied: false, expires_at: null }],
      }),
      true,
    );
  });

  it("deny beats grant", () => {
    assert.equal(
      resolve({
        moduleKey: "certificates",
        planIncludedModules: FULL,
        personalOverrides: [
          { denied: false, expires_at: null },
          { denied: true, expires_at: null },
        ],
      }),
      false,
    );
  });

  it("expired grant is ignored", () => {
    assert.equal(
      resolve({
        moduleKey: "certificates_full",
        planIncludedModules: FREE,
        personalOverrides: [{ denied: false, expires_at: "2020-01-01T00:00:00.000Z" }],
      }),
      false,
    );
  });

  it("plan includes module + deny override → denied", () => {
    assert.equal(
      resolve({
        moduleKey: "vendor_store",
        planIncludedModules: FULL,
        personalOverrides: [{ denied: true, expires_at: null }],
      }),
      false,
    );
  });

  it("org grant unlocks when personal has none", () => {
    assert.equal(
      resolve({
        moduleKey: "certificates",
        planIncludedModules: FREE,
        profileOrgId: "org-1",
        orgOverrides: [{ denied: false, expires_at: null, target_org_id: "org-1" }],
      }),
      true,
    );
  });

  it("club access unlocks without plan", () => {
    assert.equal(
      resolve({
        moduleKey: "hackathon_ops",
        planIncludedModules: FREE,
        clubAccessEnabled: true,
      }),
      true,
    );
  });
});

describe("resolveModuleAccessFromRows — P2 installed modules (tenant_modules)", () => {
  it("an active install grants a module the plan does not include", () => {
    assert.equal(resolve({ moduleKey: "hackathon_ops", planIncludedModules: FREE }), false);
    assert.equal(
      resolve({ moduleKey: "hackathon_ops", planIncludedModules: FREE, tenantModuleActive: true }),
      true,
    );
  });

  it("an install keeps working while the base plan is inactive", () => {
    assert.equal(
      resolve({ moduleKey: "certificates", planIsActive: false, tenantModuleActive: true }),
      true,
    );
    assert.equal(resolve({ moduleKey: "certificates", planIsActive: false }), false);
  });

  it("a live personal deny still beats an install", () => {
    assert.equal(
      resolve({
        moduleKey: "certificates",
        tenantModuleActive: true,
        personalOverrides: [{ denied: true, expires_at: null }],
      }),
      false,
    );
  });

  it("no install leaves existing plan behaviour unchanged", () => {
    for (const key of FULL) {
      assert.equal(
        resolve({ moduleKey: key, planIncludedModules: FULL, tenantModuleActive: false }),
        true,
      );
    }
  });
});
