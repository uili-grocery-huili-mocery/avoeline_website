/**
 * W0 · Every role opens every page of its own area in real Chrome.
 * Fails on: HTTP ≥ 500, an error boundary ("Something went wrong"), uncaught page errors,
 * or console errors. Local stack only (seed-demo + seed-qa-roles).
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "../helpers/journey";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
test.skip(!/127\.0\.0\.1|localhost/.test(SB_URL || ""), "local stack only (with-local-supabase)");

const db = () => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
async function idOf(table: string, col: string, val: string): Promise<string> {
  const { data } = await db().from(table).select("id").eq(col, val).limit(1).single();
  return String(data!.id);
}

type Problem = { who: string; path: string; issue: string };

async function visit(page: Page, who: string, path: string, problems: Problem[]) {
  const errors: string[] = [];
  const onConsole = (m: { type(): string; text(): string }) =>
    m.type() === "error" && errors.push(m.text().slice(0, 200));
  const onPageError = (e: Error) => errors.push(`pageerror: ${e.message.slice(0, 200)}`);
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  const res = await page.goto(path, { waitUntil: "networkidle", timeout: 60_000 }).catch((e) => {
    problems.push({ who, path, issue: `navigation: ${String(e).slice(0, 160)}` });
    return null;
  });
  if (res && res.status() >= 500) problems.push({ who, path, issue: `HTTP ${res.status()}` });
  if (await page.getByText(/something went wrong|application error/i).count()) {
    problems.push({ who, path, issue: "error boundary rendered" });
  }
  for (const e of new Set(errors)) {
    if (/favicon|Failed to load resource: the server responded with a status of 404/.test(e))
      continue;
    problems.push({ who, path, issue: e });
  }
  page.off("console", onConsole);
  page.off("pageerror", onPageError);
}

test("W0 role crawl: no crashes, server errors or console errors", async ({ page }) => {
  test.setTimeout(900_000);
  const ent = await idOf("users", "email", "org.enterprise@avoeline.demo");
  const free = await idOf("users", "email", "org.free@avoeline.demo");
  const vendor = await idOf("users", "email", "vendor.catering@avoeline.demo");
  const att = await idOf("users", "email", "attendee1@avoeline.demo");
  const summit = await idOf("events", "title", "Avoeline Product Summit");
  const hack = await idOf("events", "title", "Demo Spring Hackathon");
  const club = await idOf("organizations", "name", "UMT Ushers Demo");
  const clubPres = await idOf("users", "email", "club1@avoeline.demo");

  const ev = (o: string, e: string, tab = "") =>
    `/organizer/${o}/events/${e}${tab ? `/${tab}` : ""}`;
  const roles: Record<string, string[]> = {
    anon: [
      "/",
      "/events",
      `/events/${summit}`,
      `/events/${hack}`,
      "/plans",
      "/about",
      "/contact",
      "/auth/signin",
      "/auth/signup",
    ],
    "qa.admin.owner@avoeline.qa": [
      "/admin",
      "/admin/tenants",
      "/admin/organizers",
      "/admin/vendors",
      "/admin/events",
      "/admin/orgs",
      "/admin/plans",
      "/admin/modules",
      "/admin/support",
      "/admin/website",
      "/admin/admins",
      "/admin/audit",
      "/admin/categories",
      "/admin/billing/pending",
    ],
    "org.enterprise@avoeline.demo": [
      `/organizer/${ent}/dashboard`,
      `/organizer/${ent}/events`,
      `/organizer/${ent}/analytics`,
      `/organizer/${ent}/teams`,
      `/organizer/${ent}/modules`,
      `/organizer/${ent}/forms`,
      `/organizer/${ent}/library`,
      `/organizer/${ent}/quotes`,
      `/organizer/${ent}/vendor-marketplace`,
      `/organizer/${ent}/notifications`,
      `/organizer/${ent}/profile`,
      `/organizer/${ent}/settings/connections`,
      `/organizer/${ent}/events/create`,
      ...[
        "",
        "attendees",
        "access",
        "agenda",
        "speakers",
        "sponsors",
        "vendors",
        "expenses",
        "certificates",
        "exports",
        "files",
        "staff",
        "edit",
        "tickets",
      ].map((t) => ev(ent, summit, t)),
      ...[
        "",
        "competitions",
        "tasks",
        "submissions",
        "scoreboard",
        "settings",
        "teams",
        "attendees",
      ].map((t) => ev(ent, hack, t)),
    ],
    "org.free@avoeline.demo": [
      `/organizer/${free}/dashboard`,
      `/organizer/${free}/events`,
      `/organizer/${free}/modules`,
    ],
    "dept1@avoeline.demo": [
      "/department",
      "/department/clubs",
      "/department/events",
      "/department/analytics",
      "/department/requests",
      "/department/modules",
      "/department/tenures",
      "/department/marketplace",
    ],
    "club1@avoeline.demo": [
      `/clubs/${club}`,
      `/clubs/${club}/events`,
      `/clubs/${club}/teams`,
      `/clubs/${club}/requests`,
      `/clubs/${club}/analytics`,
      `/clubs/${club}/modules`,
      `/organizer/${clubPres}/profile`,
    ],
    "vendor.catering@avoeline.demo": [
      `/vendor/${vendor}/dashboard`,
      `/vendor/${vendor}/bookings`,
      `/vendor/${vendor}/quotes`,
      `/vendor/${vendor}/services`,
      `/vendor/${vendor}/profile`,
      `/vendor/${vendor}/notifications`,
      `/vendor/${vendor}/settings`,
      `/vendor/${vendor}/modules`,
    ],
    "attendee1@avoeline.demo": [`/attendee/${att}/dashboard`, "/teams", "/support", "/network"],
    "qa.grant.attendees@avoeline.qa": [ev(ent, summit), ev(ent, summit, "attendees")],
  };

  const problems: Problem[] = [];
  for (const [who, paths] of Object.entries(roles)) {
    await page.context().clearCookies();
    if (who !== "anon") await signIn(page, who);
    for (const path of paths) await visit(page, who, path, problems);
  }
  console.log(problems.map((p) => `✗ ${p.who.padEnd(32)} ${p.path}\n    ${p.issue}`).join("\n"));
  expect(problems, `${problems.length} problem(s)`).toEqual([]);
});
