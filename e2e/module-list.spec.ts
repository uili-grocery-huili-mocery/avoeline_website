/**
 * Phase 1 (doc 30 §2): no screen shows more than the 11 public organizer modules.
 * Read-only; the signed-in part uses the local demo organizer session.
 */
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { AUTH_STATE_PATH, DEMO_ORGANIZER_ID } from "./helpers/demo";

const nav = { waitUntil: "domcontentloaded" as const, timeout: 120_000 };
const HIDDEN = [/API Access/i, /Website Builder/i, /Sponsor Invoicing/i, /Event Dashboard/i];

function noSession(): boolean {
  try {
    const json = JSON.parse(fs.readFileSync(AUTH_STATE_PATH, "utf8")) as { cookies?: unknown[] };
    return !json.cookies?.length;
  } catch {
    return true;
  }
}

test("/plans compares at most 11 organizer modules, Expenses included", async ({ page }) => {
  await page.goto("/plans", nav);
  const table = page.locator("table").first();
  await expect(table).toBeVisible();
  const text = await table.innerText();
  expect(text).toContain("Expenses");
  expect(text).toContain("Hackathon & CTF");
  for (const re of HIDDEN) expect(text).not.toMatch(re);
  // Module rows carry a ✓ / — / Soon per plan; limit and email rows are separate.
  const moduleRows = await table.locator("tbody tr:has(td [aria-label])").count();
  expect(moduleRows).toBeLessThanOrEqual(11);
});

test("Modules page shows one card per module (Teams has both levels)", async ({ page }) => {
  test.skip(noSession(), "no organizer session (run the setup project)");
  await page.goto(`/organizer/${DEMO_ORGANIZER_ID}/modules`, nav);
  const cards = page.locator("h3");
  await expect(cards.first()).toBeVisible({ timeout: 60_000 });
  const names = await cards.allInnerTexts();
  expect(names.filter((n) => n.trim() === "Teams")).toHaveLength(1);
  expect(names).not.toContain("Advanced Team Roles");
  for (const re of HIDDEN) for (const n of names) expect(n).not.toMatch(re);
  expect(names.length).toBeLessThanOrEqual(11);
});
