import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath, signInPath, adminSignInPath } from "@/src/lib/appUrl";

describe("safeNextPath", () => {
  it("allows same-origin paths", () => {
    assert.equal(safeNextPath("/organizer/x/dashboard"), "/organizer/x/dashboard");
    assert.equal(safeNextPath("/admin?tab=1"), "/admin?tab=1");
  });

  it("rejects open redirects", () => {
    assert.equal(safeNextPath("//evil.com"), null);
    assert.equal(safeNextPath("/\\evil.com"), null);
    assert.equal(safeNextPath("https://evil.com"), null);
    assert.equal(safeNextPath(""), null);
  });

  it("builds sign-in URLs safely", () => {
    assert.equal(signInPath("//evil"), "/auth/signin");
    assert.equal(signInPath("/events/1"), "/auth/signin?next=%2Fevents%2F1");
    assert.equal(adminSignInPath("/admin"), "/admin/signin?next=%2Fadmin");
  });
});
