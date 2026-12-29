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
import { linkedInAddCertUrl, linkedInFields } from "../linkedin.logic";
import {
  SHARE_CARD_SIZES,
  attendingHeadline,
  canShareAttending,
  firstNameOf,
  parseShareFormat,
  showAvoelineMark,
} from "@/src/lib/shareCard.logic";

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

describe("F4 LinkedIn add-to-profile", () => {
  const cert = {
    name: "Avoeline Product Summit",
    organizationName: "Avoeline Labs",
    issuedAt: "2027-03-05T10:00:00Z",
    certUrl: "https://avoeline.aroxes.com/verify/ABC123",
    certId: "ABC123",
  };
  it("builds the add-certification link with name, organizer, date, code and link", () => {
    const u = new URL(linkedInAddCertUrl(cert));
    assert.equal(u.origin + u.pathname, "https://www.linkedin.com/profile/add");
    assert.equal(u.searchParams.get("startTask"), "CERTIFICATION_NAME");
    assert.equal(u.searchParams.get("name"), "Avoeline Product Summit");
    assert.equal(u.searchParams.get("organizationName"), "Avoeline Labs");
    assert.equal(u.searchParams.get("issueYear"), "2027");
    assert.equal(u.searchParams.get("issueMonth"), "3");
    assert.equal(u.searchParams.get("certId"), "ABC123");
    assert.equal(u.searchParams.get("certUrl"), cert.certUrl);
  });
  it("lists the fields to copy, skipping empty ones", () => {
    const rows = linkedInFields({ ...cert, organizationName: "" }, "5 Mar 2027");
    assert.deepEqual(
      rows.map((r) => r.label),
      ["Name", "Issue date", "Credential ID", "Credential URL"],
    );
  });
});

describe("F4 share pictures", () => {
  it("square and story sizes", () => {
    assert.deepEqual(SHARE_CARD_SIZES.square, { width: 1080, height: 1080 });
    assert.deepEqual(SHARE_CARD_SIZES.story, { width: 1080, height: 1920 });
    assert.equal(parseShareFormat("story"), "story");
    assert.equal(parseShareFormat("anything"), "square");
  });
  it("first name only, and only when asked", () => {
    assert.equal(firstNameOf("Ayesha  Malik Khan"), "Ayesha");
    assert.equal(firstNameOf(""), "");
    assert.equal(attendingHeadline(""), "I'm attending");
    assert.equal(attendingHeadline("Ayesha"), "Ayesha is attending");
  });
  it("Avoeline mark on every plan except Campus; only people with a place can share", () => {
    assert.equal(showAvoelineMark("free"), true);
    assert.equal(showAvoelineMark("pro"), true);
    assert.equal(showAvoelineMark("event_pass"), true);
    assert.equal(showAvoelineMark("enterprise"), false);
    assert.equal(canShareAttending("confirmed"), true);
    assert.equal(canShareAttending("pending"), true);
    assert.equal(canShareAttending("waitlisted"), false);
    assert.equal(canShareAttending("cancelled"), false);
  });
});
