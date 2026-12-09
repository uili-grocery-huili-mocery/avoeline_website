/**
 * W4 · Certificates (local stack; run after W1 so QA New Attendee is confirmed).
 *
 * organizer issues a certificate → emails it (organizer mail → Mailpit, no secrets) →
 * anyone can verify it by code → the PDF renders on demand (CLAUDE.md rule 5: never
 * stored) → a made-up code does not verify.
 */
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "../helpers/journey";
import { assertMailHasNoSecrets, waitForMail } from "../helpers/mailpit";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
test.skip(!/127\.0\.0\.1|localhost/.test(SB_URL || ""), "local stack only (with-local-supabase)");
const db = () => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
const ATTENDEE = "qa.attendee.new@avoeline.qa";

test("W4 issue → email → public verify → on-demand PDF", async ({ page, request }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const { data: org } = await db()
    .from("users")
    .select("id")
    .eq("email", "org.enterprise@avoeline.demo")
    .single();
  const { data: ev } = await db()
    .from("events")
    .select("id, title")
    .eq("organizer_id", org!.id)
    .eq("title", "Avoeline Product Summit")
    .single();
  const { data: reg } = await db()
    .from("registrations")
    .select("id")
    .eq("event_id", ev!.id)
    .eq("attendee_email", ATTENDEE)
    .single();
  expect(reg, "run W1 first (registers the attendee)").toBeTruthy();
  // Re-runnable: remove this attendee's previous certificate.
  await db()
    .from("certificate_verifications")
    .delete()
    .eq("event_id", ev!.id)
    .eq("recipient_name", "QA New Attendee");
  await db().from("certificates").delete().eq("registration_id", reg!.id);
  const since = new Date();

  // 1. Issue.
  await signIn(page, "org.enterprise@avoeline.demo");
  await page.goto(`/organizer/${org!.id}/events/${ev!.id}/certificates`);
  await page.getByRole("checkbox", { name: "Select QA New Attendee" }).check();
  await page
    .getByRole("button", { name: /^Issue \(1\)/ })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Issue \(1\)/ })
    .click();
  await expect
    .poll(
      async () =>
        (await db().from("certificates").select("id").eq("registration_id", reg!.id)).data?.length,
      {
        timeout: 60_000,
      },
    )
    .toBe(1);
  const { data: cert } = await db()
    .from("certificates")
    .select("id, verification_code, status")
    .eq("registration_id", reg!.id)
    .single();
  const { data: ver } = await db()
    .from("certificate_verifications")
    .select("code, short_code, recipient_name, event_title, status")
    .eq("certificate_id", cert!.id)
    .single();
  expect(ver?.recipient_name).toBe("QA New Attendee");
  const code = String(ver?.short_code || ver?.code || cert?.verification_code);

  // 2. Email it (organizer mail; locally sunk to Mailpit).
  await page.reload();
  await page.getByRole("button", { name: /^Email new \(1\)/ }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: /send|email/i });
  if (await confirm.count()) await confirm.first().click();
  await expect(page.getByText(/Queued 1 certificate email/)).toBeVisible({ timeout: 30_000 });
  // Queued to email_outbox; the scheduled worker drains it (scripts/cron) — run it once.
  const drained = await request.get("/api/cron/email-outbox", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  expect(drained.status()).toBe(200);
  const mail = await waitForMail({ to: ATTENDEE, since, timeoutMs: 60_000 });
  assertMailHasNoSecrets(mail);

  // 3. Anyone can verify it by code.
  await page.context().clearCookies();
  await page.goto(`/verify/${encodeURIComponent(code)}`);
  await expect(page.getByText("QA New Attendee").first()).toBeVisible();
  await expect(page.getByText(ev!.title).first()).toBeVisible();

  // 4. The PDF is rendered on demand.
  const pdf = await request.get(`/certificate/${encodeURIComponent(code)}/download`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  const { data: stored } = await db().storage.from("certificates").list("", { limit: 100 });
  expect(
    (stored ?? []).filter((o) => o.name.includes(String(cert!.id))),
    "PDF must not be stored",
  ).toEqual([]);

  // 5. A made-up code does not verify.
  await page.goto("/verify/AVO-ZZZZZZ");
  await expect(page.getByText("QA New Attendee")).toHaveCount(0);

  expect(errors, "page errors").toEqual([]);
});
