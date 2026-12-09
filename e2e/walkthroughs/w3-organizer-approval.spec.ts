/**
 * W3 · Self-serve organizer review (local stack + seed-qa-roles).
 *
 * pending organizer is held at "awaiting approval" (no dashboard) → SaaS owner approves
 * from the organizers list → the organizer reaches their dashboard. Platform mail goes
 * to Mailpit and carries no secrets.
 */
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { OWNER_EMAIL, signIn, signOut } from "../helpers/journey";
import { assertMailHasNoSecrets, waitForMail } from "../helpers/mailpit";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
test.skip(!/127\.0\.0\.1|localhost/.test(SB_URL || ""), "local stack only (with-local-supabase)");
const db = () => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
const PENDING = "qa.organizer.pending@avoeline.qa";

test("W3 pending organizer → owner approves → dashboard", async ({ page }) => {
  test.setTimeout(180_000);
  const { data: who } = await db().from("users").select("id").eq("email", PENDING).single();
  const id = String(who!.id);
  // Re-runnable: put the review back to pending first.
  await db().from("organizer_profiles").update({ review_status: "pending" }).eq("user_id", id);
  const since = new Date();

  // 1. Held at awaiting approval — the dashboard is not reachable.
  await signIn(page, PENDING);
  await page.goto(`/organizer/${id}/dashboard`);
  await expect(page).toHaveURL(/awaiting-approval/);

  // 2. Owner approves from the organizers list.
  await signOut(page);
  await signIn(page, OWNER_EMAIL);
  await page.goto("/admin/organizers");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: /approve/i });
  if (await confirm.count()) await confirm.click();
  await expect
    .poll(
      async () =>
        (await db().from("organizer_profiles").select("review_status").eq("user_id", id).single())
          .data?.review_status,
      { timeout: 30_000 },
    )
    .toBe("approved");

  // 3. The organizer now reaches the dashboard.
  await signOut(page);
  await signIn(page, PENDING);
  await page.goto(`/organizer/${id}/dashboard`);
  await expect(page).toHaveURL(new RegExp(`/organizer/${id}/dashboard`));

  // 4. They were told, by platform mail, with no secrets in it.
  const mail = await waitForMail({ to: PENDING, subjectIncludes: "approved", since });
  assertMailHasNoSecrets(mail);
});
