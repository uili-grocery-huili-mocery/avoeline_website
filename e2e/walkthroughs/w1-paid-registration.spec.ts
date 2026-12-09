/**
 * W1 · Paid registration end to end (local stack + seed-demo + seed-qa-roles).
 *
 * attendee registers for a priced tier with a payment proof → ticket says awaiting →
 * organizer sees the proof, approves → attendee's ticket is confirmed with a QR and an
 * AVO code → a check-in-desk grantee checks them in by short code → organizer sees it.
 * Every mail lands in Mailpit and must not carry secrets.
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn, signOut } from "../helpers/journey";
import { assertMailHasNoSecrets, waitForMail } from "../helpers/mailpit";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ATTENDEE = "qa.attendee.new@avoeline.qa";
const ORGANIZER = "org.enterprise@avoeline.demo";
const DESK = "qa.grant.checkin@avoeline.qa";

test.skip(!/127\.0\.0\.1|localhost/.test(SB_URL || ""), "local stack only (with-local-supabase)");

const admin = () => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

async function ids() {
  const db = admin();
  const { data: org } = await db.from("users").select("id").eq("email", ORGANIZER).single();
  const { data: ev } = await db
    .from("events")
    .select("id")
    .eq("organizer_id", org!.id)
    .eq("title", "Avoeline Product Summit")
    .single();
  const { data: who } = await db.from("users").select("id").eq("email", ATTENDEE).single();
  // Fresh start: the walkthrough registers this attendee itself. Certificates (W4)
  // reference the registration, so they go first.
  const { data: old } = await db
    .from("registrations")
    .select("id")
    .eq("event_id", ev!.id)
    .eq("user_id", who!.id);
  const oldIds = (old ?? []).map((r) => r.id);
  if (oldIds.length) {
    const { data: certs } = await db
      .from("certificates")
      .select("id")
      .in("registration_id", oldIds);
    const certIds = (certs ?? []).map((c) => c.id);
    if (certIds.length) {
      await db.from("certificate_verifications").delete().in("certificate_id", certIds);
      await db.from("certificates").delete().in("id", certIds);
    }
    const { error } = await db.from("registrations").delete().in("id", oldIds);
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  }
  return { organizerId: org!.id as string, eventId: ev!.id as string };
}

function noConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("W1 paid registration → approve → ticket → desk check-in", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = noConsoleErrors(page);
  const { organizerId, eventId } = await ids();
  const since = new Date();

  // 1. Attendee: public page states the real price; form is prefilled; proof is asked.
  await signIn(page, ATTENDEE);
  await page.goto(`/events/${eventId}`);
  await expect(page.getByRole("link", { name: "Go to dashboard" })).toBeVisible();
  await expect(page.getByText(/Organizer media/i)).toHaveCount(0);
  await expect(page.getByText(/^Free$/)).toHaveCount(0);
  await expect(page.locator("#field_email")).toHaveValue(ATTENDEE);
  await page.locator("#field_phone").fill("03001234567");
  const proof = page.locator('input[type="file"]');
  await expect(proof, "a priced tier must ask for payment proof").toHaveCount(1);
  await proof.setInputFiles("e2e/fixtures/proof.png");
  await expect(page.getByText("Uploading…")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator('input[type="hidden"][name="payment_screenshot"]')).toHaveCount(1);
  await page.locator("#reg-legal").check();
  await page.getByRole("button", { name: /^Register/ }).click();
  await page.waitForURL(/\/ticket\//, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /awaiting/i })).toBeVisible();
  const ticketUrl = page.url();

  const confirmation = await waitForMail({ to: ATTENDEE, since });
  assertMailHasNoSecrets(confirmation);

  // 2. Organizer: the registration is waiting, with its proof; approve it.
  await signOut(page);
  await signIn(page, ORGANIZER);
  await page.goto(`/organizer/${organizerId}/events/${eventId}/attendees`);
  await page.getByRole("searchbox", { name: "Search attendees" }).fill(ATTENDEE);
  await page.getByText("QA New Attendee").first().click();
  await expect(page.getByText("Waiting on your approval")).toBeVisible();
  await page.locator('button[name="decision"][value="approve"]').click();
  await expect(page.getByText("Waiting on your approval")).toHaveCount(0, { timeout: 20_000 });
  const { data: approved } = await admin()
    .from("registrations")
    .select("status, payment_status")
    .eq("event_id", eventId)
    .eq("attendee_email", ATTENDEE)
    .single();
  expect(approved, "approval confirms the seat and verifies the payment").toMatchObject({
    status: "registered",
    payment_status: "paid",
  });

  // 3. Attendee: confirmed ticket with a short code.
  await signOut(page);
  await page.goto(ticketUrl);
  const code = (await page
    .getByText(/AVO-[0-9A-Z]{6}/)
    .first()
    .textContent())!.match(/AVO-[0-9A-Z]{6}/)![0];
  await expect(page.getByRole("heading", { name: /awaiting/i })).toHaveCount(0);

  // 4. Check-in desk grantee: desk view only, checks the attendee in by short code.
  await signIn(page, DESK);
  await page.goto(`/organizer/${organizerId}/events/${eventId}`);
  await expect(page.getByText(/revenue/i)).toHaveCount(0);
  await page.getByPlaceholder(/short code/i).fill(code);
  await page.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByText(/checked in/i).first()).toBeVisible({ timeout: 20_000 });

  // 5. Organizer: the registration now reads checked in.
  const { data: reg } = await admin()
    .from("registrations")
    .select("status, checked_in")
    .eq("short_code", code)
    .single();
  expect(reg?.checked_in || reg?.status === "checked_in").toBeTruthy();

  expect(
    errors.filter((e) => !/favicon/.test(e)),
    "console errors",
  ).toEqual([]);
});
