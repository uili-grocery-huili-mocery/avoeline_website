/**
 * Non-production mail guard (CLAUDE.md "Testing and safety"): only allow-listed test
 * addresses get real mail; everything else sinks. Production sends as-is.
 * (This file was listed in test:unit but missing — node --test skipped it silently.)
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { decideEmailRoute, isProductionDeployment } from "../emailTestGuard";

const saved = { ...process.env };
const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
afterEach(() => {
  for (const k of [
    "APP_ENV",
    "VERCEL_ENV",
    "EMAIL_TEST_ALLOWLIST",
    "MAILPIT_SMTP_URL",
    "MAX_REAL_EMAILS_PER_RUN",
  ]) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

test("production is APP_ENV=production or Vercel production", () => {
  assert.equal(isProductionDeployment(env({ APP_ENV: "production" })), true);
  assert.equal(isProductionDeployment(env({ VERCEL_ENV: "production" })), true);
  assert.equal(isProductionDeployment(env({ APP_ENV: "staging", VERCEL_ENV: "preview" })), false);
  assert.equal(isProductionDeployment(env({})), false);
});

test("production sends to anyone, subject untouched", () => {
  process.env.APP_ENV = "production";
  assert.deepEqual(decideEmailRoute({ to: "someone@example.com", subject: "Hi" }), {
    route: "real",
    recipients: ["someone@example.com"],
    subject: "Hi",
  });
});

test("non-production: a stranger's address is sunk to Mailpit, never sent", () => {
  process.env.APP_ENV = "local";
  process.env.EMAIL_TEST_ALLOWLIST = "tester@example.com";
  process.env.MAILPIT_SMTP_URL = "smtp://127.0.0.1:54325";
  const d = decideEmailRoute({ to: "stranger@example.com", subject: "Hi" });
  assert.equal(d.route, "sink");
  assert.equal(d.route === "sink" && d.sink, "mailpit");
});

test("non-production: mixed recipients are sunk (one stranger is enough)", () => {
  process.env.APP_ENV = "staging";
  process.env.EMAIL_TEST_ALLOWLIST = "tester@example.com";
  const d = decideEmailRoute({ to: ["tester@example.com", "stranger@example.com"], subject: "Hi" });
  assert.equal(d.route, "sink");
});

test("non-production: allow-listed address is real but marked [TEST]", () => {
  process.env.APP_ENV = "staging";
  process.env.EMAIL_TEST_ALLOWLIST = "tester@example.com";
  const d = decideEmailRoute({ to: "tester@example.com", subject: "Hi" });
  assert.equal(d.route, "real");
  assert.match(d.route === "real" ? d.subject : "", /\[TEST\]/);
});
