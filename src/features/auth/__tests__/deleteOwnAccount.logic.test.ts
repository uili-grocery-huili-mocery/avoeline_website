import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  confirmsEmail,
  confirmsExactName,
  isBlockedOwner,
} from "@/src/features/auth/deleteOwnAccount.logic";

describe("deleteOwnAccount.logic", () => {
  it("confirmsEmail is case-insensitive and trimmed", () => {
    assert.equal(confirmsEmail("A@B.com", "a@b.com"), true);
    assert.equal(confirmsEmail(" a@b.com ", "a@b.com"), true);
    assert.equal(confirmsEmail("a@b.com", "other@b.com"), false);
    assert.equal(confirmsEmail("", "a@b.com"), false);
  });

  it("confirmsExactName requires exact trimmed match", () => {
    assert.equal(confirmsExactName("CS Department", "CS Department"), true);
    assert.equal(confirmsExactName(" CS Department ", "CS Department"), true);
    assert.equal(confirmsExactName("CS Department", "cs department"), false);
    assert.equal(confirmsExactName("Club", "Club "), true);
    assert.equal(confirmsExactName("", "x"), false);
  });

  it("blocks platform owners and admins", () => {
    assert.equal(isBlockedOwner({ isOwner: true }), true);
    assert.equal(isBlockedOwner({ userType: "platform_admin" }), true);
    assert.equal(isBlockedOwner({ userType: "admin" }), true);
    assert.equal(isBlockedOwner({ role: "platform_admin" }), true);
    assert.equal(isBlockedOwner({ userType: "organizer", isOwner: false }), false);
    assert.equal(isBlockedOwner({ userType: "vendor" }), false);
  });
});
