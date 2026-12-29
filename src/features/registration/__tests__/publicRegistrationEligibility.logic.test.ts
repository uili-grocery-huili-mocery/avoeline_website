import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventLifecycle, isActiveLifecycle } from "@/src/lib/eventState";
import { duplicateProofLabel, findDuplicateProofs } from "../duplicateProof.logic";
import { normalizeTransactionRef, splitSystemAnswers } from "../forms/answers.logic";
import { freeSeatsFor } from "../occupancy";

/**
 * Mirrors assertPublicRegistrationEvent lifecycle rules without hitting Supabase.
 * Draft / completed must be CLOSED (not "Event not found").
 */
describe("public registration eligibility lifecycle", () => {
  it("draft is not active — proof upload must reject as closed", () => {
    const life = eventLifecycle("draft", { startDate: "2026-12-01" });
    assert.equal(life, "draft");
    assert.equal(isActiveLifecycle(life), false);
  });

  it("published upcoming is active", () => {
    const life = eventLifecycle("published", {
      startDate: "2099-01-01",
      endDate: "2099-01-02",
    });
    assert.equal(life, "upcoming");
    assert.equal(isActiveLifecycle(life), true);
  });

  it("completed is not active", () => {
    const life = eventLifecycle("published", {
      startDate: "2020-01-01",
      endDate: "2020-01-02",
    });
    assert.equal(life, "completed");
    assert.equal(isActiveLifecycle(life), false);
  });
});

// ── F1 (doc 30 §7): repeated payment-proof warning ──────────────────────────

describe("F1 duplicate proof warning", () => {
  const base = { groupId: null, transactionRef: null };
  const cand = (id: string, extra: Partial<Parameters<typeof findDuplicateProofs>[1][number]>) => ({
    id,
    groupId: null,
    proofChecksum: null,
    transactionRef: null,
    name: `Person ${id}`,
    eventId: "ev-1",
    eventTitle: "Summit",
    shortCode: `AVO-${id}`,
    ...extra,
  });

  it("flags the same file on two registrations, on both sides", () => {
    const a = { ...base, id: "a", proofChecksum: "abc" };
    const b = { ...base, id: "b", proofChecksum: "abc" };
    const hits = findDuplicateProofs(
      [a, b],
      [cand("a", { proofChecksum: "abc" }), cand("b", { proofChecksum: "abc" })],
    );
    assert.equal(hits.get("a")?.[0].registrationId, "b");
    assert.equal(hits.get("b")?.[0].registrationId, "a");
    assert.equal(hits.get("a")?.[0].reason, "same_file");
    assert.equal(
      duplicateProofLabel(hits.get("a")!),
      "Possible duplicate: also used by Person b, Summit",
    );
  });

  it("does not flag members of one group sharing a proof", () => {
    const a = { id: "a", groupId: "g1", proofChecksum: "abc", transactionRef: null };
    const hits = findDuplicateProofs(
      [a],
      [
        cand("a", { groupId: "g1", proofChecksum: "abc" }),
        cand("b", { groupId: "g1", proofChecksum: "abc" }),
      ],
    );
    assert.equal(hits.size, 0);
  });

  it("flags a repeated transaction ID; no proof means nothing to compare", () => {
    const a = { id: "a", groupId: null, proofChecksum: null, transactionRef: "TXN123" };
    const hits = findDuplicateProofs(
      [a],
      [cand("c", { transactionRef: "TXN123", eventTitle: "Other event" })],
    );
    assert.equal(hits.get("a")?.[0].reason, "same_transaction");
    assert.match(duplicateProofLabel(hits.get("a")!), /Other event$/);
    assert.equal(
      findDuplicateProofs([{ ...base, id: "x", proofChecksum: null }], [cand("y", {})]).size,
      0,
    );
  });

  it("normalizes transaction IDs: trimmed, no spaces, one letter case", () => {
    assert.equal(normalizeTransactionRef("  txn 12 ab "), "TXN12AB");
    assert.equal(normalizeTransactionRef("   "), null);
    assert.equal(normalizeTransactionRef(42), null);
    assert.equal(splitSystemAnswers({ name: "A", transaction_id: "ab c" }).transactionRef, "ABC");
    assert.equal("transaction_id" in splitSystemAnswers({ transaction_id: "x" }).custom, false);
  });
});

describe("F9: seats to fill from the waitlist", () => {
  it("fills only the free seats, never more than are waiting", () => {
    assert.equal(freeSeatsFor({ totalSeats: 50, taken: 48, waiting: 5 }), 2);
    assert.equal(freeSeatsFor({ totalSeats: 50, taken: 50, waiting: 5 }), 0);
    assert.equal(freeSeatsFor({ totalSeats: 50, taken: 40, waiting: 3 }), 3);
    assert.equal(freeSeatsFor({ totalSeats: 50, taken: 55, waiting: 3 }), 0);
  });
  it("unlimited (0) lets everyone in, capped per run; nobody waiting means nothing", () => {
    assert.equal(freeSeatsFor({ totalSeats: 0, taken: 10, waiting: 7 }), 7);
    assert.equal(freeSeatsFor({ totalSeats: 0, taken: 10, waiting: 500, max: 200 }), 200);
    assert.equal(freeSeatsFor({ totalSeats: 50, taken: 0, waiting: 0 }), 0);
  });
});
