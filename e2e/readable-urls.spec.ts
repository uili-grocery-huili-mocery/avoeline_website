/**
 * Readable URLs: no database ids in the address bar (local demo seed only).
 * Old id links must still open: they redirect to the readable form.
 */
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import {
  AUTH_STATE_PATH,
  DEMO_HACKATHON_EVENT_ID,
  DEMO_ORGANIZER_ID,
  DEMO_SUMMIT_EVENT_ID,
} from "./helpers/demo";

const nav = { waitUntil: "domcontentloaded" as const, timeout: 120_000 };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function noSession(): boolean {
  try {
    const json = JSON.parse(fs.readFileSync(AUTH_STATE_PATH, "utf8")) as { cookies?: unknown[] };
    return !json.cookies?.length;
  } catch {
    return true;
  }
}

test.describe("readable URLs", () => {
  test("public event: id link redirects to a slug, which loads the event", async ({ page }) => {
    const res = await page.request.get(`/events/${DEMO_SUMMIT_EVENT_ID}`, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    const location = res.headers()["location"] ?? "";
    expect(location).toMatch(/\/events\/[a-z0-9-]+$/);
    expect(location).not.toMatch(UUID);

    await page.goto(`/events/${DEMO_SUMMIT_EVENT_ID}`, nav);
    await expect(page).toHaveURL(/\/events\/[a-z0-9-]+$/);
    expect(page.url()).not.toMatch(UUID);
    await expect(page.locator("h1").first()).toBeVisible();
    // Canonical link uses the readable URL too.
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical ?? "").not.toMatch(UUID);
  });

  test("short /e/ link opens the readable event page", async ({ page }) => {
    await page.goto(`/e/${DEMO_SUMMIT_EVENT_ID}`, nav);
    await expect(page).toHaveURL(/\/events\/[a-z0-9-]+$/);
  });

  test("unknown slug shows not found, not an error", async ({ page }) => {
    // The events section streams (loading.tsx), so the status is 200 with the not-found UI,
    // exactly as an unknown id behaved before readable URLs.
    await page.goto("/events/this-event-does-not-exist-xyz", nav);
    await expect(page.getByText("Page not found")).toBeVisible({ timeout: 60_000 });
  });

  test("organizer dashboard and event console use handles and slugs", async ({ page }) => {
    test.skip(noSession(), "no organizer session (run the setup project)");
    await page.goto(`/organizer/${DEMO_ORGANIZER_ID}/dashboard`, nav);
    await expect(page).toHaveURL(/\/organizer\/[a-z0-9-]+\/dashboard$/);
    expect(page.url()).not.toMatch(UUID);

    await page.goto(
      `/organizer/${DEMO_ORGANIZER_ID}/events/${DEMO_SUMMIT_EVENT_ID}/attendees`,
      nav,
    );
    await expect(page).toHaveURL(/\/organizer\/[a-z0-9-]+\/events\/[a-z0-9-]+\/attendees$/);
    expect(page.url()).not.toMatch(UUID);
    await expect(page.getByText(/attendees/i).first()).toBeVisible({ timeout: 60_000 });

    // Clicking around inside the console keeps readable URLs.
    await page.goto(`/organizer/${DEMO_ORGANIZER_ID}/events/${DEMO_HACKATHON_EVENT_ID}`, nav);
    await expect(page).toHaveURL(/\/organizer\/[a-z0-9-]+\/events\/[a-z0-9-]+$/);
    expect(page.url()).not.toMatch(UUID);
  });

  test("another workspace's handle is refused like its id was", async ({ page }) => {
    test.skip(noSession(), "no organizer session (run the setup project)");
    // A handle that exists but belongs to someone else must not open their area.
    await page.goto(`/organizer/faculty-of-computing/dashboard`, nav);
    await expect(page).not.toHaveURL(/\/organizer\/faculty-of-computing\//);
  });
});
