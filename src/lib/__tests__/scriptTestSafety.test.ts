import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkSafeTestTarget } from "../../../scripts/lib/testSafety.mjs";

describe("script safety guard (seed / cleanup / wipe)", () => {
  it("refuses a cloud Supabase project by default", () => {
    const r = checkSafeTestTarget(<NodeJS.ProcessEnv>(<unknown>{
      APP_ENV: "local",
      NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co",
    }));
    assert.equal(r.ok, false);
    assert.match(String(r.reason), /not local/);
  });

  it("allows the local stack", () => {
    const r = checkSafeTestTarget(<NodeJS.ProcessEnv>(<unknown>{
      APP_ENV: "local",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    }));
    assert.equal(r.ok, true);
  });

  it("allows a cloud project only with ALLOW_REMOTE_SUPABASE=1", () => {
    const r = checkSafeTestTarget(<NodeJS.ProcessEnv>(<unknown>{
      APP_ENV: "local",
      NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co",
      ALLOW_REMOTE_SUPABASE: "1",
    }));
    assert.equal(r.ok, true);
  });
});
