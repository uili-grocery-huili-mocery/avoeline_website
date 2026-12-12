import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyMatrix, cellName, planAcceptsModule } from "../planMatrix.logic";

const modules = [
  { key: "registrations", audience: "organizer" },
  { key: "certificates", audience: "organizer" },
  { key: "vendor_quotes", audience: "vendor" },
];

describe("planAcceptsModule", () => {
  it("matches audience; both takes everything; null means organizer", () => {
    assert.equal(planAcceptsModule("organizer", "vendor"), false);
    assert.equal(planAcceptsModule("vendor", "vendor"), true);
    assert.equal(planAcceptsModule("both", "vendor"), true);
    assert.equal(planAcceptsModule(null, "organizer"), true);
  });
});

describe("applyMatrix", () => {
  const free = {
    id: "p1",
    key: "free",
    audience: "organizer",
    included_modules: ["registrations"],
  };
  const pro = {
    id: "p2",
    key: "pro",
    audience: "organizer",
    included_modules: ["registrations", "legacy_inactive"],
  };

  it("returns only changed plans, in registry order", () => {
    const out = applyMatrix([free, pro], modules, [
      cellName("p1", "registrations"),
      cellName("p2", "certificates"),
      cellName("p2", "registrations"),
    ]);
    assert.deepEqual(out, [
      { id: "p2", key: "pro", included: ["registrations", "certificates", "legacy_inactive"] },
    ]);
  });

  it("keeps modules not shown in the grid and ignores cells the audience can't take", () => {
    const out = applyMatrix([pro], modules, [cellName("p2", "vendor_quotes")]);
    assert.deepEqual(out, [{ id: "p2", key: "pro", included: ["legacy_inactive"] }]);
  });

  it("unticking everything empties the shown modules", () => {
    const out = applyMatrix([free], modules, []);
    assert.deepEqual(out, [{ id: "p1", key: "free", included: [] }]);
  });
});
