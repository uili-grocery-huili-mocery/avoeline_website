import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultLayout } from "../layout.types";
import {
  buildRenderPayload,
  canonicalJson,
  checkSignature,
  looksLikeShortCode,
  payloadHash,
  signPayloadHash,
  stripLayoutImages,
  templateSnapshotHash,
  type VerificationFacts,
} from "../verification.logic";

const facts: VerificationFacts = {
  code: "VCODE-1234",
  recipientName: "Alex Rivera",
  eventTitle: "Sample Summit",
  role: "Winner",
  issuerName: "Aroxes Club",
  issuedAt: "2026-12-06T10:00:00.000Z",
};
const SECRET = "test-secret-at-least-16";

describe("certificate verification records", () => {
  it("canonical JSON sorts keys and drops undefined", () => {
    assert.equal(
      canonicalJson({ b: 1, a: { d: [2, { y: 1, x: 0 }], c: undefined } }),
      '{"a":{"d":[2,{"x":0,"y":1}]},"b":1}',
    );
  });

  it("payload hash is stable across timestamp formats", () => {
    const pg = { ...facts, issuedAt: "2026-12-06 10:00:00+00" };
    const iso = { ...facts, issuedAt: "2026-12-06T10:00:00+00:00" };
    assert.equal(payloadHash(facts), payloadHash(iso));
    assert.equal(payloadHash(facts), payloadHash(pg));
  });

  it("valid signature verifies; any changed fact fails", () => {
    const hash = payloadHash(facts);
    const stored = { payloadHash: hash, signature: signPayloadHash(hash, SECRET) };
    assert.equal(checkSignature(facts, stored, SECRET), "valid");
    assert.equal(checkSignature({ ...facts, recipientName: "Mallory" }, stored, SECRET), "invalid");
    assert.equal(
      checkSignature(facts, { ...stored, signature: "00".repeat(32) }, SECRET),
      "invalid",
    );
    assert.equal(checkSignature(facts, stored, "another-secret-16chars"), "invalid");
  });

  it("unsigned and unchecked states", () => {
    assert.equal(checkSignature(facts, { payloadHash: null, signature: null }, SECRET), "unsigned");
    const hash = payloadHash(facts);
    const stored = { payloadHash: hash, signature: signPayloadHash(hash, SECRET) };
    assert.equal(checkSignature(facts, stored, undefined), "unchecked");
  });

  it("render payload keeps no images", () => {
    const layout = defaultLayout();
    layout.page.background.imageAsset = "background";
    layout.elements.push({ id: "logo", type: "image", x: 0, y: 0, w: 10, h: 10, assetKey: "logo" });
    const stripped = stripLayoutImages(layout);
    assert.equal(stripped.page.background.imageAsset, undefined);
    assert.ok(stripped.elements.every((e) => e.type !== "image"));
    assert.ok(stripped.elements.some((e) => e.type === "qr"));
    const payload = buildRenderPayload(layout, { recipient_name: "A", event_title: "E" });
    assert.ok(JSON.stringify(payload).length < 8000);
  });

  it("template hash changes with layout", () => {
    const a = defaultLayout();
    const b = defaultLayout();
    b.elements[0]!.x += 1;
    assert.notEqual(templateSnapshotHash(a), templateSnapshotHash(b));
    assert.equal(templateSnapshotHash(a), templateSnapshotHash(defaultLayout()));
  });

  it("recognizes AVO short codes", () => {
    assert.ok(looksLikeShortCode("AVO-K7Q4M2"));
    assert.ok(looksLikeShortCode("avok7q4m2"));
    assert.ok(!looksLikeShortCode("VCODE-0f3c2a"));
    assert.ok(!looksLikeShortCode("AVO-K7Q4M"));
  });
});
