import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  authEmailText,
  buildAuthEmails,
  verifyHookSignature,
  type AuthEmailHookPayload,
} from "@/src/features/auth/authEmailHook.logic";

const KEY = Buffer.from("test-hook-secret-key-material-32b").toString("base64");
const SECRET = `v1,whsec_${KEY}`;
const SUPA = "https://proj.supabase.co";

function sign(id: string, ts: string, body: string, key = KEY): string {
  const sig = createHmac("sha256", Buffer.from(key, "base64"))
    .update(`${id}.${ts}.${body}`)
    .digest("base64");
  return `v1,${sig}`;
}

describe("verifyHookSignature", () => {
  const body = JSON.stringify({ hello: "world" });
  const now = 1_800_000_000;
  const ts = String(now);

  it("accepts a valid signature", () => {
    assert.equal(
      verifyHookSignature({
        secret: SECRET,
        id: "msg_1",
        timestamp: ts,
        signature: sign("msg_1", ts, body),
        body,
        nowSec: now,
      }),
      true,
    );
  });

  it("accepts when one of several rotated signatures matches", () => {
    const other = Buffer.from("another-key-material-xxxxxxxxxx").toString("base64");
    const header = `${sign("msg_1", ts, body, other)} ${sign("msg_1", ts, body)}`;
    assert.equal(
      verifyHookSignature({
        secret: SECRET,
        id: "msg_1",
        timestamp: ts,
        signature: header,
        body,
        nowSec: now,
      }),
      true,
    );
  });

  it("rejects a tampered body, wrong secret, stale timestamp, or missing headers", () => {
    const good = sign("msg_1", ts, body);
    const base = { secret: SECRET, id: "msg_1", timestamp: ts, signature: good, body, nowSec: now };
    assert.equal(verifyHookSignature({ ...base, body: body + " " }), false);
    assert.equal(
      verifyHookSignature({
        ...base,
        secret: `v1,whsec_${Buffer.from("nope-nope-nope-nope").toString("base64")}`,
      }),
      false,
    );
    assert.equal(verifyHookSignature({ ...base, nowSec: now + 10 * 60 }), false);
    assert.equal(verifyHookSignature({ ...base, id: null }), false);
    assert.equal(verifyHookSignature({ ...base, signature: "v2,abc" }), false);
  });
});

function payload(type: string, extra: Partial<AuthEmailHookPayload["email_data"]> = {}, user = {}) {
  return {
    user: { email: "a@example.com", user_metadata: { full_name: "Ayesha" }, ...user },
    email_data: {
      email_action_type: type,
      token: "123456",
      token_hash: "hash_abc",
      redirect_to: "https://app.example.com/auth/callback",
      site_url: "https://app.example.com",
      ...extra,
    },
  } as AuthEmailHookPayload;
}

describe("buildAuthEmails", () => {
  it("signup → welcome lane with Supabase verify link", () => {
    const [m] = buildAuthEmails(payload("signup"), SUPA);
    assert.equal(m.lane, "onboarding");
    assert.equal(m.to, "a@example.com");
    assert.equal(m.name, "Ayesha");
    const url = new URL(m.actionUrl!);
    assert.equal(url.origin + url.pathname, `${SUPA}/auth/v1/verify`);
    assert.equal(url.searchParams.get("token"), "hash_abc");
    assert.equal(url.searchParams.get("type"), "signup");
    assert.equal(url.searchParams.get("redirect_to"), "https://app.example.com/auth/callback");
  });

  it("recovery and magiclink → no-reply (security) lane", () => {
    for (const t of ["recovery", "magiclink"]) {
      const [m] = buildAuthEmails(payload(t), SUPA);
      assert.equal(m.lane, "security");
      assert.equal(new URL(m.actionUrl!).searchParams.get("type"), t);
    }
  });

  it("recovery links straight to the app verify route (works on any device), no code", () => {
    const [m] = buildAuthEmails(payload("recovery"), SUPA);
    const url = new URL(m.actionUrl!);
    assert.equal(url.origin + url.pathname, "https://app.example.com/auth/reset-password/verify");
    assert.equal(url.searchParams.get("token_hash"), "hash_abc");
    assert.equal(url.searchParams.get("type"), "recovery");
    assert.equal(m.code, undefined);
  });

  it("recovery falls back to the Supabase verify link without an app origin", () => {
    const [m] = buildAuthEmails(payload("recovery", { redirect_to: "", site_url: "" }), SUPA);
    const url = new URL(m.actionUrl!);
    assert.equal(url.origin + url.pathname, `${SUPA}/auth/v1/verify`);
  });

  it("reauthentication sends only a code", () => {
    const [m] = buildAuthEmails(payload("reauthentication", { token_hash: undefined }), SUPA);
    assert.equal(m.actionUrl, undefined);
    assert.equal(m.code, "123456");
  });

  it("secure email change sends to both addresses", () => {
    const out = buildAuthEmails(
      payload(
        "email_change",
        { token_new: "654321", token_hash_new: "hash_cur" },
        { new_email: "b@example.com" },
      ),
      SUPA,
    );
    assert.deepEqual(
      out.map((m) => m.to),
      ["b@example.com", "a@example.com"],
    );
    assert.equal(new URL(out[0].actionUrl!).searchParams.get("token"), "hash_abc");
    assert.equal(new URL(out[1].actionUrl!).searchParams.get("token"), "hash_cur");
  });

  it("single email change (secure change off) sends to the new address only", () => {
    const out = buildAuthEmails(payload("email_change", {}, { new_email: "b@example.com" }), SUPA);
    assert.equal(out.length, 1);
    assert.equal(out[0].to, "b@example.com");
  });

  it("throws on unknown action or missing token", () => {
    assert.throws(() => buildAuthEmails(payload("weird"), SUPA), /Unsupported/);
    assert.throws(
      () => buildAuthEmails(payload("signup", { token_hash: undefined }), SUPA),
      /token_hash/,
    );
    assert.throws(
      () => buildAuthEmails(payload("recovery", {}, { email: "" }), SUPA),
      /user.email/,
    );
  });

  it("text part includes link and code, never a password", () => {
    const [m] = buildAuthEmails(payload("magiclink"), SUPA);
    const text = authEmailText(m);
    assert.match(text, /auth\/v1\/verify/);
    assert.match(text, /123456/);
    // A "Reset password: <link>" label is fine; a "Password: <value>" line is not.
    assert.doesNotMatch(text, /^\s*(temporary\s+)?password\s*:/im);
  });
});
