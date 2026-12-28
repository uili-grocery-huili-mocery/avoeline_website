import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Source regressions — cert/hackathon/vendor mutations refuse without module. */
describe("module gate source regressions (T9)", () => {
  it("certificate issue returns MODULE when locked", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/certificates/actions/issueCertificates.action.ts"),
      "utf8",
    );
    // Phase 3: event-scoped (an Event Pass on the event counts).
    assert.match(src, /hasEventModuleAccess\(event\.organizerId,\s*event\.id,\s*"certificates"\)/);
    assert.match(src, /safeFail\("MODULE"/);
  });

  it("booking create gates vendor_store", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/bookings/bookings.service.ts"),
      "utf8",
    );
    assert.match(src, /hasModuleAccess\(organizerId,\s*"vendor_store"\)/);
    assert.match(src, /MODULE:\s*Vendor Marketplace/);
  });

  it("assertEventActor gates hackathon, vendors, certificates, access and sponsors tabs", async () => {
    const src = readFileSync(join(process.cwd(), "src/features/events/ownership.ts"), "utf8");
    assert.match(src, /EVENT_TAB_GATES\[tab\]/);
    assert.match(src, /eventPassesModuleGate/);
    // Phase E: the tab → module map is generated from module manifests.
    const { EVENT_TAB_GATES } = await import("@/src/lib/eventTabGates.generated");
    for (const tab of ["competitions", "tasks", "submissions", "scoreboard", "settings"])
      assert.deepEqual(EVENT_TAB_GATES[tab], ["hackathon_ops"], tab);
    assert.deepEqual(EVENT_TAB_GATES.vendors, ["vendor_store"]);
    assert.deepEqual(EVENT_TAB_GATES.certificates, ["certificates"]);
    assert.deepEqual(EVENT_TAB_GATES.access, ["access_control"]);
    assert.deepEqual(EVENT_TAB_GATES.sponsors, ["sponsors_basic"]);
  });

  it("sponsors actions, invite links and the AI Planner check their plan module (Phase E)", () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
    const orgs = read("src/features/organizations/actions/organizations.action.ts");
    assert.equal(orgs.match(/await ownedSponsorsEvent\(eventId\)/g)?.length, 4);
    assert.match(orgs, /eventPassesModuleGate\(event, "sponsors"\)/);
    assert.match(
      read("src/features/access/actions/inviteLinks.action.ts"),
      /eventPassesModuleGate\(event, "access"\)/,
    );
    const planner = read("src/features/ai_planner/actions/askPlanner.action.ts");
    assert.match(planner, /getCurrentUser\(\)/);
    assert.match(planner, /hasModuleAccess\(user\.userId, "ai_planner"\)/);
    assert.match(planner, /rateLimit\(/);
    assert.doesNotMatch(read("src/app/organizer/[organizer_id]/chatbot/page.tsx"), /"use server"/);
  });

  it("vendor booking detail enforces owner match", () => {
    const src = readFileSync(
      join(process.cwd(), "src/app/vendor/[vendor_id]/bookings/[booking_id]/page.tsx"),
      "utf8",
    );
    assert.match(src, /bookingVendorId !== vendor_id/);
    assert.match(src, /me\.userId !== vendor_id/);
  });
});
