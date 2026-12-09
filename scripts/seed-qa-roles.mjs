/**
 * Temporary QA users for every role the demo seed does not already create.
 * LOCAL STACK ONLY (refuses any non-local Supabase) — run after seed:local:
 *
 *   node scripts/with-local-supabase.mjs "node scripts/seed-qa-roles.mjs"
 *
 * Every user is @avoeline.qa (no real mailbox; local mail goes to Mailpit) and
 * tagged extra.qa_seed so `--purge` removes them again. Password is the demo
 * seed password (DEMO_SEED_PASSWORD, default in docs/TESTING.md); never printed.
 *
 * Roles added (on top of seed-demo):
 *   qa.admin.owner        SaaS owner (is_owner, every admin area)
 *   qa.admin.support      platform staff holding only the `support` area
 *   qa.dept.exec          department executive (org_memberships, Faculty of Computing)
 *   qa.club.exec          club executive (UMT Ushers Demo)
 *   qa.club.member        plain club member
 *   qa.collab.attendees   event access grant: registrations:manage on Product Summit
 *   qa.usher              event access grant: check_in on Product Summit
 *   qa.judge              hackathon judge (hackathon_judges + hackathon:judge grant)
 *   qa.staff.member       staff team member with a position (check_in) on enterprise org
 *   qa.hack.participant   registered hackathon participant, non-lead member of Team Alpha
 *   qa.attendee.new       attendee with no registrations
 *   qa.organizer.new      organizer who has not finished setup
 *   qa.vendor.new         vendor without an approved profile
 *   qa.expired.grant      event access grant that already expired
 *   qa.revoked.grant      event access grant that was revoked
 *   qa.grant.checkin      organizer-type grantee: check_in only on Product Summit
 *   qa.grant.attendees    organizer-type grantee: events:view + registrations:manage
 *   qa.organizer.pending  self-serve organizer whose review is pending
 *   qa.vendor.pending     vendor whose review is pending
 */
import { randomInt, randomBytes } from "crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTestTargetOrExit } from "./lib/testSafety.mjs";

config({ path: ".env.local" });
assertSafeTestTargetOrExit();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url) || !serviceKey) {
  console.error("seed-qa-roles runs only against the local stack (with-local-supabase).");
  process.exit(1);
}
const PASSWORD = process.env.DEMO_SEED_PASSWORD || "AvoelineDemo1!";
const TAG = "avoeline-qa";
const DOMAIN = "avoeline.qa";
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

async function must(p, label) {
  const { data, error } = await p;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

const SHORT = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const shortCode = () =>
  `AVO-${Array.from({ length: 6 }, () => SHORT[randomInt(SHORT.length)]).join("")}`;

async function listAllAuthUsers() {
  const out = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    out.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return out;
}

async function purge() {
  const users = (await listAllAuthUsers()).filter((u) => (u.email || "").endsWith(`@${DOMAIN}`));
  for (const u of users) {
    await admin.from("access_grants").delete().eq("grantee_user_id", u.id);
    await admin.from("org_memberships").delete().eq("user_id", u.id);
    await admin.from("team_members").delete().eq("user_id", u.id);
    await admin.from("hackathon_team_members").delete().eq("user_id", u.id);
    await admin.from("registrations").delete().eq("user_id", u.id);
    await admin.from("hackathon_judges").delete().eq("email", u.email);
    await admin.from("organizer_profiles").delete().eq("user_id", u.id);
    await admin.from("vendor_profiles").delete().eq("user_id", u.id);
    await admin.from("attendee_profiles").delete().eq("user_id", u.id);
    await admin.from("users").delete().eq("id", u.id);
    await admin.auth.admin.deleteUser(u.id);
    console.log(`✗ removed ${u.email}`);
  }
  await admin.from("team_positions").delete().eq("extra->>qa_seed", TAG);
}

let authIndex = null;
async function ensureUser(local, { name, userType, profile = "auto", extra = {}, users = {} }) {
  const email = `${local}@${DOMAIN}`;
  authIndex ??= new Map((await listAllAuthUsers()).map((u) => [u.email?.toLowerCase(), u.id]));
  let id = authIndex.get(email);
  if (!id) {
    const created = await must(
      admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: name },
      }),
      `auth ${email}`,
    );
    id = created.user.id;
    authIndex.set(email, id);
  }
  await must(
    admin.from("users").upsert(
      {
        id,
        email,
        full_name: name,
        user_type: userType,
        account_status: "active",
        is_owner: false,
        must_reset_password: false,
        setup_complete: profile !== "none",
        onboarding_status: profile === "none" ? "incomplete" : "complete",
        email_verified: true,
        updated_at: new Date().toISOString(),
        extra: { qa_seed: TAG, ...extra },
        ...users,
      },
      { onConflict: "id" },
    ),
    `users ${email}`,
  );
  if (profile === "auto" && userType === "attendee") {
    await must(
      admin
        .from("attendee_profiles")
        .upsert(
          { user_id: id, university: "QA University", department: "CS" },
          { onConflict: "user_id" },
        ),
      `attendee_profiles ${email}`,
    );
  }
  if (userType === "organizer" && profile !== "none") {
    await must(
      admin.from("organizer_profiles").upsert(
        {
          user_id: id,
          org_name: name,
          plan_type: "free",
          review_status: profile === "pending" ? "pending" : "approved",
        },
        { onConflict: "user_id" },
      ),
      `organizer_profiles ${email}`,
    );
  }
  if (userType === "vendor" && profile !== "none") {
    await must(
      admin.from("vendor_profiles").upsert(
        {
          user_id: id,
          business_name: name,
          business_email: email,
          status: profile === "pending" ? "pending" : "approved",
        },
        { onConflict: "user_id" },
      ),
      `vendor_profiles ${email}`,
    );
  }
  console.log(`✓ ${email} (${userType}${profile === "pending" ? ", review pending" : ""})`);
  return { id, email, name };
}

async function one(table, filters, label) {
  let q = admin.from(table).select("*");
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  const rows = await must(q.limit(1), label);
  if (!rows?.length) throw new Error(`${label}: not found — run seed:local first`);
  return rows[0];
}

async function grant(userId, scopeType, scopeId, permissions, by, extra = {}) {
  await admin
    .from("access_grants")
    .delete()
    .eq("grantee_user_id", userId)
    .eq("scope_type", scopeType)
    .eq("scope_id", scopeId);
  await must(
    admin.from("access_grants").insert({
      grantee_user_id: userId,
      scope_type: scopeType,
      scope_id: scopeId,
      permissions,
      granted_by: by,
      ...extra,
    }),
    `grant ${permissions.join(",")}`,
  );
}

async function membership(orgId, userId, role, title) {
  await must(
    admin
      .from("org_memberships")
      .upsert({ org_id: orgId, user_id: userId, role, title }, { onConflict: "org_id,user_id" }),
    `membership ${role}`,
  );
}

async function main() {
  if (process.argv.includes("--purge")) {
    await purge();
    return;
  }

  const enterprise = await one("users", { email: "org.enterprise@avoeline.demo" }, "enterprise");
  const summit = await one(
    "events",
    { organizer_id: enterprise.id, title: "Avoeline Product Summit" },
    "summit",
  );
  const hack = await one(
    "events",
    { organizer_id: enterprise.id, title: "Demo Spring Hackathon" },
    "hackathon",
  );
  const dept = await one("organizations", { name: "Faculty of Computing" }, "dept org");
  const club = await one("organizations", { name: "UMT Ushers Demo" }, "club org");
  const teamAlpha = await one("hackathon_teams", { event_id: hack.id, name: "Team Alpha" }, "team");

  // SaaS owner stand-in (the real owner accounts use their own passwords).
  await ensureUser("qa.admin.owner", {
    name: "QA SaaS Owner",
    userType: "platform_admin",
    users: {
      is_owner: true,
      admin_permissions: [
        "orgs",
        "organizers",
        "events",
        "vendors",
        "support",
        "categories",
        "tenants",
        "plans",
        "website",
      ],
    },
  });
  const support = await ensureUser("qa.admin.support", {
    name: "QA Support Staff",
    userType: "platform_admin",
    users: { is_owner: false, admin_permissions: ["support"] },
  });

  const deptExec = await ensureUser("qa.dept.exec", {
    name: "QA Dept Executive",
    userType: "attendee",
  });
  await membership(dept.id, deptExec.id, "executive", "Events Secretary");

  const clubExec = await ensureUser("qa.club.exec", {
    name: "QA Club Executive",
    userType: "attendee",
  });
  await membership(club.id, clubExec.id, "executive", "General Secretary");
  const clubMember = await ensureUser("qa.club.member", {
    name: "QA Club Member",
    userType: "attendee",
  });
  await membership(club.id, clubMember.id, "member", null);

  const collab = await ensureUser("qa.collab.attendees", {
    name: "QA Attendee Collaborator",
    userType: "attendee",
  });
  await grant(collab.id, "event", summit.id, ["registrations:manage"], enterprise.id);

  const usher = await ensureUser("qa.usher", { name: "QA Usher", userType: "attendee" });
  await grant(usher.id, "event", summit.id, ["check_in"], enterprise.id);

  const judge = await ensureUser("qa.judge", { name: "QA Judge", userType: "attendee" });
  await admin.from("hackathon_judges").delete().eq("event_id", hack.id).eq("email", judge.email);
  await must(
    admin.from("hackathon_judges").insert({
      event_id: hack.id,
      name: judge.name,
      email: judge.email,
      invite_token: randomBytes(24).toString("hex"),
      extra: { qa_seed: TAG },
    }),
    "judge row",
  );
  await grant(judge.id, "event", hack.id, ["hackathon:judge"], enterprise.id);

  // Staff team member: an org staff team on the enterprise organizer with a check_in position.
  const staff = await ensureUser("qa.staff.member", {
    name: "QA Staff Member",
    userType: "attendee",
  });
  const staffTeam = await one(
    "teams",
    { organizer_id: enterprise.id, context_type: "event_staff" },
    "staff team",
  ).catch(async () =>
    must(
      admin
        .from("teams")
        .insert({
          context_type: "event_staff",
          organizer_id: enterprise.id,
          event_id: summit.id,
          name: "QA Ops Team",
          created_by: enterprise.id,
          extra: { qa_seed: TAG },
        })
        .select("*")
        .single(),
      "staff team insert",
    ),
  );
  // Member first: team_members.position_id references the position.
  await admin.from("team_members").delete().eq("team_id", staffTeam.id).eq("user_id", staff.id);
  await must(
    admin
      .from("team_positions")
      .delete()
      .eq("team_id", staffTeam.id)
      .eq("title", "QA Check-in Desk"),
    "position cleanup",
  );
  const position = await must(
    admin
      .from("team_positions")
      .insert({
        team_id: staffTeam.id,
        title: "QA Check-in Desk",
        permissions: ["check_in"],
        extra: { qa_seed: TAG },
      })
      .select("id")
      .single(),
    "position",
  );
  await must(
    admin.from("team_members").insert({
      team_id: staffTeam.id,
      user_id: staff.id,
      role: "member",
      position_id: position.id,
      display_name: staff.name,
      email: staff.email,
    }),
    "staff team member",
  );

  // Hackathon participant: registration on the hackathon + non-lead member of Team Alpha.
  const part = await ensureUser("qa.hack.participant", {
    name: "QA Hack Participant",
    userType: "attendee",
  });
  let reg = (
    await must(
      admin
        .from("registrations")
        .select("id")
        .eq("event_id", hack.id)
        .eq("user_id", part.id)
        .limit(1),
      "participant reg read",
    )
  )[0];
  if (!reg) {
    reg = await must(
      admin
        .from("registrations")
        .insert({
          event_id: hack.id,
          organizer_id: enterprise.id,
          user_id: part.id,
          attendee_name: part.name,
          attendee_email: part.email,
          status: "registered",
          payment_status: "free",
          short_code: shortCode(),
          extra: { qa_seed: TAG, hackathonTeamId: teamAlpha.id },
        })
        .select("id")
        .single(),
      "participant reg",
    );
  }
  const roster = new Set([...(teamAlpha.member_registration_ids ?? []), reg.id]);
  await must(
    admin
      .from("hackathon_teams")
      .update({ member_registration_ids: [...roster] })
      .eq("id", teamAlpha.id),
    "team roster",
  );

  // Supported grant path: grant invites create organizer-type accounts.
  const grantOrgCheckin = await ensureUser("qa.grant.checkin", {
    name: "QA Grantee Check-in",
    userType: "organizer",
  });
  await grant(grantOrgCheckin.id, "event", summit.id, ["check_in"], enterprise.id);
  const grantOrgRegs = await ensureUser("qa.grant.attendees", {
    name: "QA Grantee Attendees",
    userType: "organizer",
  });
  await grant(
    grantOrgRegs.id,
    "event",
    summit.id,
    ["events:view", "registrations:manage"],
    enterprise.id,
  );
  // Review gates: self-serve organizer / vendor still under review.
  await ensureUser("qa.organizer.pending", {
    name: "QA Pending Organizer",
    userType: "organizer",
    profile: "pending",
  });
  await ensureUser("qa.vendor.pending", {
    name: "QA Pending Vendor",
    userType: "vendor",
    profile: "pending",
  });

  await ensureUser("qa.attendee.new", { name: "QA New Attendee", userType: "attendee" });
  await ensureUser("qa.organizer.new", {
    name: "QA New Organizer",
    userType: "organizer",
    profile: "none",
  });
  await ensureUser("qa.vendor.new", { name: "QA New Vendor", userType: "vendor", profile: "none" });

  const expired = await ensureUser("qa.expired.grant", {
    name: "QA Expired Grant",
    userType: "attendee",
  });
  await grant(expired.id, "event", summit.id, ["registrations:manage"], enterprise.id, {
    expires_at: new Date(Date.now() - 86_400_000).toISOString(),
  });
  const revoked = await ensureUser("qa.revoked.grant", {
    name: "QA Revoked Grant",
    userType: "attendee",
  });
  await grant(revoked.id, "event", summit.id, ["registrations:manage"], enterprise.id, {
    revoked_at: new Date().toISOString(),
  });

  // Local-only placeholder Gmail connection for the enterprise organizer, so flows that
  // require "organizer Gmail connected" (paid registration, confirmations) can run.
  // No token is stored: outside production every send is sunk to Mailpit before the
  // connection's credentials are used (emailTestGuard).
  const { data: existingConn } = await admin
    .from("integration_connections")
    .select("id")
    .eq("owner_type", "user")
    .eq("owner_id", enterprise.id)
    .eq("provider_account_id", "qa-local")
    .maybeSingle();
  let connId = existingConn?.id;
  if (!connId) {
    const conn = await must(
      admin
        .from("integration_connections")
        .insert({
          owner_type: "user",
          owner_id: enterprise.id,
          provider: "google",
          provider_account_id: "qa-local",
          provider_email: "org.enterprise@avoeline.demo",
          display_name: "QA local mail (Mailpit)",
          status: "active",
          granted_scopes: [
            "openid",
            "email",
            "profile",
            "https://www.googleapis.com/auth/gmail.send",
          ],
          connected_by: enterprise.id,
        })
        .select("id")
        .single(),
      "qa connection",
    );
    connId = conn.id;
  }
  await admin.from("integration_capabilities").delete().eq("connection_id", connId);
  await must(
    admin
      .from("integration_capabilities")
      .insert({ connection_id: connId, capability: "email.send", enabled: true }),
    "qa connection capability",
  );

  console.log(
    `Done. ${support.email} … ${revoked.email}. Ids for QA: summit=${summit.id} hackathon=${hack.id}`,
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
