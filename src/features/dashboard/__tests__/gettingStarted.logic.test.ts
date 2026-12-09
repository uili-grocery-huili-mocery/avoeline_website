import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { gettingStartedComplete, gettingStartedSteps } from "../gettingStarted.logic";

const empty = {
  gmailConnected: false,
  events: [],
  hasRegistration: false,
  hasCheckIn: false,
  hasCertificate: false,
};

describe("gettingStartedSteps (S8)", () => {
  it("a new organizer has nothing done and is sent to create an event", () => {
    const steps = gettingStartedSteps("org1", empty);
    assert.equal(steps.filter((s) => s.done).length, 0);
    assert.equal(steps.find((s) => s.key === "create")!.href, "/organizer/org1/events/create");
    // No event yet → event-specific steps fall back to the events list.
    assert.equal(steps.find((s) => s.key === "checkin")!.href, "/organizer/org1/events");
  });

  it("points publish at the newest draft and later steps at the newest live event", () => {
    const steps = gettingStartedSteps("org1", {
      ...empty,
      gmailConnected: true,
      events: [
        { id: "old", title: "Old", status: "published", createdAt: "2026-01-01" },
        { id: "d1", title: "Draft A", status: "draft", createdAt: "2026-11-01" },
        { id: "live", title: "Live", status: "published", createdAt: "2026-10-01" },
      ],
      hasRegistration: true,
    });
    const by = Object.fromEntries(steps.map((s) => [s.key, s]));
    assert.equal(by.gmail!.done, true);
    assert.equal(by.publish!.done, true);
    assert.equal(by.share!.done, true);
    assert.equal(by.checkin!.href, "/organizer/org1/events/live/attendees");
    assert.equal(by.certificates!.href, "/organizer/org1/events/live/certificates");
    assert.equal(gettingStartedComplete(steps), false);
  });

  it("is complete when every step is done", () => {
    const steps = gettingStartedSteps("org1", {
      gmailConnected: true,
      events: [{ id: "e", title: "E", status: "published" }],
      hasRegistration: true,
      hasCheckIn: true,
      hasCertificate: true,
    });
    assert.equal(gettingStartedComplete(steps), true);
  });
});
