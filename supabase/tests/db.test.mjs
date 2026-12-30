/**
 * Database tests on PGlite (real Postgres in WASM — no Docker). `npm run test:db`.
 *
 *  1. Every migration applies on a fresh database (what `db:local:reset` does).
 *  2. The replayed schema matches the production column snapshot
 *     (docs/schema-inventory/columns.json) — no drift created outside migrations.
 *  3. Access rules: RLS on every public table; anon/authenticated cannot write anything;
 *     SECURITY DEFINER functions executable by anon only from an allow-list.
 *  4. Role matrix: temporary users for every role (platform admin, two organizers,
 *     department admin, club president, club member, attendee, vendor, outsider, anon)
 *     read through the real policies — tenant isolation holds and every escalation /
 *     rule-bypass write is refused.
 */
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { applyAll, freshDb } from "./lib/pglite.mjs";

let db;
let replay;
const q = async (sql, params) => (await db.query(sql, params)).rows;

before(async () => {
  db = await freshDb();
  replay = await applyAll(db, { keepGoing: true, log: () => {} });
});

describe("migrations", () => {
  it("all apply on a fresh database", () => {
    assert.deepEqual(
      replay.failures.map((f) => `${f.file}: ${f.message}`),
      [],
    );
  });

  it("schema matches the production column snapshot (types, nullability)", async () => {
    const raw = JSON.parse(fs.readFileSync("docs/schema-inventory/columns.json", "utf8")).result;
    const prod = JSON.parse(raw.slice(raw.indexOf("[{"), raw.lastIndexOf("}]") + 2));
    const local = await q(
      `select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema = 'public'`,
    );
    const L = new Map(local.map((r) => [`${r.table_name}.${r.column_name}`, r]));
    const tables = new Set(local.map((r) => r.table_name));
    // Dropped by schema-opt steps 7/8 in the migration history; production still had them
    // on the snapshot date — see docs/qa/2026-12-09-qa-report.md (owner to confirm/drop).
    const KNOWN_LEGACY = new Set([
      "badge_meetup_attendees",
      "hackathon_mentor_slots",
      "hackathon_team_phases",
      "solo_participants",
      // Dropped by 20261212150000_db_audit_cleanup (empty, unused; removed features).
      "hackathon_announcements",
      "hackathon_mentors",
      "hackathon_scores",
      "hackathon_submissions",
      "organizer_email_connections",
    ]);
    const problems = [];
    for (const p of prod) {
      if (KNOWN_LEGACY.has(p.table_name)) continue;
      if (!tables.has(p.table_name)) {
        problems.push(`table missing: ${p.table_name}`);
        continue;
      }
      const l = L.get(`${p.table_name}.${p.column_name}`);
      if (!l) problems.push(`column missing: ${p.table_name}.${p.column_name}`);
      else if (l.data_type !== p.data_type)
        problems.push(`type: ${p.table_name}.${p.column_name} ${l.data_type} ≠ ${p.data_type}`);
      else if (l.is_nullable !== p.is_nullable)
        problems.push(`nullable: ${p.table_name}.${p.column_name}`);
    }
    assert.deepEqual([...new Set(problems)], []);
  });
});

describe("access rules", () => {
  it("row level security is on for every public table", async () => {
    const off =
      await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity order by 1`);
    assert.deepEqual(
      off.map((r) => r.relname),
      [],
    );
  });

  it("anon and authenticated cannot write any public table", async () => {
    const writable =
      await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and (
        has_table_privilege('authenticated', c.oid, 'INSERT') or has_table_privilege('authenticated', c.oid, 'UPDATE')
        or has_table_privilege('authenticated', c.oid, 'DELETE') or has_table_privilege('anon', c.oid, 'INSERT')
        or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE'))`);
    assert.deepEqual(
      writable.map((r) => r.relname),
      [],
    );
    const policies =
      await q(`select tablename || '.' || policyname p from pg_policies where schemaname = 'public'
      and cmd <> 'SELECT' and roles && array['public','anon','authenticated']::name[]`);
    assert.deepEqual(
      policies.map((r) => r.p),
      [],
    );
  });

  it("only allow-listed SECURITY DEFINER functions are executable by anon", async () => {
    const ALLOW = new Set(["get_public_stats", "is_platform_admin", "user_org_ids"]);
    const rows =
      await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`);
    assert.deepEqual(
      rows.map((r) => r.proname).filter((n) => !ALLOW.has(n)),
      [],
    );
  });

  it("no policy condition compares a column with itself", async () => {
    const rows =
      await q(`select tablename || '.' || policyname p, coalesce(qual, '') || ' ' || coalesce(with_check, '') c
      from pg_policies where schemaname = 'public'`);
    const bad = rows.filter((r) => /\b(\w+)\.(\w+) = \1\.\2\b/.test(r.c)).map((r) => r.p);
    assert.deepEqual(bad, []);
  });
});

describe("code ↔ schema", () => {
  it("every column named in literal select / insert / update / upsert calls exists", async () => {
    const { codeColumnRefs } = await import("./lib/codeColumns.mjs");
    const rows = await q(
      `select table_name, column_name from information_schema.columns where table_schema = 'public'`,
    );
    const cols = new Map();
    for (const r of rows) {
      if (!cols.has(r.table_name)) cols.set(r.table_name, new Set());
      cols.get(r.table_name).add(r.column_name);
    }
    const missing = codeColumnRefs(process.cwd())
      .filter((r) => cols.has(r.table) && !cols.get(r.table).has(r.column))
      .map((r) => `${r.file}:${r.line} ${r.op} ${r.table}.${r.column}`);
    assert.deepEqual([...new Set(missing)], []);
  });
});

describe("performance (Supabase linter checks)", () => {
  // Audit "who did it" columns are never filtered on; removed features are not indexed.
  const AUDIT =
    /^(created_by|requested_by|granted_by|set_by|decided_by|reviewed_by|invited_by|installed_by|published_by|uploaded_by|updated_by|changed_by|provisioned_by|actor_id|actor_user_id|assigned_to)$/;
  const REMOVED = new Set(["hackathon_mentors", "hackathon_announcements"]);

  it("every query-path foreign key has an index", async () => {
    const rows = await q(`
      with fk as (
        select c.conrelid, c.conkey, cl.relname tbl,
               (select array_agg(a.attname order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord)
                  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) cols
          from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
         where c.contype = 'f' and n.nspname = 'public')
      select tbl, cols from fk where not exists (
        select 1 from pg_index i where i.indrelid = fk.conrelid
           and (i.indkey::int2[])[0:array_length(fk.conkey,1)-1] = fk.conkey::int2[])`);
    const missing = rows
      .filter((r) => !(r.cols.length === 1 && AUDIT.test(r.cols[0])) && !REMOVED.has(r.tbl))
      .map((r) => `${r.tbl}(${r.cols.join(",")})`);
    assert.deepEqual(missing, []);
  });

  it("no duplicate indexes", async () => {
    const rows = await q(`
      select t.relname tbl from pg_index i join pg_class t on t.oid = i.indrelid
        join pg_namespace n on n.oid = t.relnamespace where n.nspname = 'public'
       group by t.relname, i.indkey::text, coalesce(pg_get_expr(i.indexprs, i.indrelid), ''),
                coalesce(pg_get_expr(i.indpred, i.indrelid), '')
      having count(*) > 1`);
    assert.deepEqual(
      rows.map((r) => r.tbl),
      [],
    );
  });

  it("policies evaluate auth.uid() once per statement, one permissive policy per role/action", async () => {
    const perRow =
      await q(`select tablename || '.' || policyname p from pg_policies where schemaname = 'public'
       and (coalesce(qual,'') || coalesce(with_check,'')) ~ 'auth\\.uid\\(\\)'
       and not (coalesce(qual,'') || coalesce(with_check,'')) ~ 'SELECT auth\\.uid\\(\\) AS uid'`);
    assert.deepEqual(
      perRow.map((r) => r.p),
      [],
    );
    const multi =
      await q(`select tablename || ' ' || cmd || ' ' || r k from pg_policies, unnest(roles) r
       where schemaname='public' and permissive = 'PERMISSIVE' group by tablename, cmd, r having count(*) > 1`);
    assert.deepEqual(
      multi.map((r) => r.k),
      [],
    );
  });
});

describe("role matrix (temporary users)", () => {
  const U = {};
  let ev;
  let reg;
  let club;

  const cols = (t) =>
    q(
      `select column_name, is_nullable, column_default, data_type from information_schema.columns
       where table_schema='public' and table_name=$1`,
      [t],
    );
  async function ins(table, values) {
    const row = { ...values };
    for (const c of await cols(table)) {
      if (c.column_name in row || c.is_nullable === "YES" || c.column_default) continue;
      row[c.column_name] =
        c.data_type === "uuid"
          ? crypto.randomUUID()
          : c.data_type.includes("timestamp")
            ? new Date().toISOString()
            : c.data_type === "boolean"
              ? false
              : c.data_type === "jsonb"
                ? {}
                : c.data_type === "ARRAY"
                  ? []
                  : /int|numeric|double/.test(c.data_type)
                    ? 0
                    : `${c.column_name}-${crypto.randomUUID().slice(0, 8)}`;
    }
    const keys = Object.keys(row);
    const sql = `insert into public.${table} (${keys.map((k) => `"${k}"`).join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning *`;
    return (
      await q(
        sql,
        keys.map((k) => row[k]),
      )
    )[0];
  }
  async function as(user, sql) {
    await db.exec("begin");
    try {
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify(user ? { sub: user, role: "authenticated" } : { role: "anon" }),
      ]);
      await db.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return { rows: (await db.query(sql)).rows };
    } catch (e) {
      return { error: e.message };
    } finally {
      await db.exec("rollback");
    }
  }
  const read = async (user, sql) => {
    const r = await as(user, sql);
    if (r.error && /permission denied for table/.test(r.error)) return []; // no access = sees nothing
    assert.equal(r.error, undefined, r.error);
    return r.rows;
  };
  const titles = (rows) => rows.map((r) => r.title).sort();

  before(async () => {
    for (const [k, type] of [
      ["admin", "platform_admin"],
      ["orgA", "organizer"],
      ["orgB", "organizer"],
      ["dept", "organizer"],
      ["president", "organizer"],
      ["clubMember", "attendee"],
      ["attendee", "attendee"],
      ["vendor", "vendor"],
      ["outsider", "attendee"],
    ]) {
      const id = crypto.randomUUID();
      await q(`insert into auth.users (id, email) values ($1, $2)`, [id, `${k}@qa.test`]);
      await q(
        `insert into public.users (id, email, user_type) values ($1,$2,$3)
               on conflict (id) do update set user_type = excluded.user_type`,
        [id, `${k}@qa.test`, type],
      );
      U[k] = id;
    }
    const dept = await ins("organizations", {
      name: "QA Dept",
      org_type: "department",
      owner_user_id: U.dept,
    });
    club = await ins("organizations", {
      name: "QA Club",
      org_type: "club",
      parent_org_id: dept.id,
      owner_user_id: U.president,
    });
    await ins("org_memberships", { user_id: U.dept, org_id: dept.id, role: "department_admin" });
    await ins("org_memberships", { user_id: U.president, org_id: club.id, role: "president" });
    await ins("org_memberships", { user_id: U.clubMember, org_id: club.id, role: "member" });
    ev = {
      aDraft: await ins("events", {
        organizer_id: U.orgA,
        title: "A draft",
        status: "draft",
        visibility: "public",
      }),
      aPub: await ins("events", {
        organizer_id: U.orgA,
        title: "A public",
        status: "published",
        visibility: "public",
      }),
      aPriv: await ins("events", {
        organizer_id: U.orgA,
        title: "A private",
        status: "published",
        visibility: "private",
      }),
      bDraft: await ins("events", {
        organizer_id: U.orgB,
        title: "B draft",
        status: "draft",
        visibility: "public",
      }),
      club: await ins("events", {
        organizer_id: U.president,
        title: "Club event",
        status: "draft",
        org_id: club.id,
      }),
    };
    reg = await ins("registrations", {
      event_id: ev.aPub.id,
      user_id: U.attendee,
      attendee_email: "a@qa.test",
      attendee_name: "A",
    });
    await ins("registrations", {
      event_id: ev.bDraft.id,
      user_id: U.outsider,
      attendee_email: "o@qa.test",
      attendee_name: "O",
    });
    await ins("notifications", { user_id: U.attendee, title: "t", message: "m", type: "x" });
    await ins("bookings", { organizer_id: U.orgA, vendor_id: U.vendor, event_id: ev.aPub.id });
    await ins("feature_overrides", {
      organizer_id: U.orgA,
      module_key: "certificates",
      denied: true,
    });
  });

  it("events: anon sees only published public events", async () => {
    assert.deepEqual(titles(await read(null, "select title from events")), ["A public"]);
  });
  it("events: client roles can't read secret columns (access code, meeting password, money)", async () => {
    for (const user of [null, U.orgA, U.outsider]) {
      for (const col of [
        "access_code",
        "access_code_hash",
        "access_code_enc",
        "meeting_password",
        "meeting_link",
        "payment_instructions",
        "extra",
        "revenue",
        "budget_total",
        "pricing",
      ]) {
        const r = await as(user, `select ${col} from events`);
        assert.match(String(r.error), /permission denied/, `${user ?? "anon"} read ${col}`);
      }
      // Display columns still work.
      const ok = await as(user, "select id, title, city, start_date from events");
      assert.equal(ok.error, undefined, ok.error);
    }
  });
  it("events: organizers are isolated; owner sees all own", async () => {
    const b = titles(await read(U.orgB, "select title from events"));
    assert.ok(!b.includes("A draft") && !b.includes("A private") && b.includes("B draft"));
    const a = titles(await read(U.orgA, "select title from events"));
    assert.ok(["A draft", "A private", "A public"].every((t) => a.includes(t)));
  });
  it("events: platform admin sees everything", async () => {
    assert.equal((await read(U.admin, "select count(*)::int n from events"))[0].n, 5);
  });
  it("events: club member, president and department admin see the club event; outsider does not", async () => {
    for (const u of [U.clubMember, U.president, U.dept])
      assert.ok(titles(await read(u, "select title from events")).includes("Club event"));
    assert.ok(!titles(await read(U.outsider, "select title from events")).includes("Club event"));
  });
  it("registrations: attendee sees own, organizer sees own event's, others none", async () => {
    assert.deepEqual(
      (await read(U.attendee, "select id from registrations")).map((r) => r.id),
      [reg.id],
    );
    assert.deepEqual(
      (await read(U.orgA, "select id from registrations")).map((r) => r.id),
      [reg.id],
    );
    assert.ok((await read(U.orgB, "select id from registrations")).every((r) => r.id !== reg.id));
    assert.deepEqual(await read(null, "select id from registrations"), []);
    assert.deepEqual(await read(U.vendor, "select id from registrations"), []);
  });
  it("users / notifications / profiles: self only", async () => {
    assert.deepEqual(
      (await read(U.attendee, "select id from users")).map((r) => r.id),
      [U.attendee],
    );
    assert.deepEqual(await read(null, "select id from users"), []);
    assert.deepEqual(await read(U.outsider, "select id from notifications"), []);
    assert.deepEqual(await read(null, "select user_id from vendor_profiles"), []);
  });
  // Review/approval status is server-only: client roles cannot read organizer/vendor
  // profiles (not even their own). src/proxy.ts therefore reads them with the service role
  // — guarded by src/lib/__tests__/proxyAuthReads.guardrails.test.ts.
  it("organizer / vendor profiles are server-only (no client-role reads, own included)", async () => {
    await ins("organizer_profiles", { user_id: U.orgA, review_status: "approved" });
    await ins("vendor_profiles", { user_id: U.vendor, status: "approved" });
    assert.deepEqual(await read(U.orgA, "select review_status from organizer_profiles"), []);
    assert.deepEqual(await read(U.vendor, "select status from vendor_profiles"), []);
    assert.deepEqual(await read(null, "select status from vendor_profiles"), []);
  });
  it("event passes: one live pass per event; organizers see only their own (doc 30 §5)", async () => {
    const pass = await ins("event_passes", {
      organizer_id: U.orgA,
      event_id: ev.aPub.id,
      status: "active",
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 86400000).toISOString(),
    });
    // A second live (pending or active) pass on the same event is refused.
    await assert.rejects(
      ins("event_passes", {
        organizer_id: U.orgA,
        event_id: ev.aPub.id,
        status: "pending_payment",
      }),
    );
    const own = await read(U.orgA, "select id from event_passes");
    assert.deepEqual(
      own.map((r) => r.id),
      [pass.id],
    );
    assert.deepEqual(await read(U.orgB, "select id from event_passes"), []);
    assert.deepEqual(await read(null, "select id from event_passes"), []);
    // Organizers cannot write passes or top-ups themselves.
    const w = await as(U.orgA, `update event_passes set status = 'active' where id = '${pass.id}'`);
    assert.match(String(w.error), /permission denied|row-level security/);
  });

  it("F1: proof checksum is copied from the stored file; transaction ID normalized", async () => {
    const file = await ins("stored_files", {
      provider: "supabase",
      provider_file_id: "tenants/x/proof.png",
      name: "proof.png",
      checksum: "sha-f1",
      category: "payment_proof",
      organizer_id: U.orgA,
      event_id: ev.aPub.id,
    });
    const r = await ins("registrations", {
      event_id: ev.aPub.id,
      organizer_id: U.orgA,
      attendee_email: "f1@qa.test",
      attendee_name: "F1",
      short_code: "AVO-F1TEST",
      payment_proof_path: `file:${file.id}`,
      transaction_ref: "  txn 99 ab ",
    });
    const [row] = await q(
      "select proof_checksum, transaction_ref from registrations where id = $1",
      [r.id],
    );
    assert.equal(row.proof_checksum, "sha-f1");
    assert.equal(row.transaction_ref, "TXN99AB");
    // Clearing the proof clears the checksum; a non-file ref has none.
    await q("update registrations set payment_proof_path = 'legacy/path.png' where id = $1", [
      r.id,
    ]);
    const [after] = await q("select proof_checksum from registrations where id = $1", [r.id]);
    assert.equal(after.proof_checksum, null);
  });

  it("F2: a payment proof stops the seat timer", async () => {
    const due = new Date(Date.now() + 3600_000).toISOString();
    const r = await ins("registrations", {
      event_id: ev.aPub.id,
      organizer_id: U.orgA,
      attendee_email: "f2@qa.test",
      attendee_name: "F2",
      short_code: "AVO-F2TEST",
      status: "awaiting_payment",
      payment_due_at: due,
    });
    let [row] = await q("select payment_due_at from registrations where id = $1", [r.id]);
    assert.ok(row.payment_due_at, "timer set without a proof");
    await q(
      "update registrations set payment_proof_path = 'file:00000000-0000-4000-8000-000000000000' where id = $1",
      [r.id],
    );
    [row] = await q("select payment_due_at from registrations where id = $1", [r.id]);
    assert.equal(row.payment_due_at, null);
    // A registration created with a proof never gets a timer.
    const p = await ins("registrations", {
      event_id: ev.aPub.id,
      organizer_id: U.orgA,
      attendee_email: "f2b@qa.test",
      attendee_name: "F2b",
      short_code: "AVO-F2TES2",
      status: "awaiting_payment",
      payment_due_at: due,
      payment_proof_path: "legacy/proof.png",
    });
    [row] = await q("select payment_due_at from registrations where id = $1", [p.id]);
    assert.equal(row.payment_due_at, null);
  });

  it("F9: promote_next_waitlisted takes the oldest, sets status and claim deadline", async () => {
    const mk = (name, mins, price) =>
      ins("registrations", {
        event_id: ev.aPub.id,
        organizer_id: U.orgA,
        attendee_email: `${name}@qa.test`,
        attendee_name: name,
        short_code: `AVO-${name.toUpperCase()}`,
        status: "waitlisted",
        final_price: price,
        payment_status: price > 0 ? "pending" : "free",
        created_at: new Date(Date.now() - mins * 60_000).toISOString(),
      });
    const paid = await mk("f9paid", 30, 1500); // oldest
    const free = await mk("f9free", 20, 0);
    const [first] = await q("select * from promote_next_waitlisted($1, 24)", [ev.aPub.id]);
    assert.equal(first.id, paid.id, "oldest first");
    assert.equal(first.owes, true);
    assert.ok(first.payment_due_at, "owes money: claim is the payment deadline");
    assert.equal(first.claim_due_at, null);
    const [second] = await q("select * from promote_next_waitlisted($1, 24)", [ev.aPub.id]);
    assert.equal(second.id, free.id, "a second call never returns the same person");
    assert.equal(second.owes, false);
    assert.ok(second.claim_due_at, "free: must keep the seat");
    const rows = await q("select id, status from registrations where id = any($1)", [
      [paid.id, free.id],
    ]);
    const by = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    assert.equal(by[paid.id], "pending_approval");
    assert.equal(by[free.id], "registered");
    const hours = (new Date(second.claim_due_at) - Date.now()) / 3_600_000;
    assert.ok(hours > 23.9 && hours <= 24, `claim about 24h ahead, got ${hours}`);
    // Nobody left waiting on this event: nothing comes back.
    await q(
      "update registrations set status = 'cancelled' where event_id = $1 and status = 'waitlisted'",
      [ev.aPub.id],
    );
    assert.deepEqual(await q("select * from promote_next_waitlisted($1, 24)", [ev.aPub.id]), []);
    // Client roles cannot call it.
    const w = await as(U.orgA, `select * from promote_next_waitlisted('${ev.aPub.id}', 24)`);
    assert.match(String(w.error), /permission denied/);
  });

  it("F3: copy_event copies the ticked parts, never registrations, and is all-or-nothing", async () => {
    await ins("event_speakers", { event_id: ev.aPub.id, name: "Speaker F3" });
    await ins("ticket_tiers", { event_id: ev.aPub.id, name: "Tier F3", price: 500, seats_sold: 7 });
    const [{ copy_event: id }] = await q(
      "select copy_event($1, $2, 'F3 copy', 10, array['tickets','speakers'])",
      [ev.aPub.id, U.orgA],
    );
    const [copy] = await q(
      "select title, status, access_code_hash, slug from events where id = $1",
      [id],
    );
    assert.equal(copy.title, "F3 copy");
    assert.equal(copy.status, "draft");
    assert.equal(copy.access_code_hash, null);
    assert.ok(copy.slug, "a fresh readable URL");
    const [tier] = await q(
      "select seats_sold from ticket_tiers where event_id = $1 and name = 'Tier F3'",
      [id],
    );
    assert.equal(tier.seats_sold, 0, "sold seats start at 0");
    assert.equal((await q("select 1 from event_speakers where event_id = $1", [id])).length, 1);
    assert.equal((await q("select 1 from registrations where event_id = $1", [id])).length, 0);
    // Make the speakers step fail: nothing of the copy may remain.
    await q(
      "alter table event_speakers add constraint f3_block check (name <> 'Speaker F3') not valid",
    );
    await assert.rejects(
      q("select copy_event($1, $2, 'F3 broken copy', 0, array['tickets','speakers'])", [
        ev.aPub.id,
        U.orgA,
      ]),
    );
    await q("alter table event_speakers drop constraint f3_block");
    assert.deepEqual(await q("select id from events where title = 'F3 broken copy'"), []);
    // Client roles cannot call it.
    const w = await as(U.orgA, `select copy_event('${ev.aPub.id}', '${U.orgA}', 'x', 0, '{}')`);
    assert.match(String(w.error), /permission denied/);
  });

  it("Phase 6: new tables are server-only (no client-role reads or writes)", async () => {
    for (const t of [
      "sponsor_report_links",
      "tracking_links",
      "registration_changes",
      "checkin_logs",
      "handover_packs",
      "handover_downloads",
    ]) {
      for (const user of [null, U.orgA, U.admin]) {
        const r = await as(user, `select * from ${t}`);
        assert.ok(r.error || r.rows.length === 0, `${user ?? "anon"} read ${t}`);
      }
      const w = await as(U.orgA, `delete from ${t} where true`);
      assert.match(String(w.error), /permission denied|row-level security/, t);
    }
  });

  it("F6: track_link_click counts only real links; client roles cannot call it", async () => {
    await ins("tracking_links", { event_id: ev.aPub.id, code: "insta-story", label: "Instagram" });
    const click = async (code) =>
      (await q("select track_link_click($1, $2) as ok", [ev.aPub.id, code]))[0].ok;
    assert.equal(await click("insta-story"), true);
    assert.equal(await click("insta-story"), true);
    assert.equal(await click("nope"), false);
    const [{ clicks }] = await q("select clicks from tracking_links where code = 'insta-story'");
    assert.equal(clicks, 2);
    await assert.rejects(ins("tracking_links", { event_id: ev.aPub.id, code: "Bad Code!" }));
    const w = await as(U.orgA, `select track_link_click('${ev.aPub.id}', 'insta-story')`);
    assert.match(String(w.error), /permission denied/);
  });

  it("F7: transfer_registration makes a fresh ticket and cancels the old one", async () => {
    const old = await ins("registrations", {
      event_id: ev.aPub.id,
      organizer_id: U.orgA,
      user_id: U.attendee,
      attendee_email: "f7old@qa.test",
      attendee_name: "Old",
      short_code: "AVO-F7OLD1",
      status: "registered",
      custom_responses: { phone: "0300" },
    });
    const [{ transfer_registration: newId }] = await q(
      "select transfer_registration($1, 'New Person', 'f7new@qa.test', 'AVO-F7NEW1')",
      [old.id],
    );
    assert.notEqual(newId, old.id);
    const [n] = await q("select * from registrations where id = $1", [newId]);
    assert.equal(n.attendee_email, "f7new@qa.test");
    assert.equal(n.short_code, "AVO-F7NEW1");
    assert.equal(n.user_id, null);
    assert.deepEqual(n.custom_responses ?? {}, {});
    assert.equal(n.attendee_phone, null);
    assert.equal(n.extra?.transferredFrom, old.id);
    const [o] = await q("select status from registrations where id = $1", [old.id]);
    assert.equal(o.status, "cancelled");
    // The cancelled ticket cannot be passed on again; nor can a checked-in one.
    await assert.rejects(
      q("select transfer_registration($1, 'X', 'x@qa.test', 'AVO-F7X001')", [old.id]),
      /not transferable/,
    );
    await q("update registrations set checked_in = true where id = $1", [newId]);
    await assert.rejects(
      q("select transfer_registration($1, 'Y', 'y@qa.test', 'AVO-F7Y001')", [newId]),
      /not transferable/,
    );
    const w = await as(
      U.orgA,
      `select transfer_registration('${newId}', 'Z', 'z@qa.test', 'AVO-F7Z001')`,
    );
    assert.match(String(w.error), /permission denied/);
  });

  it("F11: one check-in per person per day", async () => {
    const r = await ins("registrations", {
      event_id: ev.aPub.id,
      attendee_email: "f11@qa.test",
      attendee_name: "F11",
      short_code: "AVO-F11AA1",
    });
    await ins("checkin_logs", { event_id: ev.aPub.id, registration_id: r.id, day: "2027-01-03" });
    await ins("checkin_logs", { event_id: ev.aPub.id, registration_id: r.id, day: "2027-01-04" });
    await assert.rejects(
      ins("checkin_logs", { event_id: ev.aPub.id, registration_id: r.id, day: "2027-01-04" }),
    );
  });

  it("page views: increment_event_views counts published events only; client roles refused", async () => {
    const views = async (id) =>
      (await q("select coalesce(views, 0) n from events where id = $1", [id]))[0].n;
    const pub = await views(ev.aPub.id);
    await q("select increment_event_views($1)", [ev.aPub.id]);
    await q("select increment_event_views($1)", [ev.aPub.id]);
    assert.equal(await views(ev.aPub.id), pub + 2);
    const draft = await views(ev.aDraft.id);
    await q("select increment_event_views($1)", [ev.aDraft.id]);
    assert.equal(await views(ev.aDraft.id), draft, "drafts are not public");
    for (const user of [null, U.orgA]) {
      const w = await as(user, `select increment_event_views('${ev.aPub.id}')`);
      assert.match(String(w.error), /permission denied/);
    }
  });

  it("is_free is derived from the prices and cannot be set by hand", async () => {
    const e = await ins("events", {
      organizer_id: U.orgA,
      title: "Free flag",
      status: "draft",
      pricing: { isFree: true, tiers: [] },
    });
    const flag = async () =>
      (await q("select is_free, pricing->>'isFree' j from events where id = $1", [e.id]))[0];
    assert.deepEqual(await flag(), { is_free: true, j: "true" });
    const t = await ins("ticket_tiers", { event_id: e.id, name: "VIP", price: 2000, active: true });
    assert.deepEqual(
      await flag(),
      { is_free: false, j: "false" },
      "a priced ticket type makes it paid",
    );
    await q(
      `update events set is_free = true, pricing = pricing || '{"isFree": true}' where id = $1`,
      [e.id],
    );
    assert.equal((await flag()).is_free, false, "cannot be forced back to free");
    await q("update ticket_tiers set active = false where id = $1", [t.id]);
    assert.equal((await flag()).is_free, true, "only ticket types on sale count");
    await q("delete from ticket_tiers where id = $1", [t.id]);
    await q(`update events set pricing = pricing || '{"basePrice": 750}' where id = $1`, [e.id]);
    assert.equal((await flag()).is_free, false, "no ticket types: the base price decides");
    await q(`update events set pricing = pricing || '{"basePrice": "abc"}' where id = $1`, [e.id]);
    assert.equal((await flag()).is_free, true, "a non-number price never breaks the save");
    const w = await as(U.orgA, `select event_charges('${e.id}', '{}'::jsonb)`);
    assert.match(String(w.error), /permission denied/);
  });

  it("plan_changes accepts vendor rows and refuses rows with no tenant", async () => {
    await q(
      "insert into plan_changes (vendor_id, from_plan, to_plan) values ($1, 'vendor_pro', 'vendor_free')",
      [U.vendor],
    );
    await assert.rejects(
      q("insert into plan_changes (from_plan, to_plan) values ('a', 'b')"),
      /plan_changes_tenant_check/,
    );
    const [{ n }] = await q(
      "select count(*)::int n from information_schema.columns where table_name = 'vendor_profiles' and column_name = 'plan_expires_at'",
    );
    assert.equal(n, 1);
  });

  it("bookings: the two parties only", async () => {
    assert.equal((await read(U.vendor, "select id from bookings")).length, 1);
    assert.deepEqual(await read(U.orgB, "select id from bookings"), []);
  });
  it("secrets, outbox and grants are invisible to client roles", async () => {
    for (const t of [
      "integration_secrets",
      "email_outbox",
      "access_grants",
      "integration_connections",
    ])
      assert.deepEqual(await read(U.orgA, `select * from ${t}`), [], t);
  });
  it("every escalation / rule-bypass write is refused", async () => {
    const writes = [
      [U.attendee, `update users set user_type = 'admin' where id = '${U.attendee}'`],
      [U.attendee, `update users set account_status = 'active' where id = '${U.attendee}'`],
      [
        U.clubMember,
        `insert into org_module_access (org_id, module_key, enabled) values ('${club.id}', 'certificates', true)`,
      ],
      [U.orgA, `delete from feature_overrides where organizer_id = '${U.orgA}'`],
      [U.orgA, `update events set status = 'published' where id = '${ev.aDraft.id}'`],
      [
        null,
        `insert into registrations (event_id, attendee_email, attendee_name) values ('${ev.aPub.id}', 'x@y.z', 'x')`,
      ],
      [U.vendor, `update bookings set status = 'confirmed' where vendor_id = '${U.vendor}'`],
      [
        U.attendee,
        `insert into user_badges (user_id, badge_tier_id) values ('${U.attendee}', gen_random_uuid())`,
      ],
    ];
    for (const [user, sql] of writes) {
      const r = await as(user, sql);
      assert.match(String(r.error), /permission denied|row-level security/, `not refused: ${sql}`);
    }
  });
});

describe("module quotas (doc 30 Phase 2)", () => {
  it("reserve_module_quota never grants past the limit, even when requests race", async () => {
    // 49 certificates exist; ten concurrent single issues against a limit of 50.
    const scope = `certificates:${crypto.randomUUID()}`;
    const grants = await Promise.all(
      Array.from({ length: 10 }, () =>
        q("select public.reserve_module_quota($1, 49, 50, 1) as g", [scope]),
      ),
    );
    const total = grants.reduce((sum, rows) => sum + Number(rows[0].g), 0);
    assert.equal(total, 1);
    // A later reservation sees the real count even if the counter lagged behind.
    const [{ g }] = await q("select public.reserve_module_quota($1, 60, 50, 5) as g", [scope]);
    assert.equal(Number(g), 0);
  });

  it("consume_ai_usage counts up to the limit and then refuses", async () => {
    const [{ id }] = await q("select id from users limit 1");
    const period = "2026-12-01";
    const used = [];
    for (let i = 0; i < 4; i++) {
      const [{ n }] = await q(
        "select public.consume_ai_usage($1, null, 'planner', $2::date, 3) as n",
        [id, period],
      );
      used.push(n);
    }
    assert.deepEqual(used, [1, 2, 3, null]);
  });

  it("every organizer key in the code has a modules row (prices live in the database)", async () => {
    const keys = [
      "sponsors_full",
      "expenses_full",
      "certificates_full",
      "vendor_store_full",
      "ai_planner_full",
      "expenses_basic",
    ];
    const rows = await q("select key from modules where key = any($1)", [keys]);
    assert.equal(rows.length, keys.length);
    const priced = await q(
      "select key from modules where key = any($1) and price_monthly_pkr is not null",
      [
        [
          "sponsors_full",
          "expenses_full",
          "certificates_full",
          "vendor_store_full",
          "ai_planner_full",
        ],
      ],
    );
    assert.equal(priced.length, 5);
  });
});
