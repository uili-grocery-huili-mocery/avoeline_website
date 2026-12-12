import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registrationFlow } from "../overviewFlow.logic";

describe("registrationFlow", () => {
  const regs = [
    { status: "confirmed" },
    { status: "checked_in" },
    { status: "pending", proofPath: "p.png", paymentStatus: "pending" },
    { status: "pending" },
    { status: "cancelled" },
  ];

  it("counts each stage and skips cancelled", () => {
    const [reg, review, conf, door] = registrationFlow(regs, { started: true });
    assert.equal(reg.count, 4);
    assert.equal(review.count, 2);
    assert.equal(review.state, "waiting");
    assert.equal(review.hint, "1 payment proof · 1 approval");
    assert.equal(conf.count, 2);
    assert.equal(conf.hint, "50% of registered");
    assert.equal(door.count, 1);
    assert.equal(door.hint, "50% of confirmed");
  });

  it("before the event, check-in is upcoming with the doors date", () => {
    const door = registrationFlow(
      regs.filter((r) => r.status !== "checked_in"),
      { started: false, doorsOpenLabel: "14 Dec 2026" },
    )[3];
    assert.equal(door.state, "upcoming");
    assert.equal(door.hint, "Opens 14 Dec 2026");
  });

  it("early check-ins count as under way even before the start date", () => {
    const door = registrationFlow(regs, { started: false, doorsOpenLabel: "14 Dec 2026" })[3];
    assert.equal(door.state, "done");
    assert.equal(door.hint, "50% of confirmed");
  });

  it("an empty event reads as not started", () => {
    const steps = registrationFlow([], { started: false });
    assert.deepEqual(
      steps.map((s) => s.state),
      ["upcoming", "upcoming", "upcoming", "upcoming"],
    );
  });
});
