import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { seatDelta } from "../staffSeats.logic";

const owner = { userId: "owner", email: "org@x.com" };

describe("seatDelta (S5 staff seats)", () => {
  it("counts each person once across teams and ignores the organizer", () => {
    const existing = [
      { userId: "owner" },
      { userId: "u1", user: { email: "sara@x.com" } },
      { email: "SARA@x.com" }, // same person invited by email on another team
      { email: "ali@x.com" },
    ];
    assert.deepEqual(seatDelta(existing, [], owner), { current: 2, adding: 0 });
  });

  it("only new people add seats", () => {
    const existing = [{ email: "ali@x.com" }];
    const incoming = [{ email: "ali@x.com" }, { email: "new@x.com" }, { email: "new@x.com" }];
    assert.deepEqual(seatDelta(existing, incoming, owner), { current: 1, adding: 1 });
  });

  it("adding the organizer themself is free", () => {
    assert.deepEqual(seatDelta([], [{ email: "org@x.com" }], owner), { current: 0, adding: 0 });
  });
});
