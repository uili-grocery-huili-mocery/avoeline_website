/**
 * Guardrail: src/proxy.ts must not read tables through the session (anon-key) client.
 *
 * Regression (2026-12-09 QA): the proxy read organizer_profiles / vendor_profiles with the
 * session client. Client roles cannot read those tables, so the reads failed silently:
 * organizers with a pending/rejected review fell back to "approved" (gate open) and every
 * approved vendor fell back to "pending" (locked out). Authorization reads go through the
 * service role with an explicit user filter and must handle their error.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("src/proxy.ts", "utf8");

test("proxy: no table reads through the session client", () => {
  assert.doesNotMatch(src, /\bsupabase\s*\.\s*from\(/);
});

test("proxy: profile / user / grant reads use the service role", () => {
  for (const table of [
    "USERS",
    "ORGANIZER_PROFILES",
    "VENDOR_PROFILES",
    "ACCESS_GRANTS",
    "EVENTS",
  ]) {
    assert.match(
      src,
      new RegExp(`service\\(\\)\\s*\\.from\\(TABLES\\.${table}\\)`),
      `${table} must be read via service()`,
    );
  }
});

test("proxy: every service-role read checks its error", () => {
  const reads = src.match(/const \{ data: \w+(?:, error: (\w+))? \} = await service\(\)/g) ?? [];
  assert.ok(reads.length >= 5, "expected the authorization reads");
  for (const r of reads) assert.match(r, /error: \w+/, `unchecked read: ${r}`);
});

test("proxy: event access honours live access grants and the URL's organizer", () => {
  assert.match(src, /\.is\("revoked_at", null\)/);
  assert.match(src, /expires_at\.is\.null,expires_at\.gt\./);
  assert.match(src, /String\(event\.organizer_id\) !== urlOrganizerId/);
});
