/**
 * Phase 0 "Tell the truth" (docs/30 §10): public pages show only facts the product has,
 * prices/limits come from the plan rows, and no editor notes leak. Read-only.
 */
import { test, expect, type Page } from "@playwright/test";

const nav = { waitUntil: "domcontentloaded" as const, timeout: 120_000 };

async function bodyText(page: Page): Promise<string> {
  return (await page.locator("body").innerText()).replace(/\u00a0/g, " ");
}

/** Strings that must never reach visitors (editor notes, invented claims, raw tokens). */
const NEVER = [
  /owner dashboard/i,
  /Managed in the owner/i,
  /included_modules/i,
  /live catalog/i,
  /Save 20%/i,
  /Custom Quote/,
  /Unlimited free registrations/i,
  /escrow/i,
  /Capital Disbursed/i,
  /99\.4%/,
  /FBR ready/i,
  /24\/7/,
  /\{\{\s*(price|limit|email|monthsfree)/i,
];

function expectClean(text: string, where: string) {
  for (const re of NEVER) expect(text, `${where} must not show ${re}`).not.toMatch(re);
}

test.describe("public site tells the truth (Phase 0)", () => {
  test("/plans: prices, savings and limits come from the plan rows", async ({ page }) => {
    await page.goto("/plans", nav);
    const text = await bodyText(page);
    expectClean(text, "/plans");
    // Limits are generated from plan_limits (Free = 200 per event after the Phase 0 migration).
    expect(text).toMatch(/Up to [\d,]+ registrations per event/);
    expect(text).toMatch(/\d+ active events?|Unlimited active events/);
    // Campus shows a starting price, not a forced "Custom quote".
    expect(text).toMatch(/From PKR\s?[\d,]+ \/month/);

    // Yearly badge is calculated ("N months free"), never a fixed percentage.
    const yearly = page.getByRole("button", { name: /Yearly/ });
    await expect(yearly).toBeVisible();
    await expect(yearly).toContainText(/\d+ months? free/);

    // JSON-LD offers and FAQ come from the same rows (no raw tokens).
    const ld = await page.locator('script[type="application/ld+json"]').allInnerTexts();
    const json = ld.join("\n");
    expect(json).toContain('"@type":"Offer"');
    expect(json).not.toMatch(/\{\{/);
  });

  test("home: FAQ JSON-LD matches the visible FAQ", async ({ page }) => {
    await page.goto("/", nav);
    const text = await bodyText(page);
    expectClean(text, "/");
    const ld = (await page.locator('script[type="application/ld+json"]').allInnerTexts()).join("");
    expect(ld).not.toContain("disambiguatingDescription");
    const parsed = JSON.parse(ld) as { "@graph"?: Array<Record<string, unknown>> };
    const faq = parsed["@graph"]?.find((n) => n["@type"] === "FAQPage") as
      { mainEntity: Array<{ name: string }> } | undefined;
    if (faq) {
      for (const q of faq.mainEntity) expect(text).toContain(q.name);
    }
  });

  test("/pricing redirects to /plans with a 301", async ({ request }) => {
    const res = await request.get("/pricing", { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toMatch(/\/plans$/);
  });

  for (const path of ["/partners", "/contact", "/about"]) {
    test(`${path} has no invented claims`, async ({ page }) => {
      await page.goto(path, nav);
      expectClean(await bodyText(page), path);
    });
  }

  test("/privacy names the real hosting provider", async ({ page }) => {
    await page.goto("/privacy", nav);
    const text = await bodyText(page);
    expect(text).toContain("Amazon Web Services");
    expect(text).not.toMatch(/for example Vercel/);
  });
});

test.describe("SEO basics (doc 27 §1.1)", () => {
  test("each legal document has its own page and H1", async ({ page }) => {
    for (const path of ["/privacy", "/terms"]) {
      await page.goto(path, nav);
      const h1 = page.locator("h1");
      await expect(h1).toHaveCount(1);
      await expect(h1).not.toHaveText(/Compliance & Governance Suite/);
    }
  });

  test("sitemap lists public events by readable URL, without changefreq", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/events</loc>");
    expect(xml).not.toContain("<changefreq>");
    expect(xml).not.toMatch(/\/events\/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  test("event JSON-LD has a price, a readable URL and real times", async ({ page }) => {
    await page.goto("/events", nav);
    const first = page.locator('a[href^="/events/"]').first();
    test.skip((await first.count()) === 0, "no public events in this database");
    await page.goto((await first.getAttribute("href")) ?? "/events", nav);
    const ld = (await page.locator('script[type="application/ld+json"]').allInnerTexts())
      .map((t) => JSON.parse(t) as Record<string, unknown>)
      .find((n) => n["@type"] === "Event") as
      { offers: { price?: string; url?: string }; startDate?: string } | undefined;
    expect(ld).toBeTruthy();
    expect(ld!.offers.price).toBeDefined();
    expect(ld!.offers.url ?? "").not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});
