import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { auditGate, gatedAdvisories } from "../auditGate.mjs";

const adv = (id, pkg, severity) => ({
  source: 1,
  name: pkg,
  dependency: pkg,
  severity,
  title: `${pkg} issue`,
  url: `https://github.com/advisories/${id}`,
});
const report = (fixAvailable = false) => ({
  vulnerabilities: {
    domutils: {
      name: "domutils",
      severity: "high",
      via: [
        adv("GHSA-aaaa-bbbb-cccc", "domutils", "high"),
        adv("GHSA-mod1-mod1-mod1", "domutils", "moderate"),
      ],
      fixAvailable,
    },
    htmlparser2: { name: "htmlparser2", severity: "high", via: ["domutils"], fixAvailable: false },
  },
});
const list = (reviewBy = "2027-03-31") => ({
  accepted: [{ id: "GHSA-aaaa-bbbb-cccc", package: "domutils", reviewBy }],
});

describe("nightly npm audit gate", () => {
  it("collects only high/critical advisories, once each", () => {
    assert.deepEqual(
      gatedAdvisories(report()).map((a) => a.id),
      ["GHSA-aaaa-bbbb-cccc"],
    );
  });
  it("passes when every high advisory is accepted and in date", () => {
    const r = auditGate(report(), list(), "2027-01-15");
    assert.equal(r.ok, true);
    assert.equal(r.accepted.length, 1);
  });
  it("fails on a new high/critical advisory", () => {
    const rep = report();
    rep.vulnerabilities.ws = {
      name: "ws",
      severity: "critical",
      via: [adv("GHSA-new0-new0-new0", "ws", "critical")],
      fixAvailable: true,
    };
    const r = auditGate(rep, list(), "2027-01-15");
    assert.equal(r.ok, false);
    assert.match(r.problems.join("\n"), /GHSA-new0-new0-new0.*not accepted/);
  });
  it("fails after the review-by date", () => {
    const r = auditGate(report(), list("2027-03-31"), "2027-04-01");
    assert.equal(r.ok, false);
    assert.match(r.problems[0], /review it again/);
  });
  it("fails once a normal fix appears for an accepted advisory", () => {
    const r = auditGate(report(true), list(), "2027-01-15");
    assert.equal(r.ok, false);
    assert.match(r.problems[0], /fix is now available/);
  });
});
