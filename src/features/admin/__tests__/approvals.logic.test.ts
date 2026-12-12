import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { orderQueues, waitingFor } from "../approvals.logic";

describe("orderQueues", () => {
  const counts = {
    vendors: { count: 0 },
    billing: { count: 2, oldestAt: "2026-12-10T00:00:00Z" },
    support: { count: 5, oldestAt: "2026-12-01T00:00:00Z" },
    categories: { count: 1 },
  };

  it("hides queues the admin does not hold", () => {
    const rows = orderQueues(counts, (area) => area === "vendors");
    assert.deepEqual(
      rows.map((r) => r.key),
      ["vendors"],
    );
  });

  it("puts waiting queues first, longest wait first, then empty ones", () => {
    const rows = orderQueues(counts, () => true);
    assert.deepEqual(
      rows.map((r) => r.key),
      ["support", "billing", "categories", "vendors"],
    );
    assert.equal(rows[1].href, "/admin/billing/pending");
  });
});

describe("waitingFor", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  it("reads hours, then days", () => {
    assert.equal(waitingFor("2026-12-12T11:30:00Z", now), "Waiting under an hour");
    assert.equal(waitingFor("2026-12-12T07:00:00Z", now), "Waiting 5 hours");
    assert.equal(waitingFor("2026-12-09T12:00:00Z", now), "Waiting 3 days");
    assert.equal(waitingFor(null, now), "");
  });
});
