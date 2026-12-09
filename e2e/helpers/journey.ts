/**
 * Shared steps for the end-to-end journeys and walkthroughs (local stack only — the
 * Playwright config refuses non-local targets). Seeded logins: scripts/seed-demo.mjs and
 * scripts/seed-qa-roles.mjs, password DEMO_SEED_PASSWORD.
 */
import { expect, type Page } from "@playwright/test";
import { DEMO_PASSWORD } from "./demo";

export const PASSWORD = DEMO_PASSWORD;
export const NEW_PASSWORD = process.env.E2E_NEW_PASSWORD || "JourneyPass1!";
/** SaaS owner stand-in seeded by seed-qa-roles (real owner accounts keep their own passwords). */
export const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL || "qa.admin.owner@avoeline.qa";
export const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD || DEMO_PASSWORD;

/** Unique throw-away address (no real mailbox; local mail lands in Mailpit). */
export function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@avoeline.qa`.toLowerCase();
}

export async function signIn(page: Page, email: string, password = PASSWORD): Promise<string> {
  await page.goto("/auth/signin");
  await page.locator("#signin-email").fill(email);
  await page.locator("#signin-password").fill(password);
  await page.locator("#signin-password").press("Enter");
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/signin"), { timeout: 45_000 });
  return new URL(page.url()).pathname;
}

/** Admin panel has its own sign-in page. */
export async function signInAdmin(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto("/admin/signin");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByLabel(/password/i).press("Enter");
  await page.waitForURL((url) => !url.pathname.startsWith("/admin/signin"), { timeout: 45_000 });
}

export async function signOut(page: Page): Promise<void> {
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page).not.toHaveURL(/\/auth\/signin/);
}
