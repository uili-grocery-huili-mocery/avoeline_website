import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkInRate, deriveAttentionItems, isProofReview } from "../attention.logic";

const counts = (over: Partial<Parameters<typeof deriveAttentionItems>[1][number]>) => ({
  eventId: "e1",
  eventTitle: "Takkra",
  proofsToReview: 0,
  proofsOverADay: 0,
  approvalsPending: 0,
  ...over,
});

describe("deriveAttentionItems", () => {
  it("returns nothing when nothing is waiting", () => {
    assert.deepEqual(deriveAttentionItems("o1", [counts({})], []), []);
  });

  it("puts overdue payment proofs first, then approvals, then drafts", () => {
    const items = deriveAttentionItems(
      "o1",
      [
        counts({ eventId: "a", eventTitle: "A", approvalsPending: 9 }),
        counts({ eventId: "b", eventTitle: "B", proofsToReview: 2 }),
        counts({ eventId: "c", eventTitle: "C", proofsToReview: 1, proofsOverADay: 1 }),
      ],
      [{ eventId: "d", eventTitle: "D" }],
    );
    assert.deepEqual(
      items.map((i) => i.key),
      ["proofs-c", "proofs-b", "approvals-a", "draft-d"],
    );
    assert.equal(items[0].title, "1 payment proof");
    assert.equal(items[0].detail, "C · 1 waiting over 24 hours");
    assert.equal(items[0].href, "/organizer/o1/events/c/attendees");
    assert.equal(items[2].title, "9 registrations to approve");
    assert.equal(items[3].href, "/organizer/o1/events/d");
  });

  it("caps the list", () => {
    const drafts = Array.from({ length: 9 }, (_, i) => ({ eventId: `d${i}`, eventTitle: "D" }));
    assert.equal(deriveAttentionItems("o1", [], drafts, 4).length, 4);
  });
});

describe("checkInRate", () => {
  it("is null with no registrations", () => {
    assert.equal(checkInRate(0, 0), null);
  });
  it("rounds and caps at 100", () => {
    assert.equal(checkInRate(3, 2), 66.7);
    assert.equal(checkInRate(1005, 1003), 99.8);
    assert.equal(checkInRate(2, 5), 100);
  });
});

describe("isProofReview", () => {
  it("an unpaid uploaded proof is a review, whatever the stored status", () => {
    assert.equal(isProofReview({ payment_proof_path: "p.png", payment_status: "pending" }), true);
    assert.equal(isProofReview({ payment_proof_path: "p.png", payment_status: "paid" }), false);
    assert.equal(isProofReview({ payment_proof_path: null, payment_status: "pending" }), false);
  });
});
