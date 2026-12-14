import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath, signInPath, adminSignInPath, requestOrigin } from "@/src/lib/appUrl";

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

describe("requestOrigin", () => {
  const req = (h: Record<string, string>, origin = "https://localhost:3000") => ({
    headers: new Headers(h),
    nextUrl: { origin },
  });

  it("prefers NEXT_PUBLIC_SITE_URL over the internal proxy address", () => {
    const prev = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = "https://avoeline.aroxes.com/";
    try {
      assert.equal(requestOrigin(req({ host: "localhost:3000" })), "https://avoeline.aroxes.com");
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = prev;
    }
  });

  it("falls back to forwarded headers, then host, then nextUrl", () => {
    const prev = process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    try {
      assert.equal(
        requestOrigin(
          req({ "x-forwarded-host": "a.example.com, b.internal", "x-forwarded-proto": "https" }),
        ),
        "https://a.example.com",
      );
      assert.equal(requestOrigin(req({ host: "localhost:3000" })), "http://localhost:3000");
      assert.equal(requestOrigin(req({})), "https://localhost:3000");
    } finally {
      if (prev !== undefined) process.env.NEXT_PUBLIC_SITE_URL = prev;
    }
  });
});
