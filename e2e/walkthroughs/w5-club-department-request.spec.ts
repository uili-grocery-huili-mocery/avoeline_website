/**
 * W5 · Club → department request (local stack + seed-demo).
 *
 * club president submits a budget request → their department sees it and approves with
 * a note → the club sees the decision. Isolation: the other department never sees it.
 */
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn, signOut } from "../helpers/journey";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
test.skip(!/127\.0\.0\.1|localhost/.test(SB_URL || ""), "local stack only (with-local-supabase)");
const db = () => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

test("W5 club budget request → department approves → club sees it", async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const { data: club } = await db()
    .from("organizations")
    .select("id, parent_org_id")
    .eq("name", "UMT Ushers Demo")
    .single();
  const { data: parent } = await db()
    .from("organizations")
    .select("owner_user_id")
    .eq("id", club!.parent_org_id)
    .single();
  const { data: deptUser } = await db()
    .from("users")
    .select("email")
    .eq("id", parent!.owner_user_id)
    .single();
  const deptEmail = String(deptUser!.email);
  const otherDeptEmail =
    deptEmail === "dept1@avoeline.demo" ? "dept2@avoeline.demo" : "dept1@avoeline.demo";
  const title = `W5 sound system ${Date.now()}`;

  // 1. Club president submits a budget request.
  await signIn(page, "club1@avoeline.demo");
  await page.goto(`/clubs/${club!.id}/requests`);
  await page.locator("#req-type").selectOption("budget");
  await page.locator("#req-title").fill(title);
  await page.locator("#req-details").fill("PA system for the orientation day.");
  await page.locator("#req-amount").fill("50000");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect
    .poll(
      async () =>
        (await db().from("org_requests").select("status").eq("title", title).maybeSingle()).data
          ?.status,
      {
        timeout: 30_000,
      },
    )
    .toBe("pending");
  const { data: req } = await db()
    .from("org_requests")
    .select("id, requested_amount, org_id")
    .eq("title", title)
    .single();
  expect(Number(req!.requested_amount)).toBe(50000);
  expect(req!.org_id).toBe(club!.id);

  // 2. The other department never sees it.
  await signOut(page);
  await signIn(page, otherDeptEmail);
  await page.goto("/department/requests");
  await expect(page.getByText(title)).toHaveCount(0);

  // 3. The club's department approves it with a note.
  await signOut(page);
  await signIn(page, deptEmail);
  await page.goto("/department/requests");
  const row = page.locator("li, tr, article, form").filter({ hasText: title }).last();
  await expect(row).toBeVisible();
  await row
    .getByPlaceholder(/note/i)
    .or(row.getByLabel(/review note/i))
    .first()
    .fill("Approved — use the AV vendor.");
  await row.getByRole("button", { name: "Approve" }).click();
  await expect
    .poll(
      async () =>
        (await db().from("org_requests").select("status").eq("id", req!.id).single()).data?.status,
      {
        timeout: 30_000,
      },
    )
    .toBe("approved");
  const { data: decided } = await db()
    .from("org_requests")
    .select("reviewed_by, review_note")
    .eq("id", req!.id)
    .single();
  expect(decided!.reviewed_by).toBe(parent!.owner_user_id);
  expect(decided!.review_note).toContain("AV vendor");

  // 4. The club sees the decision.
  await signOut(page);
  await signIn(page, "club1@avoeline.demo");
  await page.goto(`/clubs/${club!.id}/requests`);
  const mine = page.locator("li, tr, article").filter({ hasText: title }).last();
  await expect(mine).toContainText(/approved/i);

  expect(errors, "page errors").toEqual([]);
});
