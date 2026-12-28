import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyGuestEmailTokens,
  filterGuestRecipients,
  guestLinkFor,
  previewGuestEmailHtml,
  type GuestEmailRow,
} from "../guestEmail.logic";
import { owesPayment, waitlistPromotionStatus } from "../waitlistPromotion.logic";
import {
  PAYMENT_HOLD_CHOICES,
  parseHoldHours,
  paymentDeadlineLine,
  paymentDueAt,
  transferNoteLine,
  owesWithoutProof,
} from "@/src/lib/paymentHold.logic";
import {
  DEFAULT_WAITLIST_CLAIM_HOURS,
  WAITLIST_CLAIM_CHOICES,
  claimDeadlineLine,
  hasOpenClaim,
  parseClaimHours,
} from "@/src/lib/waitlistClaim.logic";

describe("waitlist promotion (doc 30 §6.2)", () => {
  it("a person who still owes money becomes awaiting payment, never confirmed", () => {
    assert.equal(
      waitlistPromotionStatus({
        finalPrice: 3500,
        paymentStatus: "pending",
        approvalRequired: false,
      }),
      "awaiting_payment",
    );
    assert.equal(
      waitlistPromotionStatus({
        finalPrice: "3500.00",
        paymentStatus: "pending",
        approvalRequired: true,
      }),
      "awaiting_payment",
    );
  });
  it("free or already-paid tickets follow the approval setting", () => {
    assert.equal(
      waitlistPromotionStatus({ finalPrice: 0, paymentStatus: "free", approvalRequired: false }),
      "confirmed",
    );
    assert.equal(
      waitlistPromotionStatus({ finalPrice: 0, paymentStatus: "free", approvalRequired: true }),
      "pending",
    );
    assert.equal(
      waitlistPromotionStatus({ finalPrice: 3500, paymentStatus: "paid", approvalRequired: false }),
      "confirmed",
    );
  });
  it("a failed payment still owes", () => {
    assert.equal(owesPayment({ finalPrice: 1000, paymentStatus: "failed" }), true);
    assert.equal(owesPayment({ finalPrice: null, paymentStatus: "pending" }), false);
  });
});

const rows: GuestEmailRow[] = [
  {
    id: "1",
    email: "a@ex.com",
    name: "A",
    kind: "invite",
    token: "tok1",
    openedAt: null,
    registeredAt: null,
    revokedAt: null,
    expiresAt: "",
    singleUse: false,
  },
  {
    id: "2",
    email: "b@ex.com",
    name: "B",
    kind: "invite",
    token: "tok2",
    openedAt: "2026-01-01T00:00:00.000Z",
    registeredAt: null,
    revokedAt: null,
    expiresAt: "",
    singleUse: false,
  },
  {
    id: "3",
    email: "c@ex.com",
    name: "C",
    kind: "whitelist",
    token: null,
    openedAt: null,
    registeredAt: null,
    revokedAt: null,
    expiresAt: "",
    singleUse: false,
  },
  {
    id: "4",
    email: "d@ex.com",
    name: "D",
    kind: "invite",
    token: "tok4",
    openedAt: null,
    registeredAt: null,
    revokedAt: "2026-01-02T00:00:00.000Z",
    expiresAt: "",
    singleUse: false,
    lastEmailStatus: "failed",
  },
];

describe("guestEmail.logic", () => {
  it("applies tokens", () => {
    const out = applyGuestEmailTokens("Hi {{name}} {{inviteLink}} {{eventLink}} {{email}}", {
      name: "Alex",
      inviteLink: "https://x/i",
      eventLink: "https://x/e",
      email: "a@ex.com",
    });
    assert.match(out, /Alex/);
    assert.match(out, /https:\/\/x\/i/);
  });

  it("builds invite vs event links", () => {
    assert.equal(
      guestLinkFor({ kind: "invite", token: "abc" }, "https://app/events/e1"),
      "https://app/events/e1?invite=abc",
    );
    assert.equal(
      guestLinkFor({ kind: "whitelist", token: null }, "https://app/events/e1?x=1"),
      "https://app/events/e1",
    );
  });

  it("filters recipients", () => {
    assert.deepEqual(
      filterGuestRecipients(rows, "all_pending").map((r) => r.id),
      ["1", "3"],
    );
    assert.deepEqual(
      filterGuestRecipients(rows, "not_opened").map((r) => r.id),
      ["1"],
    );
    assert.deepEqual(
      filterGuestRecipients(rows, "not_registered").map((r) => r.id),
      ["1", "2", "3"],
    );
    assert.deepEqual(
      filterGuestRecipients(rows, "selected", ["2", "4"]).map((r) => r.id),
      ["2"],
    );
  });

  it("builds preview html without raw script", () => {
    const preview = previewGuestEmailHtml("Sub {{name}}", "Body <b>x</b>\nline", {
      name: "Alex",
      inviteLink: "https://app/i",
      eventLink: "https://app/e",
      email: "a@ex.com",
    });
    assert.equal(preview.subject, "Sub Alex");
    assert.match(preview.html, /&lt;b&gt;/);
    assert.match(preview.html, /https:\/\/app\/i/);
  });
});

describe("F2 payment code and seat timer", () => {
  const now = new Date("2027-01-10T10:00:00Z");
  it("only allows off, 1, 6, 24, 48 or 72 hours", () => {
    assert.deepEqual([...PAYMENT_HOLD_CHOICES], [0, 1, 6, 24, 48, 72]);
    assert.equal(parseHoldHours("24"), 24);
    assert.equal(parseHoldHours("5"), 0);
    assert.equal(parseHoldHours(null), 0);
  });
  it("sets a deadline only for someone who owes money and has sent no proof", () => {
    const base = { holdHours: 6, owesMoney: true, hasProof: false, inGroup: false, now };
    assert.equal(paymentDueAt(base), "2027-01-10T16:00:00.000Z");
    assert.equal(paymentDueAt({ ...base, holdHours: 0 }), null);
    assert.equal(paymentDueAt({ ...base, owesMoney: false }), null);
    assert.equal(paymentDueAt({ ...base, hasProof: true }), null);
    assert.equal(paymentDueAt({ ...base, inGroup: true }), null);
  });
  it("wording for the ticket page and email", () => {
    assert.equal(
      transferNoteLine("AVO-ABC123"),
      "Write this code in your transfer note: AVO-ABC123",
    );
    assert.equal(transferNoteLine(""), "");
    const line = paymentDeadlineLine("2027-01-10T16:00:00.000Z", "Asia/Karachi");
    assert.match(
      line,
      /^Pay and upload your proof by 10 Jan.*9:00.*pm\. After that, your seat is released\.$/i,
    );
    // Old events store "PKT"; that must not throw.
    assert.match(paymentDeadlineLine("2027-01-10T16:00:00.000Z", "PKT"), /10 Jan/);
    assert.equal(paymentDeadlineLine(null), "");
  });
});

describe("F2 owesWithoutProof (stored as pending_approval, read back as pending)", () => {
  const reg = (over: Record<string, unknown> = {}) => ({
    status: "pending",
    finalPrice: 1500,
    payment: { paymentStatus: "pending", proofPath: null },
    ...over,
  });
  it("is true for an unpaid seat without a proof", () => {
    assert.equal(owesWithoutProof(reg()), true);
    assert.equal(owesWithoutProof(reg({ status: "awaiting_payment" })), true);
  });
  it("is false once a proof is sent, when paid, free or not pending", () => {
    assert.equal(
      owesWithoutProof(reg({ payment: { paymentStatus: "pending", proofPath: "file:x" } })),
      false,
    );
    assert.equal(
      owesWithoutProof(reg({ payment: { paymentStatus: "completed", proofPath: null } })),
      false,
    );
    assert.equal(owesWithoutProof(reg({ finalPrice: 0 })), false);
    assert.equal(owesWithoutProof(reg({ status: "confirmed" })), false);
  });
});

describe("F9 fair waitlist: claim time", () => {
  it("allows 6, 12, 24, 48 or 72 hours and defaults to 24", () => {
    assert.deepEqual([...WAITLIST_CLAIM_CHOICES], [6, 12, 24, 48, 72]);
    assert.equal(DEFAULT_WAITLIST_CLAIM_HOURS, 24);
    assert.equal(parseClaimHours(undefined), 24);
    assert.equal(parseClaimHours("48"), 48);
    assert.equal(parseClaimHours("5"), 24);
  });
  it("an open claim has a deadline still ahead", () => {
    const now = new Date("2027-01-10T10:00:00Z");
    assert.equal(hasOpenClaim("2027-01-10T11:00:00Z", now), true);
    assert.equal(hasOpenClaim("2027-01-10T09:00:00Z", now), false);
    assert.equal(hasOpenClaim(null, now), false);
  });
  it("wording", () => {
    assert.match(
      claimDeadlineLine("2027-01-10T16:00:00.000Z", "Asia/Karachi"),
      /^A place opened up for you\. Keep it by 10 Jan.*, or it goes to the next person\.$/,
    );
    assert.equal(claimDeadlineLine(null), "");
  });
});
