import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  appRegistrationBodySchema,
  buildAppAnswers,
  stageHasQr,
  ticketStage,
} from "../appRegistration.logic";
import { isOwnRegistrationUpload } from "../registrationUpload.logic";
import { splitSystemAnswers } from "../forms/answers.logic";

const REF = "file:3f2a1c4e-0b5d-4e6f-9a7b-8c9d0e1f2a3b";
const REF2 = "file:11111111-2222-4333-8444-555555555555";
const account = { name: "Ayesha Khan", email: "ayesha@example.com" };

describe("appRegistrationBodySchema", () => {
  it("requires acceptTerms: true", () => {
    assert.equal(appRegistrationBodySchema.safeParse({ answers: {} }).success, false);
    assert.equal(
      appRegistrationBodySchema.safeParse({ answers: {}, acceptTerms: false }).success,
      false,
    );
    assert.equal(
      appRegistrationBodySchema.safeParse({ answers: {}, acceptTerms: true }).success,
      true,
    );
  });

  it("rejects unknown top-level keys (no price, status or userId from the client)", () => {
    for (const extra of [
      { price: 0 },
      { status: "confirmed" },
      { userId: "x" },
      { email: "a@b.c" },
    ]) {
      const r = appRegistrationBodySchema.safeParse({ acceptTerms: true, ...extra });
      assert.equal(r.success, false, JSON.stringify(extra));
    }
  });

  it("accepts only file:{uuid} payment proofs and a uuid tier id", () => {
    assert.equal(
      appRegistrationBodySchema.safeParse({ acceptTerms: true, paymentProof: REF }).success,
      true,
    );
    for (const bad of ["registration/x/y.png", "file:../etc", "https://evil.example/x.png"]) {
      assert.equal(
        appRegistrationBodySchema.safeParse({ acceptTerms: true, paymentProof: bad }).success,
        false,
        bad,
      );
    }
    assert.equal(
      appRegistrationBodySchema.safeParse({ acceptTerms: true, ticketTierId: "vip" }).success,
      false,
    );
  });

  it("caps sizes of answers and codes", () => {
    assert.equal(
      appRegistrationBodySchema.safeParse({ acceptTerms: true, promoCode: "x".repeat(41) }).success,
      false,
    );
    assert.equal(
      appRegistrationBodySchema.safeParse({ acceptTerms: true, answers: { bio: "x".repeat(5001) } })
        .success,
      false,
    );
  });
});

describe("buildAppAnswers", () => {
  const fields = [
    { key: "name", type: "text" },
    { key: "email", type: "email" },
    { key: "phone", type: "tel" },
    { key: "company", type: "text" },
    { key: "age", type: "number" },
    { key: "topics", type: "checkbox", options: ["AI", "Web"] },
    { key: "agree", type: "checkbox" },
    { key: "cv", type: "file" },
    { key: "payment_screenshot", type: "file" },
  ];

  it("always uses the account email, defaults the name, drops unknown keys", () => {
    const { answers } = buildAppAnswers(
      fields,
      { answers: { email: "someone-else@example.com", company: "Aroxes", hacker: "x" } },
      account,
    );
    assert.equal(answers.email, "ayesha@example.com");
    assert.equal(answers.name, "Ayesha Khan");
    assert.equal(answers.company, "Aroxes");
    assert.equal("hacker" in answers, false);
  });

  it("keeps a given name, coerces numbers, checkbox arrays and booleans", () => {
    const { answers } = buildAppAnswers(
      fields,
      { answers: { name: "  A. Khan ", age: "21", topics: ["AI", " "], agree: true } },
      account,
    );
    assert.equal(answers.name, "A. Khan");
    assert.equal(answers.age, 21);
    assert.deepEqual(answers.topics, ["AI"]);
    assert.equal(answers.agree, true);
  });

  it("collects file refs (payment proof from body) and flags bad refs", () => {
    const ok = buildAppAnswers(fields, { answers: { cv: REF2 }, paymentProof: REF }, account);
    assert.deepEqual(ok.answers.payment_screenshot, { path: REF });
    assert.deepEqual(ok.answers.cv, { path: REF2 });
    assert.deepEqual(new Set(ok.fileRefs), new Set([REF, REF2]));
    assert.equal(ok.badFileField, null);

    const bad = buildAppAnswers(fields, { answers: { cv: "registration/e/x.png" } }, account);
    assert.equal(bad.badFileField, "cv");
    assert.equal(bad.fileRefs.length, 0);
  });

  it("accepts a payment proof even when the form has no payment_screenshot field", () => {
    const r = buildAppAnswers([{ key: "email", type: "email" }], { paymentProof: REF }, account);
    assert.deepEqual(r.answers.payment_screenshot, { path: REF });
    assert.deepEqual(r.fileRefs, [REF]);
    assert.equal(splitSystemAnswers(r.answers).proofPath, REF);
  });
});

describe("ticketStage / stageHasQr", () => {
  const cases: Array<[string, string, boolean, string, boolean]> = [
    ["confirmed", "completed", false, "ticket_ready", true],
    ["confirmed", "free", false, "ticket_ready", true],
    ["confirmed", "free", true, "checked_in", true],
    ["checked_in", "completed", false, "checked_in", true],
    ["pending", "pending", false, "awaiting_payment", false],
    ["pending", "failed", false, "awaiting_payment", false],
    ["pending", "completed", false, "awaiting_approval", false],
    ["pending", "free", false, "awaiting_approval", false],
    ["waitlisted", "free", false, "waitlisted", false],
    ["cancelled", "completed", false, "cancelled", false],
    ["rejected", "pending", false, "cancelled", false],
  ];
  for (const [status, paymentStatus, checkedIn, stage, qr] of cases) {
    it(`${status}/${paymentStatus}${checkedIn ? "/checked-in" : ""} → ${stage}`, () => {
      const got = ticketStage({ status, paymentStatus, checkedIn });
      assert.equal(got, stage);
      assert.equal(stageHasQr(got), qr);
    });
  }
});

describe("isOwnRegistrationUpload", () => {
  const row = {
    eventId: "e1",
    category: "payment_proof",
    entityType: "event",
    extra: { uploadedBy: "u1" },
  };
  it("accepts the uploader's file for the same event", () => {
    assert.equal(isOwnRegistrationUpload(row, "e1", "u1"), true);
  });
  it("rejects other events, other users, other categories, anonymous uploads, missing rows", () => {
    assert.equal(isOwnRegistrationUpload(row, "e2", "u1"), false);
    assert.equal(isOwnRegistrationUpload(row, "e1", "u2"), false);
    assert.equal(isOwnRegistrationUpload({ ...row, category: "submission" }, "e1", "u1"), false);
    assert.equal(isOwnRegistrationUpload({ ...row, entityType: "user" }, "e1", "u1"), false);
    assert.equal(isOwnRegistrationUpload({ ...row, extra: {} }, "e1", "u1"), false);
    assert.equal(isOwnRegistrationUpload(null, "e1", "u1"), false);
  });
});
