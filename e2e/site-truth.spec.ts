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
  /\{\{\s*(price|limit|email|monthsfree|mlimit)/i,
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

/** "PKR 4,999"-style amounts in a string, in order. */
const amounts = (s: string) => [...s.matchAll(/PKR\s?([\d,]+)/g)].map((m) => m[1]);

test.describe("price page (Phase 4, doc 30 §9)", () => {
  test("/plans: Event Pass card, words in the compare table, module prices", async ({ page }) => {
    await page.goto("/plans", nav);
    const text = await bodyText(page);
    expectClean(text, "/plans");
    expect(text).toMatch(/Event Pass/);
    expect(text).toMatch(/PKR\s?[\d,]+ once/);
    expect(text).toContain("Or pick only the modules you need");
    expect(text).toContain("Need three or more?");
    // Cells say what each plan gets, not only ticks.
    expect(text).toMatch(/\d+ per event/);
    expect(text).toMatch(/Up to \d+/);
    expect(text).toMatch(/\d+ a month/);
    expect(text).toContain("Soon");
    expect(text).toMatch(/Ticket fee\s+None/);
    expect(text).toContain("Google's limits apply too");
  });

  test("Home, /plans, JSON-LD and /llms.txt show the same prices (test 12)", async ({
    page,
    request,
  }) => {
    await page.goto("/plans", nav);
    const ld = (await page.locator('script[type="application/ld+json"]').allInnerTexts()).join("");
    const graph = (JSON.parse(ld) as { "@graph": Array<Record<string, unknown>> })["@graph"];
    const app = graph.find((n) => n["@type"] === "SoftwareApplication") as
      | {
          offers: Array<{
            name: string;
            price?: string;
            priceSpecification?: { minPrice?: string };
          }>;
        }
      | undefined;
    expect(app).toBeTruthy();
    const fmt = (n: string) => new Intl.NumberFormat("en").format(Number(n));
    const offerPrices = app!.offers
      .map((o) => o.price ?? o.priceSpecification?.minPrice)
      .filter((p): p is string => Boolean(p))
      .map(fmt);
    const plansText = await bodyText(page);

    await page.goto("/", nav);
    const homeText = await bodyText(page);
    const llms = await (await request.get("/llms.txt")).text();
    expect(llms).not.toMatch(/\{\{/);
    for (const price of offerPrices) {
      expect(amounts(plansText), `/plans shows PKR ${price}`).toContain(price);
      expect(amounts(homeText), `Home shows PKR ${price}`).toContain(price);
      expect(amounts(llms), `/llms.txt shows PKR ${price}`).toContain(price);
    }
    for (const o of app!.offers) expect(homeText).toContain(o.name);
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
