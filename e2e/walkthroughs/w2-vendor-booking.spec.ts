/**
 * W2 · Vendor quote → booking (local stack + seed-demo + seed-qa-roles).
 *
 * organizer requests a quote → the vendor cannot "accept" an unpriced request → vendor
 * prices it → organizer accepts → booking is quote_accepted at the vendor's price.
 * Isolation: another organizer / another vendor gets a 404 on this booking's pages.
 */
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn, signOut } from "../helpers/journey";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
test.skip(!/127\.0\.0\.1|localhost/.test(SB_URL || ""), "local stack only (with-local-supabase)");
const db = () => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

async function idOf(table: string, col: string, val: string): Promise<string> {
  const { data } = await db().from(table).select("id").eq(col, val).limit(1).single();
  return String(data!.id);
}

test("W2 quote request → vendor prices → organizer accepts; parties only", async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const organizer = await idOf("users", "email", "org.enterprise@avoeline.demo");
  const otherOrganizer = await idOf("users", "email", "org.free@avoeline.demo");
  const vendor = await idOf("users", "email", "vendor.catering@avoeline.demo");
  const otherVendor = await idOf("users", "email", "vendor.av@avoeline.demo");
  const summit = await idOf("events", "title", "Avoeline Product Summit");
  const marker = `W2 lunch ${Date.now()}`;

  // 1. Organizer requests a quote.
  await signIn(page, "org.enterprise@avoeline.demo");
  await page.goto(`/organizer/${organizer}/view-vendor/${vendor}/req-quote`);
  await page.locator("#selectedEventId").selectOption(summit);
  await page.locator("#requirementsDescription").fill(`${marker}: 120 guests, vegetarian options.`);
  await page.locator("#startTime").fill("13:00");
  await page.locator("#budget").fill("150000");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL(/\/quotes/);

  const { data: rows } = await db()
    .from("bookings")
    .select("id, status")
    .eq("organizer_id", organizer)
    .eq("vendor_id", vendor)
    .order("created_at", { ascending: false })
    .limit(1);
  const bookingId = String(rows![0]!.id);
  expect(rows![0]!.status).toBe("quote_requested");

  // 2. Vendor: an unpriced request offers no "Accept"; then the vendor prices it.
  await signOut(page);
  await signIn(page, "vendor.catering@avoeline.demo");
  await page.goto(`/vendor/${vendor}/quotes?tab=active&quote=${bookingId}`);
  await expect(page.getByRole("button", { name: "Accept Quote", exact: true })).toHaveCount(0);
  await page.goto(`/vendor/${vendor}/quotes/prep-quote/${bookingId}`);
  await page.getByRole("button", { name: "Add line item" }).click();
  await page.locator('input[id^="desc-item-"]').first().fill("Buffet lunch");
  await page.locator('input[id^="qty-item-"]').first().fill("120");
  await page.locator('input[id^="unit-item-"]').first().fill("1000");
  await page.locator("#terms").fill("50% advance, balance on the day.");
  await page.getByRole("button", { name: /^Send quote/ }).click();
  await expect
    .poll(
      async () =>
        (await db().from("bookings").select("status").eq("id", bookingId).single()).data?.status,
      {
        timeout: 30_000,
      },
    )
    .toBe("quote_sent");

  // 3. Isolation: another vendor / another organizer cannot open this booking.
  await signOut(page);
  await signIn(page, "vendor.av@avoeline.demo");
  await page.goto(`/vendor/${otherVendor}/quotes/prep-quote/${bookingId}`);
  await expect(page.getByText("Buffet lunch")).toHaveCount(0);
  await signOut(page);
  await signIn(page, "org.free@avoeline.demo");
  await page.goto(`/organizer/${otherOrganizer}/booking-details/${bookingId}`);
  await expect(page.getByText(marker)).toHaveCount(0);
  await expect(page.getByText("Buffet lunch")).toHaveCount(0);

  // 4. Organizer accepts the vendor's priced quote.
  await signOut(page);
  await signIn(page, "org.enterprise@avoeline.demo");
  await page.goto(`/organizer/${organizer}/quotes?tab=active&quote=${bookingId}`);
  await page.getByRole("button", { name: "Accept Quote", exact: true }).click();
  await page.getByRole("button", { name: "Accept quote", exact: true }).click(); // confirm dialog
  await expect
    .poll(
      async () =>
        (await db().from("bookings").select("status").eq("id", bookingId).single()).data?.status,
      {
        timeout: 30_000,
      },
    )
    .toBe("quote_accepted");
  const { data: done } = await db()
    .from("bookings")
    .select("status, total_amount, quote, confirmed_at")
    .eq("id", bookingId)
    .single();
  expect(
    Number(done!.total_amount) ||
      Number((done!.quote as { vendorQuote?: { totalAmount?: number } })?.vendorQuote?.totalAmount),
  ).toBeGreaterThan(0);
  expect(done!.confirmed_at).toBeTruthy();

  // 5. Vendor's side shows it accepted; no Accept button anymore.
  await signOut(page);
  await signIn(page, "vendor.catering@avoeline.demo");
  await page.goto(`/vendor/${vendor}/quotes?tab=active&quote=${bookingId}`);
  await expect(page.getByRole("button", { name: "Accept Quote", exact: true })).toHaveCount(0);

  expect(errors, "page errors").toEqual([]);
});
