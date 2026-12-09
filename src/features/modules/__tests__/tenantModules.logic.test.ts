import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  activeInstalledKeys,
  EVENT_OPT_IN_MODULES,
  eventModuleEnabled,
  missingDependencies,
  readOnlyInstalledKeys,
  renewalReminderStage,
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

describe("readOnlyInstalledKeys (S4)", () => {
  it("lists modules lapsed within 30 days, never active ones", () => {
    const keys = readOnlyInstalledKeys(
      [
        // term ended 10 days ago → leeway (7d) over 3 days ago → read-only
        {
          module_key: "hackathon_ops",
          status: "active",
          current_period_end: "2026-11-26T12:00:00Z",
        },
        // removed, grace ended 5 days ago → read-only
        { module_key: "certificates", status: "grace", grace_until: "2026-12-01T12:00:00Z" },
        // lapsed 60 days ago → gone
        { module_key: "teams_basic", status: "grace", grace_until: "2026-10-01T00:00:00Z" },
        // still in leeway → full, not read-only
        {
          module_key: "vendor_store",
          status: "active",
          current_period_end: "2026-12-04T00:00:00Z",
        },
        { module_key: "ushers_ops", status: "pending_payment" },
      ],
      NOW,
    );
    assert.deepEqual([...keys].sort(), ["certificates", "hackathon_ops"]);
  });
});

describe("renewalReminderStage (S4)", () => {
  const row = (end: string) => ({ module_key: "x", status: "active", current_period_end: end });
  it("week, day, ended, lapsed, then nothing", () => {
    assert.equal(renewalReminderStage(row("2026-12-11T12:00:00Z"), NOW), "week");
    assert.equal(renewalReminderStage(row("2026-12-07T00:00:00Z"), NOW), "day");
    assert.equal(renewalReminderStage(row("2026-12-03T12:00:00Z"), NOW), "ended");
    assert.equal(renewalReminderStage(row("2026-11-28T12:00:00Z"), NOW), "lapsed");
    assert.equal(renewalReminderStage(row("2026-11-01T00:00:00Z"), NOW), null);
    assert.equal(renewalReminderStage(row("2027-01-30T00:00:00Z"), NOW), null);
  });
  it("ignores open-ended and non-active installs", () => {
    assert.equal(renewalReminderStage({ module_key: "x", status: "active" }, NOW), null);
    assert.equal(
      renewalReminderStage(
        { module_key: "x", status: "grace", current_period_end: "2026-12-07T00:00:00Z" },
        NOW,
      ),
      null,
    );
  });
});
