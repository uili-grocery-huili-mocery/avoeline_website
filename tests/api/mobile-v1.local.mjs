#!/usr/bin/env node
/**
 * Mobile API v1 end-to-end test — LOCAL STACK ONLY.
 *
 *   npm run db:local:start && npm run db:local:reset && npm run seed:local
 *   npm run dev:local                      (another terminal)
 *   npm run test:api:mobile:local
 *
 * Creates its own fixtures in the local database (forms, an access code, a pending paid
 * registration), signs in as the seeded demo users and exercises every /api/v1 endpoint
 * with valid and hostile input: auth, ownership, business rules, validation, limits.
 * Refuses to run unless both the app and Supabase are on this machine.
 */
import { execSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

// ── Local-only guard ────────────────────────────────────────────────────────────
const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const status = (() => {
  const out = execSync("npx --yes supabase status -o env", { encoding: "utf8" });
  const env = {};
  for (const line of out.split(/\r?\n/)) {
    const m = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
})();
const SUPA = status.API_URL;
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/;
if (!LOCAL.test(BASE) || !LOCAL.test(SUPA || "")) {
  console.error(`Refusing to run: app (${BASE}) and Supabase (${SUPA}) must both be local.`);
  process.exit(1);
}
const ANON = status.ANON_KEY;
const SERVICE = status.SERVICE_ROLE_KEY;
const JWT_SECRET = status.JWT_SECRET;
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "AvoelineDemo1!";
// The dev server reads CONNECTIONS_ENCRYPTION_KEY from .env.local; hash fixtures with the
// same key (value never printed). Mirrors src/lib/eventAccessCode.logic.ts.
const ENC_SECRET =
  process.env.CONNECTIONS_ENCRYPTION_KEY ||
  (
    readFileSync(".env.local", "utf8").match(/^CONNECTIONS_ENCRYPTION_KEY=(.*)$/m)?.[1] || ""
  ).trim();
function hashCode(code) {
  const key = createHmac("sha256", ENC_SECRET).update("avoeline:event-access-code:v1").digest();
  return createHmac("sha256", key).update(code.trim(), "utf8").digest("hex");
}

// ── Tiny test harness ───────────────────────────────────────────────────────────
let passed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  ✗ ${name}\n      ${err instanceof Error ? err.message : err}`);
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

// ── HTTP helpers ────────────────────────────────────────────────────────────────
async function api(method, path, { token, body, headers = {}, raw } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload = raw;
  if (body !== undefined) {
    h["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}/api/v1${path}`, { method, headers: h, body: payload });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json, headers: res.headers };
}
async function rest(method, table, { query = "", body, prefer } = {}) {
  const res = await fetch(`${SUPA}/rest/v1/${table}${query}`, {
    method,
    headers: {
      apikey: SERVICE,
      authorization: `Bearer ${SERVICE}`,
      "content-type": "application/json",
      ...(prefer ? { prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${table}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
async function signIn(email) {
  const res = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json" },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  const j = await res.json();
  if (!j.access_token)
    throw new Error(`sign-in failed for ${email}: ${JSON.stringify(j).slice(0, 120)}`);
  return { token: j.access_token, userId: j.user.id };
}
function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}
/** A locally-signed token for a user (local JWT secret only). */
function mintToken(userId, email) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url({ alg: "HS256", typ: "JWT" });
  const body = b64url({
    sub: userId,
    email,
    role: "authenticated",
    aud: "authenticated",
    iat: now,
    exp: now + 600,
  });
  const sig = createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
// 1×1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
async function upload(eventId, token, bytes = PNG, name = "proof.png", type = "image/png") {
  const fd = new FormData();
  fd.set("file", new Blob([bytes], { type }), name);
  const res = await fetch(`${BASE}/api/v1/events/${eventId}/uploads`, {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: fd,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

// ── Fixtures ────────────────────────────────────────────────────────────────────
const title = (t) => encodeURIComponent(t);
async function eventByTitle(t) {
  const [e] = await rest("GET", "events", {
    query: `?title=eq.${title(t)}&select=id,organizer_id`,
  });
  if (!e) throw new Error(`seeded event missing: ${t} (run npm run seed:local)`);
  return e;
}
async function setForm(eventId, fields) {
  // Local fixture events only: replace the whole form (keys are unique per event).
  await rest("DELETE", "event_form_fields", { query: `?event_id=eq.${eventId}` });
  await rest("POST", "event_form_fields", {
    body: fields.map((f, i) => ({ event_id: eventId, order_index: i, options: [], ...f })),
  });
}
const BASIC_FORM = [
  {
    key: "name",
    label: "Full name",
    type: "text",
    required: true,
    is_system: true,
    scope: "per_member",
  },
  {
    key: "email",
    label: "Email",
    type: "email",
    required: true,
    is_system: true,
    scope: "per_member",
  },
  {
    key: "phone",
    label: "Phone",
    type: "phone",
    required: false,
    is_system: true,
    scope: "per_member",
  },
  {
    key: "company",
    label: "Company",
    type: "text",
    required: false,
    is_system: false,
    scope: "per_member",
  },
];

async function main() {
  console.log(`Mobile API v1 e2e → ${BASE} (Supabase ${SUPA})\n`);

  const FREE = await eventByTitle("Lahore Meetup Co Showcase");
  const FREE_B = await eventByTitle("Faculty Open House");
  const PRIVATE = await eventByTitle("Ushers Orientation");
  const PAID = await eventByTitle("Blood Drive Volunteer Day");
  const HACK = await eventByTitle("Demo Spring Hackathon");
  const LEGACY = await eventByTitle("Business Career Fair");
  await setForm(FREE.id, BASIC_FORM);
  await setForm(FREE_B.id, BASIC_FORM);
  await setForm(PRIVATE.id, BASIC_FORM);
  const CODE = "AVO-E2E-" + randomUUID().slice(0, 6).toUpperCase();
  // A private event = visibility "private" + an access code (a code on a public event
  // only unlocks tiers on hybrid events). Codes are stored as a keyed hash
  // (src/lib/eventAccessCode.ts); the plain column stays empty.
  await rest("PATCH", "events", {
    query: `?id=eq.${PRIVATE.id}`,
    body: { access_code: null, access_code_hash: hashCode(CODE), visibility: "private" },
  });
  // A row saved before hashing (plain code only) must keep working.
  const LEGACY_CODE = "LEGACY-" + randomUUID().slice(0, 6).toUpperCase();
  await rest("PATCH", "events", {
    query: `?id=eq.${LEGACY.id}`,
    body: { access_code: LEGACY_CODE, access_code_hash: null, visibility: "private" },
  });
  // The public directory hides demo events (seeded ones are demo): list the fixtures.
  for (const ev of [FREE, FREE_B, PAID]) {
    await rest("PATCH", "events", { query: `?id=eq.${ev.id}`, body: { is_demo: false } });
  }

  const a1 = await signIn("attendee1@avoeline.demo");
  const a2 = await signIn("attendee2@avoeline.demo");
  const orgRows = await rest("GET", "users", { query: `?id=eq.${FREE.organizer_id}&select=email` });
  const org = await signIn(orgRows[0].email);

  // Clean previous runs: this test's registrations on its fixture events.
  for (const ev of [FREE, FREE_B, PRIVATE, PAID]) {
    await rest("DELETE", "registrations", {
      query: `?event_id=eq.${ev.id}&attendee_email=in.(attendee1@avoeline.demo,attendee2@avoeline.demo)`,
    });
  }

  console.log("Basics");
  await check("GET /version is public", async () => {
    const r = await api("GET", "/version");
    expect(r.status === 200 && r.json?.data?.api === "v1", `got ${r.status}`);
  });
  await check("protected route without token → 401", async () => {
    const r = await api("GET", "/me");
    expect(r.status === 401 && r.json?.error?.code === "UNAUTHORIZED", `got ${r.status}`);
  });
  await check("garbage / forged token → 401 (public and private routes)", async () => {
    const forged = mintToken(a1.userId, "attendee1@avoeline.demo").slice(0, -3) + "abc";
    for (const path of ["/me", "/public/events"]) {
      const r = await api("GET", path, { token: "not-a-jwt" });
      expect(r.status === 401, `${path} garbage: ${r.status}`);
      const f = await api("GET", path, { token: forged });
      expect(f.status === 401, `${path} forged: ${f.status}`);
    }
  });
  await check("GET /me returns the signed-in attendee", async () => {
    const r = await api("GET", "/me", { token: a1.token });
    expect(
      r.status === 200 && r.json.data.email === "attendee1@avoeline.demo",
      JSON.stringify(r.json),
    );
  });

  console.log("Discovery");
  await check("GET /public/events (signed out) lists events, no secrets", async () => {
    const r = await api("GET", "/public/events?limit=50");
    expect(r.status === 200, `status ${r.status}`);
    expect(Array.isArray(r.json.data.events) && r.json.data.events.length > 0, "no events");
    const s = JSON.stringify(r.json);
    expect(!s.includes(CODE) && !/access_?code|meeting_?password/i.test(s), "secret leaked");
    expect(
      r.json.data.events.every((e) => e.webUrl?.startsWith("http")),
      "webUrl missing",
    );
  });
  await check("search / filters / paging / hostile q", async () => {
    const q = await api("GET", "/public/events?q=Lahore");
    expect(
      q.json.data.events.some((e) => e.id === FREE.id),
      "search miss",
    );
    const p = await api("GET", "/public/events?limit=1&offset=0&when=all");
    expect(p.json.data.events.length === 1 && p.json.data.nextOffset === 1, "paging");
    const bad = await api(
      "GET",
      `/public/events?q=${encodeURIComponent("%') or 1=1;--")}&limit=9999`,
    );
    expect(bad.status === 200 && bad.json.data.events.length <= 50, "hostile query");
  });
  await check(
    "GET /public/events/{id}: open event detail with form + registration state",
    async () => {
      const r = await api("GET", `/public/events/${FREE.id}`);
      expect(
        r.status === 200 && r.json.data.access === "open",
        JSON.stringify(r.json).slice(0, 200),
      );
      const ev = r.json.data.event;
      expect(
        ev.formFields.some((f) => f.key === "email"),
        "form fields missing",
      );
      expect(typeof ev.registration.state === "string", "no registration state");
      expect(!("registerState" in ev) && !("sharePath" in ev), "deprecated keys present");
    },
  );
  await check("unknown / malformed event id → 404", async () => {
    expect((await api("GET", `/public/events/${randomUUID()}`)).status === 404, "random uuid");
    expect((await api("GET", "/public/events/not-an-id")).status === 404, "bad id");
  });
  await check("legacy plain-code event still gates and opens with its code", async () => {
    const none = await api("GET", `/public/events/${LEGACY.id}`);
    expect(none.json.data.access === "gated", "no code should gate");
    const wrong = await api("GET", `/public/events/${LEGACY.id}?code=WRONG`);
    expect(wrong.json.data.access === "gated", "wrong code should gate");
    const right = await api("GET", `/public/events/${LEGACY.id}?code=${LEGACY_CODE}`);
    expect(right.json.data.access === "open", "right code should open");
  });
  await check("hashed code is case-sensitive and trimmed like before", async () => {
    const lower = await api("GET", `/public/events/${PRIVATE.id}?code=${CODE.toLowerCase()}`);
    expect(lower.json.data.access === "gated", "lower-case code should not open");
    const spaced = await api(
      "GET",
      `/public/events/${PRIVATE.id}?code=${encodeURIComponent("  " + CODE + " ")}`,
    );
    expect(spaced.json.data.access === "open", "surrounding spaces should be ignored");
  });
  await check("private event: gated without code, wrong code, open with right code", async () => {
    const none = await api("GET", `/public/events/${PRIVATE.id}`);
    expect(none.json.data.access === "gated", "no code should gate");
    expect(!JSON.stringify(none.json).includes(CODE), "code leaked");
    const wrong = await api("GET", `/public/events/${PRIVATE.id}?code=WRONG`);
    expect(wrong.json.data.access === "gated", "wrong code should gate");
    const right = await api("GET", `/public/events/${PRIVATE.id}?code=${CODE}`);
    expect(right.json.data.access === "open", "right code should open");
  });

  console.log("Registration");
  const regBody = { answers: { name: "Attendee One", company: "Aroxes" }, acceptTerms: true };
  await check("register without token → 401", async () => {
    expect(
      (await api("POST", `/events/${FREE.id}/registrations`, { body: regBody })).status === 401,
      "",
    );
  });
  await check("register without accepting terms → 400", async () => {
    const r = await api("POST", `/events/${FREE.id}/registrations`, {
      token: a2.token,
      body: { answers: regBody.answers },
    });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("client-sent price/status/email fields are rejected → 400", async () => {
    for (const extra of [{ price: 0 }, { status: "confirmed" }, { amountPaid: 0 }]) {
      const r = await api("POST", `/events/${FREE.id}/registrations`, {
        token: a2.token,
        body: { ...regBody, ...extra },
      });
      expect(r.status === 400, `${JSON.stringify(extra)} → ${r.status}`);
    }
  });
  await check("non-JSON body → 400", async () => {
    const r = await api("POST", `/events/${FREE.id}/registrations`, {
      token: a1.token,
      raw: "not json",
      headers: { "content-type": "application/json" },
    });
    expect(r.status === 400, `got ${r.status}`);
  });
  let reg1;
  await check("free event: registers the account's own email, ticket ready", async () => {
    const r = await api("POST", `/events/${FREE.id}/registrations`, {
      token: a1.token,
      body: { ...regBody, answers: { ...regBody.answers, email: "victim@example.com" } },
    });
    expect(r.status === 200, `got ${r.status} ${JSON.stringify(r.json)}`);
    reg1 = r.json.data;
    expect(reg1.stage === "ticket_ready" && reg1.alreadyRegistered === false, JSON.stringify(reg1));
    const [row] = await rest("GET", "registrations", {
      query: `?id=eq.${reg1.registrationId}&select=attendee_email,user_id,attendee_name`,
    });
    expect(row.attendee_email === "attendee1@avoeline.demo", `email was ${row.attendee_email}`);
    expect(row.user_id === a1.userId, "not linked to the account");
  });
  await check("retry is idempotent → same registration, alreadyRegistered", async () => {
    const r = await api("POST", `/events/${FREE.id}/registrations`, {
      token: a1.token,
      body: regBody,
    });
    expect(r.status === 200 && r.json.data.alreadyRegistered === true, JSON.stringify(r.json));
    expect(r.json.data.registrationId === reg1.registrationId, "different registration");
  });
  await check("private event: register needs the code", async () => {
    const no = await api("POST", `/events/${PRIVATE.id}/registrations`, {
      token: a1.token,
      body: regBody,
    });
    expect(
      no.status === 422 && no.json.error.code === "NEEDS_CODE",
      `${no.status} ${JSON.stringify(no.json)}`,
    );
    const bad = await api("POST", `/events/${PRIVATE.id}/registrations`, {
      token: a1.token,
      body: { ...regBody, accessCode: "WRONG" },
    });
    expect(bad.status === 422 && bad.json.error.code === "BAD_CODE", `${bad.status}`);
    const ok = await api("POST", `/events/${PRIVATE.id}/registrations`, {
      token: a1.token,
      body: { ...regBody, accessCode: CODE },
    });
    expect(ok.status === 200, `${ok.status} ${JSON.stringify(ok.json)}`);
  });
  await check("hackathon competitions are web-only → 422 WEB_ONLY", async () => {
    const r = await api("POST", `/events/${HACK.id}/registrations`, {
      token: a2.token,
      body: regBody,
    });
    expect(
      r.status === 422 && r.json.error.code === "WEB_ONLY",
      `${r.status} ${JSON.stringify(r.json)}`,
    );
  });
  await check("unknown event → 404", async () => {
    const r = await api("POST", `/events/${randomUUID()}/registrations`, {
      token: a2.token,
      body: regBody,
    });
    expect(r.status === 404, `got ${r.status}`);
  });
  await check("unconfirmed email can't register → 403 EMAIL_UNCONFIRMED", async () => {
    const email = `unconfirmed-${randomUUID().slice(0, 8)}@example.com`;
    const res = await fetch(`${SUPA}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: SERVICE,
        authorization: `Bearer ${SERVICE}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email, password: randomUUID(), email_confirm: false }),
    });
    const u = await res.json();
    expect(u.id, `could not create user: ${JSON.stringify(u).slice(0, 120)}`);
    const r = await api("POST", `/events/${FREE.id}/registrations`, {
      token: mintToken(u.id, email),
      body: regBody,
    });
    await fetch(`${SUPA}/auth/v1/admin/users/${u.id}`, {
      method: "DELETE",
      headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
    });
    expect(
      r.status === 403 && r.json?.error?.code === "EMAIL_UNCONFIRMED",
      `${r.status} ${JSON.stringify(r.json)}`,
    );
  });

  console.log("Tickets");
  await check("/me/tickets: ready ticket has a QR token", async () => {
    const r = await api("GET", "/me/tickets", { token: a1.token });
    const t = r.json.data.tickets.find((x) => x.registrationId === reg1.registrationId);
    expect(
      t && t.stage === "ticket_ready" && typeof t.qrToken === "string" && t.qrToken.length > 20,
      JSON.stringify(t),
    );
  });
  await check("another user's tickets are not visible", async () => {
    const r = await api("GET", "/me/tickets", { token: a2.token });
    expect(!r.json.data.tickets.some((x) => x.registrationId === reg1.registrationId), "leak");
  });

  console.log("Uploads + payment proof");
  // A pending paid registration for attendee2 (what a paid sign-up looks like).
  const paidRegId = randomUUID();
  await rest("POST", "registrations", {
    body: {
      id: paidRegId,
      event_id: PAID.id,
      user_id: a2.userId,
      attendee_name: "Attendee Two",
      attendee_email: "attendee2@avoeline.demo",
      status: "pending_approval",
      payment_status: "pending",
      final_price: 500,
      short_code: "AVO-" + randomUUID().slice(0, 6).toUpperCase(),
      organizer_id: PAID.organizer_id,
    },
  });
  await check("awaiting-payment ticket has no QR token", async () => {
    const r = await api("GET", "/me/tickets", { token: a2.token });
    const t = r.json.data.tickets.find((x) => x.registrationId === paidRegId);
    expect(
      t && t.stage === "awaiting_payment" && t.qrToken === null && t.amountDue === 500,
      JSON.stringify(t),
    );
  });
  await check("upload without token → 401; not a file → 400; wrong type → 400", async () => {
    expect((await upload(PAID.id, null)).status === 401, "no token");
    const nf = await api("POST", `/events/${PAID.id}/uploads`, { token: a2.token, body: { x: 1 } });
    expect(nf.status === 400, `json body → ${nf.status}`);
    const txt = await upload(PAID.id, a2.token, Buffer.from("hello"), "note.txt", "text/plain");
    expect(txt.status === 400, `text file → ${txt.status}`);
    const fake = await upload(
      PAID.id,
      a2.token,
      Buffer.from("MZ\x90\x00 not really a png"),
      "x.png",
      "image/png",
    );
    expect(fake.status === 400, `spoofed png → ${fake.status}`);
  });
  await check("oversized upload → 413", async () => {
    const big = await upload(
      PAID.id,
      a2.token,
      Buffer.alloc(6.5 * 1024 * 1024, 1),
      "big.png",
      "image/png",
    );
    expect(big.status === 413, `got ${big.status}`);
  });
  let ref2;
  await check("valid PNG upload → file ref", async () => {
    const r = await upload(PAID.id, a2.token);
    expect(
      r.status === 200 && /^file:[0-9a-f-]{36}$/.test(r.json?.data?.fileRef),
      `${r.status} ${JSON.stringify(r.json)}`,
    );
    ref2 = r.json.data.fileRef;
  });
  await check("someone else can't attach proof to my registration → 404", async () => {
    const own = await upload(PAID.id, a1.token);
    const r = await api("POST", `/registrations/${paidRegId}/payment-proof`, {
      token: a1.token,
      body: { fileRef: own.json.data.fileRef },
    });
    expect(r.status === 404, `got ${r.status}`);
  });
  await check("I can't attach another user's file → 422", async () => {
    const other = await upload(PAID.id, a1.token);
    const r = await api("POST", `/registrations/${paidRegId}/payment-proof`, {
      token: a2.token,
      body: { fileRef: other.json.data.fileRef },
    });
    expect(r.status === 422, `got ${r.status}`);
  });
  await check("bad file ref format → 400", async () => {
    const r = await api("POST", `/registrations/${paidRegId}/payment-proof`, {
      token: a2.token,
      body: { fileRef: "registration/x/../../etc" },
    });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("owner attaches own proof → 200; ticket shows proof sent, still no QR", async () => {
    const r = await api("POST", `/registrations/${paidRegId}/payment-proof`, {
      token: a2.token,
      body: { fileRef: ref2 },
    });
    expect(
      r.status === 200 && r.json.data.paymentProofSent === true,
      `${r.status} ${JSON.stringify(r.json)}`,
    );
    const t = (await api("GET", "/me/tickets", { token: a2.token })).json.data.tickets.find(
      (x) => x.registrationId === paidRegId,
    );
    expect(t.paymentProofSent === true && t.qrToken === null, JSON.stringify(t));
  });
  await check("proof on a registration that isn't awaiting payment → 422", async () => {
    const own = await upload(FREE.id, a1.token);
    const r = await api("POST", `/registrations/${reg1.registrationId}/payment-proof`, {
      token: a1.token,
      body: { fileRef: own.json.data.fileRef },
    });
    expect(r.status === 422, `got ${r.status}`);
  });
  await check("registering with someone else's upload → 422", async () => {
    const theirs = await upload(FREE_B.id, a2.token);
    const r = await api("POST", `/events/${FREE_B.id}/registrations`, {
      token: a1.token,
      body: { ...regBody, paymentProof: theirs.json.data.fileRef },
    });
    expect(r.status === 422, `${r.status} ${JSON.stringify(r.json)}`);
  });

  console.log("Check-in (organizer)");
  await check("organizer sees their event with check-in rights", async () => {
    const r = await api("GET", "/events", { token: org.token });
    const ev = r.json.data.events.find((e) => e.id === FREE.id);
    expect(ev && ev.canCheckIn === true, JSON.stringify(r.json).slice(0, 200));
  });
  await check("attendee can't use the scanner → 403", async () => {
    const r = await api("POST", `/events/${FREE.id}/checkins`, {
      token: a1.token,
      body: { code: "AVO-XXXXXX" },
    });
    expect(r.status === 403, `got ${r.status}`);
  });
  await check(
    "scan → checked_in, rescan → already_checked_in, ticket shows checked in",
    async () => {
      const t = (await api("GET", "/me/tickets", { token: a1.token })).json.data.tickets.find(
        (x) => x.registrationId === reg1.registrationId,
      );
      const first = await api("POST", `/events/${FREE.id}/checkins`, {
        token: org.token,
        body: { code: t.qrToken },
      });
      expect(
        first.status === 200 && first.json.data.status === "checked_in",
        JSON.stringify(first.json),
      );
      const again = await api("POST", `/events/${FREE.id}/checkins`, {
        token: org.token,
        body: { code: t.qrToken },
      });
      expect(again.json.data.status === "already_checked_in", JSON.stringify(again.json));
      const after = (await api("GET", "/me/tickets", { token: a1.token })).json.data.tickets.find(
        (x) => x.registrationId === reg1.registrationId,
      );
      expect(after.stage === "checked_in", after.stage);
    },
  );
  await check("a ticket for another event is refused → 404", async () => {
    const t = (await api("GET", "/me/tickets", { token: a1.token })).json.data.tickets.find(
      (x) => x.event.id === PRIVATE.id,
    );
    const r = await api("POST", `/events/${FREE.id}/checkins`, {
      token: org.token,
      body: { code: t.qrToken },
    });
    expect(r.status === 404, `got ${r.status}`);
  });

  console.log("Certificates");
  await check("/me/certificates returns a list", async () => {
    const r = await api("GET", "/me/certificates", { token: a1.token });
    expect(r.status === 200 && Array.isArray(r.json.data.certificates), `${r.status}`);
  });

  console.log("Account deletion (keeps organizers' records)");
  await check("organizer account can't be deleted from the app → 403 WEB_ONLY", async () => {
    const r = await api("DELETE", "/me", { token: org.token, body: { confirm: orgRows[0].email } });
    expect(
      r.status === 403 && r.json.error.code === "WEB_ONLY",
      `${r.status} ${JSON.stringify(r.json)}`,
    );
  });
  await check("clients can't call the delete function directly", async () => {
    for (const key of [ANON, a1.token]) {
      const res = await fetch(`${SUPA}/rest/v1/rpc/attendee_self_delete`, {
        method: "POST",
        headers: {
          apikey: ANON,
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ target: a2.userId }),
      });
      expect(!res.ok, `rpc allowed (${res.status})`);
    }
  });
  await check("attendee deletes account: registration + payment stay, login is gone", async () => {
    const email = `delete-me-${randomUUID().slice(0, 8)}@example.com`;
    const password = randomUUID();
    const created = await fetch(`${SUPA}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: SERVICE,
        authorization: `Bearer ${SERVICE}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: "Delete Me" },
      }),
    }).then((r) => r.json());
    expect(created.id, "user not created");
    const tok = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: ANON, "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    }).then((r) => r.json());
    const token = tok.access_token;
    const reg = await api("POST", `/events/${FREE_B.id}/registrations`, { token, body: regBody });
    expect(reg.status === 200, `register ${reg.status} ${JSON.stringify(reg.json)}`);
    const regId = reg.json.data.registrationId;
    await rest("POST", "payments", {
      body: {
        payer_id: created.id,
        receiver_id: FREE_B.organizer_id,
        purpose: "event_registration",
        reference_type: "registration",
        reference_id: regId,
        total_amount: 100,
        currency: "PKR",
        status: "verified",
      },
    });

    const noConfirm = await api("DELETE", "/me", { token, body: {} });
    expect(
      noConfirm.status === 400 && noConfirm.json.error.code === "CONFIRM",
      `no confirm ${noConfirm.status}`,
    );
    const wrong = await api("DELETE", "/me", { token, body: { confirm: "someone@else.com" } });
    expect(wrong.status === 400, `wrong email ${wrong.status}`);
    const ok = await api("DELETE", "/me", { token, body: { confirm: email.toUpperCase() } });
    expect(
      ok.status === 200 && ok.json.data.deleted === true,
      `delete ${ok.status} ${JSON.stringify(ok.json)}`,
    );

    const [row] = await rest("GET", "registrations", {
      query: `?id=eq.${regId}&select=id,user_id,attendee_email,attendee_name`,
    });
    expect(
      row && row.user_id === null && row.attendee_email === email,
      `registration: ${JSON.stringify(row)}`,
    );
    const pays = await rest("GET", "payments", {
      query: `?reference_id=eq.${regId}&select=payer_id`,
    });
    expect(pays.length === 1 && pays[0].payer_id === null, `payment: ${JSON.stringify(pays)}`);
    const users = await rest("GET", "users", { query: `?id=eq.${created.id}&select=id` });
    expect(users.length === 0, "profile still there");
    const relogin = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: ANON, "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(!relogin.ok, "can still sign in");
    const me = await api("GET", "/me", { token });
    expect(me.status === 401 || me.status === 403, `old token still works (${me.status})`);
  });

  console.log("Abuse limits");
  await check("registration attempts are rate limited per account (429 RATE_LIMITED)", async () => {
    let limited = null;
    for (let i = 0; i < 14 && !limited; i++) {
      const r = await api("POST", `/events/${randomUUID()}/registrations`, {
        token: org.token,
        body: regBody,
      });
      if (r.status === 429) limited = r;
    }
    expect(limited, "never limited");
    expect(limited.json.error.code === "RATE_LIMITED", JSON.stringify(limited.json));
  });

  console.log("Database exposure (direct REST with the public key)");
  await check("anon can't read events.access_code / meeting_password", async () => {
    for (const col of [
      "access_code",
      "access_code_hash",
      "access_code_enc",
      "meeting_password",
      "payment_instructions",
      "revenue",
    ]) {
      const res = await fetch(`${SUPA}/rest/v1/events?select=${col}&limit=1`, {
        headers: { apikey: ANON, authorization: `Bearer ${ANON}` },
      });
      expect(!res.ok, `${col} readable (${res.status})`);
    }
    const ok = await fetch(`${SUPA}/rest/v1/events?select=id,title&limit=1`, {
      headers: { apikey: ANON, authorization: `Bearer ${ANON}` },
    });
    expect(ok.ok, `display columns blocked (${ok.status})`);
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    for (const f of failures) console.log(`  ✗ ${f}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
