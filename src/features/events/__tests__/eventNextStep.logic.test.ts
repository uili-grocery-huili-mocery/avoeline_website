import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { eventNextStep } from "../eventNextStep.logic";

const base = {
  base: "/organizer/o/events/e",
  takesRegistrations: true,
  registrations: 0,
  checkedIn: 0,
  certificatesIssued: 0,
  certificatesAvailable: true,
};

describe("eventNextStep (S8)", () => {
  it("draft → publish", () => {
    assert.match(eventNextStep({ ...base, lifecycle: "draft" })!.text, /draft/);
  });
  it("live with no sign-ups → share the link", () => {
    const s = eventNextStep({ ...base, lifecycle: "upcoming" })!;
    assert.equal(s.href, "/organizer/o/events/e#registration-link");
  });
  it("happening now → check-in", () => {
    const s = eventNextStep({ ...base, lifecycle: "ongoing", registrations: 40 })!;
    assert.equal(s.href, "/organizer/o/events/e/attendees");
  });
  it("finished, no certificates → certificates; already issued → nothing", () => {
    const s = eventNextStep({ ...base, lifecycle: "completed", registrations: 40, checkedIn: 31 })!;
    assert.match(s.text, /31 people checked in/);
    assert.equal(
      eventNextStep({ ...base, lifecycle: "completed", registrations: 40, certificatesIssued: 5 }),
      null,
    );
  });
  it("nothing to suggest for an upcoming event that already has sign-ups, or cancelled", () => {
    assert.equal(eventNextStep({ ...base, lifecycle: "upcoming", registrations: 3 }), null);
    assert.equal(eventNextStep({ ...base, lifecycle: "cancelled" }), null);
  });
});
