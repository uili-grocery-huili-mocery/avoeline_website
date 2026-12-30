import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb } from "@/data/statusMaps";
import { createZip, csv } from "@/src/lib/zip";

export const HANDOVER_HOURS = 24;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** A new 24-hour pack link for this event (token returned once, stored hashed). */
export async function createHandoverPack(input: {
  eventId: string;
  organizerId: string;
  notes: string;
}): Promise<{ token: string; expiresAt: string }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + HANDOVER_HOURS * 3_600_000).toISOString();
  const { error } = await supabaseAdmin.from(TABLES.HANDOVER_PACKS).insert({
    event_id: input.eventId,
    organizer_id: input.organizerId,
    token_hash: sha256(token),
    notes: input.notes.slice(0, 5000),
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);
  return { token, expiresAt };
}

export type HandoverPack = { id: string; eventId: string; organizerId: string; notes: string };

/** The pack for a token, if it has not expired. */
export async function findHandoverPack(token: string): Promise<HandoverPack | null> {
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(token)) return null;
  const { data } = await supabaseAdmin
    .from(TABLES.HANDOVER_PACKS)
    .select("id, event_id, organizer_id, notes, expires_at")
    .eq("token_hash", sha256(token))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data
    ? {
        id: String(data.id),
        eventId: String(data.event_id),
        organizerId: String(data.organizer_id),
        notes: String(data.notes || ""),
      }
    : null;
}

export async function logHandoverDownload(
  packId: string,
  userId: string,
  ip: string | null,
): Promise<void> {
  await supabaseAdmin.from(TABLES.HANDOVER_DOWNLOADS).insert({
    pack_id: packId,
    user_id: userId,
    ip_hash: ip ? sha256(`handover:${ip}`).slice(0, 32) : null,
  });
}

/**
 * F10: the ZIP — attendee list, money summary, sponsor contacts, vendors, team list,
 * certificates list, agenda and a notes page. Built on request; nothing is stored.
 * Registration data belongs to the organizer (CLAUDE.md rule 3): this goes to the owner only.
 */
export async function buildHandoverZip(
  pack: HandoverPack,
): Promise<{ zip: Uint8Array; filename: string }> {
  const eventId = pack.eventId;
  const [ev, regs, sponsors, bookings, external, staff, certs, agenda, expenses] =
    await Promise.all([
      supabaseAdmin
        .from(TABLES.EVENTS)
        .select("title, start_date, end_date, venue_name, city, pricing")
        .eq("id", eventId)
        .maybeSingle(),
      supabaseAdmin
        .from(TABLES.REGISTRATIONS)
        .select(
          "attendee_name, attendee_email, attendee_phone, short_code, pricing_tier, tier, status, payment_status, final_price, checked_in, created_at",
        )
        .eq("event_id", eventId)
        .limit(20000),
      supabaseAdmin
        .from(TABLES.EVENT_SPONSORS_PARTNERS)
        .select(
          "name, type, tier, contact_name, contact_email, contact_phone, contract_value, payment_status, amount_received",
        )
        .eq("event_id", eventId),
      supabaseAdmin
        .from(TABLES.BOOKINGS)
        .select("vendor_id, service_type, status, total_amount, currency, scheduled_date")
        .eq("event_id", eventId),
      supabaseAdmin
        .from(TABLES.EVENT_EXTERNAL_VENDORS)
        .select("name, vendor_type, budget, contact, status")
        .eq("event_id", eventId),
      supabaseAdmin
        .from(TABLES.EVENT_STAFF_ASSIGNMENT_MEMBERS)
        .select("team_id, team_member_id")
        .eq("event_id", eventId),
      supabaseAdmin
        .from(TABLES.CERTIFICATES)
        .select("certificate_number, verification_code, status, issued_at, data")
        .eq("event_id", eventId)
        .limit(20000),
      supabaseAdmin
        .from(TABLES.EVENT_AGENDA_ITEMS)
        .select("session_date, start_clock, end_clock, title, location, room, speaker_names")
        .eq("event_id", eventId),
      supabaseAdmin
        .from(TABLES.EVENT_EXPENSES)
        .select("title, category, amount, kind, status")
        .eq("event_id", eventId),
    ]);
  const title = String(ev.data?.title || "event");
  const currency = String((ev.data?.pricing as { currency?: string } | null)?.currency || "PKR");

  // Team list: team names and members (display name, email, role).
  const teamIds = [...new Set((staff.data ?? []).map((s) => String(s.team_id)))];
  const memberIds = [...new Set((staff.data ?? []).map((s) => String(s.team_member_id)))];
  const [teams, members] = await Promise.all([
    teamIds.length
      ? supabaseAdmin.from(TABLES.TEAMS).select("id, name").in("id", teamIds)
      : Promise.resolve({ data: [] }),
    memberIds.length
      ? supabaseAdmin
          .from(TABLES.TEAM_MEMBERS)
          .select("id, display_name, email, role")
          .in("id", memberIds)
      : Promise.resolve({ data: [] }),
  ]);
  const teamName = new Map(
    (teams.data ?? []).map((t: { id: string; name: string }) => [String(t.id), String(t.name)]),
  );
  const member = new Map(
    (members.data ?? []).map(
      (m: {
        id: string;
        display_name: string | null;
        email: string | null;
        role: string | null;
      }) => [String(m.id), m],
    ),
  );

  // Vendor names for bookings.
  const vendorIds = [
    ...new Set((bookings.data ?? []).map((b) => String(b.vendor_id)).filter(Boolean)),
  ];
  const { data: vendorRows } = vendorIds.length
    ? await supabaseAdmin
        .from(TABLES.VENDOR_PROFILES)
        .select("user_id, business_name")
        .in("user_id", vendorIds)
    : { data: [] as Array<{ user_id: string; business_name: string | null }> };
  const vendorName = new Map(
    (vendorRows ?? []).map((v) => [String(v.user_id), String(v.business_name || "Vendor")]),
  );

  const regRows = regs.data ?? [];
  const paidRevenue = regRows
    .filter((r) => r.payment_status === "paid")
    .reduce((s, r) => s + (Number(r.final_price) || 0), 0);
  const sponsorReceived = (sponsors.data ?? []).reduce(
    (s, x) => s + (Number(x.amount_received) || 0),
    0,
  );
  const sum = (kind: string) =>
    (expenses.data ?? [])
      .filter((x) => x.kind === kind)
      .reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const otherIncome = sum("income");
  const spent = sum("expense");

  const files = [
    {
      name: "attendees.csv",
      data: csv(
        [
          "Name",
          "Email",
          "Phone",
          "Short code",
          "Ticket",
          "Status",
          "Payment",
          "Price",
          "Checked in",
          "Registered",
        ],
        regRows.map((r) => [
          r.attendee_name,
          r.attendee_email,
          r.attendee_phone,
          r.short_code,
          r.pricing_tier || r.tier,
          regStatusFromDb(String(r.status)),
          r.payment_status,
          r.final_price,
          r.checked_in ? "yes" : "no",
          r.created_at,
        ]),
      ),
    },
    {
      name: "money-summary.csv",
      data: csv(
        ["Line", `Amount (${currency})`],
        [
          ["Ticket payments received", paidRevenue],
          ["Sponsor money received", sponsorReceived],
          ["Other income (expenses page)", otherIncome],
          ["Costs (expenses page)", spent],
          ["Net", paidRevenue + sponsorReceived + otherIncome - spent],
        ],
      ),
    },
    {
      name: "sponsors.csv",
      data: csv(
        [
          "Name",
          "Type",
          "Tier",
          "Contact",
          "Email",
          "Phone",
          "Agreed value",
          "Payment",
          "Received",
        ],
        (sponsors.data ?? []).map((s) => [
          s.name,
          s.type,
          s.tier,
          s.contact_name,
          s.contact_email,
          s.contact_phone,
          s.contract_value,
          s.payment_status,
          s.amount_received,
        ]),
      ),
    },
    {
      name: "vendors.csv",
      data: csv(
        ["Vendor", "Source", "Service", "Status", "Amount", "Date / contact"],
        [
          ...(bookings.data ?? []).map((b) => [
            vendorName.get(String(b.vendor_id)) ?? "Vendor",
            "Marketplace",
            b.service_type,
            b.status,
            b.total_amount,
            b.scheduled_date,
          ]),
          ...(external.data ?? []).map((x) => [
            x.name,
            "Own vendor",
            x.vendor_type,
            x.status,
            x.budget,
            x.contact,
          ]),
        ],
      ),
    },
    {
      name: "team.csv",
      data: csv(
        ["Team", "Member", "Email", "Role"],
        (staff.data ?? []).map((s) => {
          const m = member.get(String(s.team_member_id));
          return [
            teamName.get(String(s.team_id)) ?? "",
            m?.display_name ?? "",
            m?.email ?? "",
            m?.role ?? "",
          ];
        }),
      ),
    },
    {
      name: "certificates.csv",
      data: csv(
        ["Recipient", "Certificate number", "Verification code", "Status", "Issued"],
        (certs.data ?? []).map((c) => [
          (c.data as { recipient_name?: string } | null)?.recipient_name ?? "",
          c.certificate_number,
          c.verification_code,
          c.status,
          c.issued_at,
        ]),
      ),
    },
    {
      name: "agenda.csv",
      data: csv(
        ["Date", "Start", "End", "Session", "Location", "Speakers"],
        (agenda.data ?? []).map((a) => [
          a.session_date,
          a.start_clock,
          a.end_clock,
          a.title,
          [a.location, a.room].filter(Boolean).join(" · "),
          (a.speaker_names ?? []).join("; "),
        ]),
      ),
    },
    {
      name: "notes.txt",
      data:
        `Handover pack: ${title}\n` +
        `Dates: ${ev.data?.start_date ?? "—"} to ${ev.data?.end_date ?? ev.data?.start_date ?? "—"}\n` +
        `Venue: ${[ev.data?.venue_name, ev.data?.city].filter(Boolean).join(", ") || "—"}\n` +
        `People registered: ${regRows.length} · Certificates: ${(certs.data ?? []).length}\n` +
        `Made: ${new Date().toISOString()}\n\n` +
        `Notes from the organizer\n------------------------\n${pack.notes || "(none)"}\n`,
    },
  ];
  const safe =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "event";
  return { zip: createZip(files), filename: `handover-${safe}.zip` };
}
