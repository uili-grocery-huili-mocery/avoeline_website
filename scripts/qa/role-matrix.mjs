/**
 * Role × route access matrix against a running LOCAL app + local Supabase.
 *
 *   node scripts/with-local-supabase.mjs "node scripts/qa/role-matrix.mjs"   (app on :3000)
 *
 * Signs each seeded user in (password grant → @supabase/ssr cookies), requests every
 * route without following redirects, classifies the outcome, and compares it with the
 * expected access. Prints mismatches and writes the full matrix as JSON next to --out.
 */
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP = process.env.QA_APP_URL || "http://127.0.0.1:3000";
const PASSWORD = process.env.DEMO_SEED_PASSWORD || "AvoelineDemo1!";
const OUT = (() => {
  const i = process.argv.indexOf("--out");
  return i > 0 ? process.argv[i + 1] : null;
})();
if (
  !/^http:\/\/(127\.0\.0\.1|localhost)/.test(SB_URL || "") ||
  !/^http:\/\/(127\.0\.0\.1|localhost)/.test(APP)
) {
  console.error("role-matrix runs only against local Supabase and a local app.");
  process.exit(1);
}
const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

async function signIn(email) {
  const jar = new Map();
  const sb = createServerClient(SB_URL, ANON, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) =>
        list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

/** allow | login | denied | setup | notfound | error:<status> */
function classify(status, location, body) {
  if (status >= 300 && status < 400) {
    const loc = location || "";
    if (/\/(auth\/signin|admin\/signin)/.test(loc)) return "login";
    if (/access-denied|suspended/.test(loc)) return "denied";
    if (/organizerSetup|vendorSetup|choose-role|awaiting-approval|change-password/.test(loc))
      return "setup";
    return `redirect:${loc.replace(APP, "").split("?")[0]}`;
  }
  if (status === 404) return "notfound";
  if (status === 403) return "denied";
  if (status >= 500) return `error:${status}`;
  if (status === 200) {
    // Next renders notFound()/redirect() inside streamed RSC payloads with 200 in some paths.
    if (/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/.test(body)) return "notfound";
    if (/NEXT_REDIRECT;[^;]*;\/(auth\/signin|admin\/signin)/.test(body)) return "login";
    if (/NEXT_REDIRECT;[^;]*;\/access-denied/.test(body)) return "denied";
    const m = /NEXT_REDIRECT;[^;]*;([^;"]+)/.exec(body);
    if (m) return `redirect:${m[1].split("?")[0]}`;
    return "allow";
  }
  return `status:${status}`;
}

/** Routes that render a public view to outsiders: "allow" only when this marker is present. */
const MARKERS = { club1: "Club workspace", club2: "Club workspace" };

async function hit(cookie, path, key) {
  const res = await fetch(APP + path, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
  const body = res.status === 200 ? await res.text() : "";
  const got = classify(res.status, res.headers.get("location"), body);
  if (got === "allow" && MARKERS[key] && !body.includes(MARKERS[key])) return "public-view";
  return got;
}

async function id(table, col, val) {
  const { data, error } = await admin.from(table).select("id").eq(col, val).limit(1);
  if (error || !data?.length) throw new Error(`lookup ${table}.${col}=${val}`);
  return data[0].id;
}

async function main() {
  const ent = await id("users", "email", "org.enterprise@avoeline.demo");
  const free = await id("users", "email", "org.free@avoeline.demo");
  const vendorA = await id("users", "email", "vendor.catering@avoeline.demo");
  const vendorB = await id("users", "email", "vendor.av@avoeline.demo");
  const att1 = await id("users", "email", "attendee1@avoeline.demo");
  const att2 = await id("users", "email", "attendee2@avoeline.demo");
  const summit = await id("events", "title", "Avoeline Product Summit");
  const hack = await id("events", "title", "Demo Spring Hackathon");
  const club1 = await id("organizations", "name", "UMT Ushers Demo");
  const club2 = await id("organizations", "name", "IEEE Student Branch");
  const dept2Club = club2;
  const { data: reg1 } = await admin
    .from("registrations")
    .select("id")
    .eq("event_id", summit)
    .eq("user_id", att1)
    .limit(1);
  const reg1Id = reg1?.[0]?.id;

  const R = {
    adminHome: "/admin",
    adminTenants: "/admin/tenants",
    adminPlans: "/admin/plans",
    adminSupport: "/admin/support",
    adminWebsite: "/admin/website",
    adminAdmins: "/admin/admins",
    entDash: `/organizer/${ent}/dashboard`,
    entEvents: `/organizer/${ent}/events`,
    entTeams: `/organizer/${ent}/teams`,
    entModules: `/organizer/${ent}/modules`,
    summit: `/organizer/${ent}/events/${summit}`,
    summitAttendees: `/organizer/${ent}/events/${summit}/attendees`,
    summitAccess: `/organizer/${ent}/events/${summit}/access`,
    summitExpenses: `/organizer/${ent}/events/${summit}/expenses`,
    summitExports: `/organizer/${ent}/events/${summit}/exports`,
    summitEdit: `/organizer/${ent}/events/${summit}/edit`,
    hackSubmissions: `/organizer/${ent}/events/${hack}/submissions`,
    hackScoreboard: `/organizer/${ent}/events/${hack}/scoreboard`,
    freeDash: `/organizer/${free}/dashboard`,
    freeCreateHack: `/organizer/${free}/hackathon/create`,
    freeDesigner: `/organizer/${free}/designer`,
    dept: "/department",
    deptClubs: "/department/clubs",
    club1: `/clubs/${club1}`,
    club1Teams: `/clubs/${club1}/teams`,
    club2: `/clubs/${dept2Club}`,
    vendorA: `/vendor/${vendorA}/dashboard`,
    vendorB: `/vendor/${vendorB}/dashboard`,
    vendorBBookings: `/vendor/${vendorB}/bookings`,
    att1: `/attendee/${att1}/dashboard`,
    att2: `/attendee/${att2}/dashboard`,
    ticket1: reg1Id ? `/events/${summit}/ticket/${reg1Id}` : null,
    teamsHub: "/teams",
    support: "/support",
  };

  const A = "allow";
  const NO = "deny"; // any of login/denied/notfound/redirect elsewhere
  // Expected access per user (unlisted routes = deny).
  const expect = {
    anon: { ticket1: NO },
    "qa.admin.owner@avoeline.qa": Object.fromEntries(
      [
        "adminHome",
        "adminTenants",
        "adminPlans",
        "adminSupport",
        "adminWebsite",
        "adminAdmins",
      ].map((k) => [k, A]),
    ),
    "staff.demo@avoeline.demo": { adminHome: A, adminSupport: A },
    "qa.admin.support@avoeline.qa": { adminHome: A, adminSupport: A },
    "org.enterprise@avoeline.demo": Object.fromEntries(
      [
        "entDash",
        "entEvents",
        "entTeams",
        "entModules",
        "summit",
        "summitAttendees",
        "summitAccess",
        "summitExpenses",
        "summitExports",
        "summitEdit",
        "hackSubmissions",
        "hackScoreboard",
        "teamsHub",
        "support",
      ].map((k) => [k, A]),
    ),
    // Free plan has no hackathon_ops: "create hackathon" redirects to plain event creation.
    "org.free@avoeline.demo": { freeDash: A, freeDesigner: A, teamsHub: A, support: A },
    // Department admins manage clubs from /department/clubs; the club workspace is the president's.
    "dept1@avoeline.demo": { dept: A, deptClubs: A, teamsHub: A, support: A },
    "club1@avoeline.demo": { club1: A, club1Teams: A, teamsHub: A, support: A },
    "vendor.catering@avoeline.demo": { vendorA: A, support: A },
    "attendee1@avoeline.demo": { att1: A, ticket1: A, teamsHub: A, support: A },
    "attendee2@avoeline.demo": { att2: A, teamsHub: A, support: A },
    // Attendee-type grantees: the organizer console is organizer-only (RequireRole) — open gap L5.
    "qa.collab.attendees@avoeline.qa": {},
    "qa.usher@avoeline.qa": {},
    // Organizer-type grantees (what grant invites create): only the granted tabs.
    "qa.grant.checkin@avoeline.qa": { summit: A },
    "qa.grant.attendees@avoeline.qa": { summit: A, summitAttendees: A },
    "qa.organizer.pending@avoeline.qa": {},
    "qa.vendor.pending@avoeline.qa": {},
    "qa.judge@avoeline.qa": { teamsHub: A, support: A },
    "qa.staff.member@avoeline.qa": { teamsHub: A, support: A },
    // org_memberships 'executive' is never created by the app (committee = teams/positions): no workspace.
    "qa.club.exec@avoeline.qa": { teamsHub: A, support: A },
    "qa.club.member@avoeline.qa": { teamsHub: A, support: A },
    "qa.dept.exec@avoeline.qa": { teamsHub: A, support: A },
    "qa.hack.participant@avoeline.qa": { teamsHub: A, support: A },
    "qa.attendee.new@avoeline.qa": { teamsHub: A, support: A },
    "qa.expired.grant@avoeline.qa": { teamsHub: A, support: A },
    "qa.revoked.grant@avoeline.qa": { teamsHub: A, support: A },
    "qa.organizer.new@avoeline.qa": {},
    "qa.vendor.new@avoeline.qa": {},
  };

  const EVERYONE_SIGNED_IN = ["teamsHub", "support", "ticket1"];
  for (const [who, allowed] of Object.entries(expect)) {
    if (who === "anon") allowed.ticket1 = A;
    else for (const k of EVERYONE_SIGNED_IN) allowed[k] ??= A;
  }
  const matrix = {};
  const mismatches = [];
  for (const [who, allowed] of Object.entries(expect)) {
    let cookie = "";
    try {
      cookie = who === "anon" ? "" : await signIn(who);
    } catch (e) {
      mismatches.push({ who, route: "(sign-in)", expected: "ok", got: e.message });
      continue;
    }
    matrix[who] = {};
    for (const [key, path] of Object.entries(R)) {
      if (!path) continue;
      let got;
      try {
        got = await hit(cookie, path, key);
      } catch (e) {
        got = `fetch-error:${e.message}`;
      }
      matrix[who][key] = got;
      const want = allowed[key] === A ? A : NO;
      const ok =
        want === A
          ? got === A
          : got !== A && !got.startsWith("error") && !got.startsWith("fetch-error");
      if (!ok) mismatches.push({ who, route: key, path, expected: want, got });
    }
    process.stdout.write(".");
  }
  console.log("");
  if (OUT) writeFileSync(OUT, JSON.stringify({ routes: R, matrix, mismatches }, null, 2));
  console.log(`${mismatches.length} mismatch(es)`);
  for (const m of mismatches)
    console.log(
      `✗ ${m.who.padEnd(34)} ${m.route.padEnd(16)} want ${m.expected.padEnd(5)} got ${m.got}`,
    );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
