import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  activeInstalledKeys,
  EVENT_OPT_IN_MODULES,
  eventModuleEnabled,
  missingDependencies,
} from "@/src/features/modules/tenantModules.logic";

const NOW = "2026-12-06T12:00:00.000Z";

describe("activeInstalledKeys", () => {
  it("counts active, and grace until grace_until", () => {
    const keys = activeInstalledKeys(
      [
        { module_key: "certificates", status: "active" },
        { module_key: "hackathon_ops", status: "grace", grace_until: "2026-12-20T00:00:00Z" },
        { module_key: "teams_basic", status: "grace", grace_until: null },
        { module_key: "sponsors_basic", status: "grace", grace_until: "2026-12-01T00:00:00Z" },
        { module_key: "vendor_store", status: "pending_payment" },
        { module_key: "ai_designer", status: "removed" },
      ],
      NOW,
    );
    assert.deepEqual([...keys].sort(), ["certificates", "hackathon_ops", "teams_basic"]);
  });

  it("empty rows → empty set", () => {
    assert.equal(activeInstalledKeys([], NOW).size, 0);
  });
});

describe("eventModuleEnabled", () => {
  it("opt-in modules (hackathon) are off without a row", () => {
    assert.equal(EVENT_OPT_IN_MODULES.has("hackathon_ops"), true);
    assert.equal(eventModuleEnabled(null, { optIn: true }), false);
    assert.equal(eventModuleEnabled({ enabled: true }, { optIn: true }), true);
  });

  it("other modules are on unless a row disables them", () => {
    assert.equal(eventModuleEnabled(null, { optIn: false }), true);
    assert.equal(eventModuleEnabled({ enabled: false }, { optIn: false }), false);
    assert.equal(eventModuleEnabled({ enabled: null }, { optIn: false }), true);
  });
});

describe("missingDependencies", () => {
  it("lists dependencies not available", () => {
    assert.deepEqual(
      missingDependencies(["registrations", "teams_basic"], new Set(["registrations"])),
      ["teams_basic"],
    );
    assert.deepEqual(missingDependencies(null, new Set()), []);
  });
});
