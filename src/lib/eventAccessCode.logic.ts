/**
 * Event access codes at rest (ENGINEERING_RULES S7) — pure part, unit-tested.
 * The key comes from the server (eventAccessCode.ts); nothing here reads env.
 *
 * Codes keep today's matching rule: trimmed, case-sensitive, exact.
 */
import { createHmac, timingSafeEqual } from "crypto";

/** Separate the HMAC key from other uses of the same server secret. */
export function deriveAccessCodeKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("avoeline:event-access-code:v1").digest();
}

export function hashAccessCodeWithKey(code: string, key: Buffer): string {
  return createHmac("sha256", key).update(code.trim(), "utf8").digest("hex");
}

/** Constant-time check of a submitted code against a stored hash. */
export function accessCodeMatchesHash(submitted: string, storedHash: string, key: Buffer): boolean {
  const code = String(submitted ?? "").trim();
  const stored = String(storedHash ?? "")
    .trim()
    .toLowerCase();
  if (!code || !/^[0-9a-f]{64}$/.test(stored)) return false;
  const got = Buffer.from(hashAccessCodeWithKey(code, key), "hex");
  const want = Buffer.from(stored, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Legacy plain codes (rows saved before hashing), compared in constant time. */
export function accessCodeMatchesPlain(submitted: string, plain: string): boolean {
  const a = Buffer.from(String(submitted ?? "").trim(), "utf8");
  const b = Buffer.from(String(plain ?? "").trim(), "utf8");
  if (!a.length || !b.length || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
