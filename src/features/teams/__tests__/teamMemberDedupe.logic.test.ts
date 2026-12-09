import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dedupeTeamMembers, memberInSubset } from "../teamMemberDedupe.logic";

describe("dedupeTeamMembers", () => {
  it("merges an account row and an email-only invite for the same person", () => {
    const out = dedupeTeamMembers([
      { id: "a", userId: "u1", role: "lead", email: null, user: { email: "Sara@x.com" } },
      { id: "b", userId: null, role: "member", email: "sara@x.com" },
      { id: "c", userId: "u2", role: "member", email: "ali@x.com" },
    ]);
    assert.deepEqual(
      out.map((m) => [m.id, m.aliasIds]),
      [
        ["a", ["b"]],
        ["c", []],
      ],
    );
  });

  it("keeps the lead / linked row even when the invite came first", () => {
    const out = dedupeTeamMembers([
      { id: "invite", userId: null, role: "member", email: "sara@x.com" },
      { id: "acct", userId: "u1", role: "lead", user: { email: "sara@x.com" } },
    ]);
    assert.equal(out.length, 1);
    assert.equal(out[0]!.id, "acct");
    assert.deepEqual(out[0]!.aliasIds, ["invite"]);
  });

  it("keeps people without any email or account as separate rows", () => {
    const out = dedupeTeamMembers([
      { id: "x", userId: null, email: null },
      { id: "y", userId: null, email: null },
    ]);
    assert.equal(out.length, 2);
  });

  it("finds a member in a saved subset by an alias id", () => {
    assert.equal(memberInSubset({ id: "a", aliasIds: ["b"] }, ["b"]), true);
    assert.equal(memberInSubset({ id: "a", aliasIds: [] }, ["z"]), false);
  });
});
