import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "crypto";
import {
  accessCodeMatchesHash,
  accessCodeMatchesPlain,
  deriveAccessCodeKey,
  hashAccessCodeWithKey,
} from "../eventAccessCode.logic";

const key = deriveAccessCodeKey("test-secret-at-least-16-chars");
const otherKey = deriveAccessCodeKey("another-secret-of-16+-chars");

describe("event access code hashing", () => {
  it("is deterministic, trims, and keeps case (today's matching rule)", () => {
    const h = hashAccessCodeWithKey("VIP-2026", key);
    assert.match(h, /^[0-9a-f]{64}$/);
    assert.equal(hashAccessCodeWithKey("  VIP-2026  ", key), h);
    assert.notEqual(hashAccessCodeWithKey("vip-2026", key), h);
  });

  it("is keyed: a different server secret gives a different hash, and it is not plain SHA-256", () => {
    const h = hashAccessCodeWithKey("VIP-2026", key);
    assert.notEqual(hashAccessCodeWithKey("VIP-2026", otherKey), h);
    assert.notEqual(createHash("sha256").update("VIP-2026").digest("hex"), h);
  });

  it("matches only the right code", () => {
    const stored = hashAccessCodeWithKey("VIP-2026", key);
    assert.equal(accessCodeMatchesHash("VIP-2026", stored, key), true);
    assert.equal(accessCodeMatchesHash(" VIP-2026 ", stored, key), true);
    assert.equal(accessCodeMatchesHash("VIP-2027", stored, key), false);
    assert.equal(accessCodeMatchesHash("vip-2026", stored, key), false);
    assert.equal(accessCodeMatchesHash("VIP-2026", stored, otherKey), false);
  });

  it("never matches empty input or a malformed stored hash", () => {
    const stored = hashAccessCodeWithKey("VIP-2026", key);
    assert.equal(accessCodeMatchesHash("", stored, key), false);
    assert.equal(accessCodeMatchesHash("   ", stored, key), false);
    for (const bad of ["", "VIP-2026", "abc", "z".repeat(64), stored.slice(0, 63)]) {
      assert.equal(accessCodeMatchesHash("VIP-2026", bad, key), false, bad);
    }
  });

  it("legacy plain codes: exact (trimmed) match only", () => {
    assert.equal(accessCodeMatchesPlain("VIP-2026", "VIP-2026"), true);
    assert.equal(accessCodeMatchesPlain(" VIP-2026", "VIP-2026 "), true);
    assert.equal(accessCodeMatchesPlain("VIP-2026", "VIP-2027"), false);
    assert.equal(accessCodeMatchesPlain("VIP", "VIP-2026"), false);
    assert.equal(accessCodeMatchesPlain("", ""), false);
  });
});
