import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { payStatusFromDb, regStatusFromDb } from "@/data/statusMaps";
import { EventService } from "@/src/services/event.service";
import { EventModel } from "@/src/services/models/event.model";
import { eventLifecycle } from "@/src/lib/eventState";
import { getStaffEventGrant, grantAllowsCheckIn } from "@/src/features/hackathon/server";
import { signCheckInToken } from "@/src/features/registration";
import { ticketStage, stageHasQr, type TicketStage } from "@/src/features/registration";
import { certsForUser } from "@/src/features/certificates/server";
import type { BearerUser } from "@/src/features/auth";
import { staffEventIdsForUser } from "@/src/features/teams/server";
import { listActiveGrantsForUser } from "@/src/features/permissions/server";
import { DB_PARALLEL, mapWithConcurrency } from "@/src/lib/concurrency";

/** Event as the app shows it in lists and headers. */
export type MobileEvent = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  venue: string;
  city: string;
  bannerImage: string | null;
  lifecycle: string;
};

export function toMobileEvent(e: EventModel): MobileEvent {
  return {
    id: e.id,
    title: e.title,
    startDate: e.schedule?.startDate || "",
    endDate: e.schedule?.endDate || "",
    startTime: e.schedule?.startTime || "",
    endTime: e.schedule?.endTime || "",
    timezone: e.schedule?.timezone || "UTC",
    venue: e.location?.venueName || "",
    city: e.location?.city || "",
    bannerImage: e.bannerImage || null,
    lifecycle: eventLifecycle(e.status, e.schedule),
  };
}

const HIDDEN = new Set(["draft", "cancelled", "archived"]);

/** Event ids where this user is on an assigned event-staff team (teams module, Phase D). */
/** Staff-team events plus events covered by a live access grant (event or organizer scope). */
async function staffEventIds(userId: string): Promise<string[]> {
  const [teamEvents, grants] = await Promise.all([
    staffEventIdsForUser(userId),
    listActiveGrantsForUser(userId),
  ]);
  const eventGrantIds = grants.filter((g) => g.scopeType === "event").map((g) => g.scopeId);
  const organizerIds = grants.filter((g) => g.scopeType === "organizer").map((g) => g.scopeId);
  let organizerEventIds: string[] = [];
  if (organizerIds.length) {
    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENTS)
      .select("id")
      .in("organizer_id", organizerIds);
    if (error) throw error;
    organizerEventIds = (data ?? []).map((r) => String(r.id));
  }
  return [...new Set([...teamEvents, ...eventGrantIds, ...organizerEventIds])];
}

/**
 * Events this user can work at from the app: their own, plus events they staff.
 * `canCheckIn` follows the web check-in desk rule (check_in permission or Attendees access).
 */
export async function listWorkEvents(
  userId: string,
): Promise<Array<MobileEvent & { role: "owner" | "staff"; canCheckIn: boolean }>> {
  const [owned, staffIds] = await Promise.all([
    EventService.getAllEventsByOrganizer(userId),
    staffEventIds(userId),
  ]);
  const ownedIds = new Set(owned.map((e) => e.id));
  const staffEvents = (
    await Promise.all(
      staffIds
        .filter((id) => !ownedIds.has(id))
        .slice(0, 50)
        .map((id) => EventService.getEventCore(id).catch(() => null)),
    )
  ).filter((e): e is EventModel => !!e);

  const out: Array<MobileEvent & { role: "owner" | "staff"; canCheckIn: boolean }> = [];
  for (const e of owned) {
    if (HIDDEN.has(String(e.status).toLowerCase())) continue;
    out.push({ ...toMobileEvent(e), role: "owner", canCheckIn: true });
  }
  const visibleStaff = staffEvents.filter((e) => !HIDDEN.has(String(e.status).toLowerCase()));
  // One grant lookup per staffed event, in parallel (bounded).
  const grants = await mapWithConcurrency(visibleStaff, DB_PARALLEL, (e) =>
    getStaffEventGrant(e.id),
  );
  for (const [i, e] of visibleStaff.entries()) {
    const grant = grants[i];
    out.push({
      ...toMobileEvent(e),
      role: "staff",
      canCheckIn: grantAllowsCheckIn(grant),
    });
  }
  // Soonest first; finished events last.
  const rank = (l: string) => (l === "ongoing" ? 0 : l === "upcoming" || l === "published" ? 1 : 2);
  return out.sort(
    (a, b) => rank(a.lifecycle) - rank(b.lifecycle) || a.startDate.localeCompare(b.startDate),
  );
}

/** Head counts for the scanner header. */
export async function eventCounts(
  eventId: string,
): Promise<{ registered: number; checkedIn: number }> {
  const head = { count: "exact" as const, head: true };
  const [reg, inn] = await Promise.all([
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id", head)
      .eq("event_id", eventId)
      .not("status", "in", "(cancelled,rejected)"),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id", head)
      .eq("event_id", eventId)
      .eq("checked_in", true),
  ]);
  return { registered: reg.count ?? 0, checkedIn: inn.count ?? 0 };
}

export type MobileAttendee = {
  registrationId: string;
  name: string;
  email: string;
  shortCode: string;
  status: string;
  tier: string;
  checkedIn: boolean;
  checkedInAt: string | null;
};

/** Manual search on the scanner (name, email or AVO- code), paged. */
export async function searchAttendees(input: {
  eventId: string;
  q: string;
  offset: number;
  limit: number;
}): Promise<{ items: MobileAttendee[]; nextOffset: number | null }> {
  const limit = Math.min(100, Math.max(1, input.limit));
  let query = supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select(
      "id, attendee_name, attendee_email, short_code, status, tier, checked_in, check_in_time",
    )
    .eq("event_id", input.eventId)
    .not("status", "in", "(cancelled,rejected)")
    .order("attendee_name", { ascending: true })
    .range(input.offset, input.offset + limit);
  const q = input.q.trim().slice(0, 80);
  if (q) {
    const safe = q.replace(/[%_,()\\]/g, " ").trim();
    if (safe) {
      query = query.or(
        `attendee_name.ilike.%${safe}%,attendee_email.ilike.%${safe}%,short_code.ilike.%${safe}%`,
      );
    }
  }
  const { data, error } = await query;
  if (error) throw error;
  const rows = data ?? [];
  const items = rows.slice(0, limit).map((r) => ({
    registrationId: String(r.id),
    name: String(r.attendee_name || ""),
    email: String(r.attendee_email || ""),
    shortCode: String(r.short_code || ""),
    status: regStatusFromDb(r.status),
    tier: String(r.tier || ""),
    checkedIn: Boolean(r.checked_in),
    checkedInAt: r.check_in_time ? String(r.check_in_time) : null,
  }));
  return { items, nextOffset: rows.length > limit ? input.offset + limit : null };
}

export type MobileTicket = {
  registrationId: string;
  shortCode: string;
  /** confirmed | pending | checked_in | waitlisted | cancelled */
  status: string;
  /** free | pending | completed | failed */
  paymentStatus: string;
  /** What to show: ticket_ready | checked_in | awaiting_payment | awaiting_approval | waitlisted | cancelled */
  stage: TicketStage;
  tier: string;
  checkedIn: boolean;
  amountDue: number;
  paymentProofSent: boolean;
  /**
   * Signed check-in token, only for tickets that can be admitted (stage ticket_ready or
   * checked_in); null otherwise. The app renders it as a QR (never stored as an image).
   */
  qrToken: string | null;
  event: MobileEvent;
};

/**
 * The signed-in attendee's tickets: registrations linked to their account, plus
 * public registrations made with their (confirmed) email address.
 */
export async function myTickets(bearer: BearerUser): Promise<MobileTicket[]> {
  const cols =
    "id, event_id, short_code, status, payment_status, final_price, payment_proof_path, tier, checked_in, created_at";
  const [byUser, byEmail] = await Promise.all([
    supabaseAdmin.from(TABLES.REGISTRATIONS).select(cols).eq("user_id", bearer.userId).limit(200),
    bearer.emailConfirmed && bearer.email
      ? supabaseAdmin
          .from(TABLES.REGISTRATIONS)
          .select(cols)
          .eq("attendee_email", bearer.email)
          .limit(200)
      : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
  ]);
  const seen = new Set<string>();
  const rows = [...(byUser.data ?? []), ...(byEmail.data ?? [])].filter((r) => {
    const id = String(r.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  const events = new Map<string, EventModel | null>();
  await Promise.all(
    [...new Set(rows.map((r) => String(r.event_id)))].map(async (id) => {
      events.set(id, await EventService.getEventCore(id).catch(() => null));
    }),
  );

  const out: MobileTicket[] = [];
  for (const r of rows) {
    const event = events.get(String(r.event_id));
    if (!event) continue;
    const status = regStatusFromDb(r.status as string);
    const paymentStatus = payStatusFromDb(r.payment_status as string);
    const checkedIn = Boolean(r.checked_in);
    const stage = ticketStage({ status, paymentStatus, checkedIn });
    out.push({
      registrationId: String(r.id),
      shortCode: String(r.short_code || ""),
      status,
      paymentStatus,
      stage,
      tier: String(r.tier || ""),
      checkedIn,
      amountDue: stage === "awaiting_payment" ? Number(r.final_price ?? 0) : 0,
      paymentProofSent: Boolean(r.payment_proof_path),
      qrToken: stageHasQr(stage)
        ? signCheckInToken({ registrationId: String(r.id), eventId: event.id })
        : null,
      event: toMobileEvent(event),
    });
  }
  return out.sort((a, b) => b.event.startDate.localeCompare(a.event.startDate));
}

export type MobileCertificate = {
  id: string;
  verificationCode: string;
  certificateNumber: string;
  status: "issued" | "revoked";
  recipientName: string;
  eventId: string;
  eventTitle: string;
  role: string | null;
  award: string | null;
  issuedAt: string | null;
  /** Public page (share this). */
  verifyUrl: string;
  /** PDF rendered on demand by the server. */
  downloadUrl: string;
};

/**
 * Certificates issued to this account: linked to it directly, or to one of its own
 * registrations (registered with its confirmed email before signing up).
 */
export async function myCertificates(
  bearer: BearerUser,
  origin: string,
): Promise<MobileCertificate[]> {
  const direct = await certsForUser(bearer.userId);
  let viaRegistrations: typeof direct = [];
  if (bearer.emailConfirmed && bearer.email) {
    const { data: regs, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id")
      .eq("attendee_email", bearer.email.toLowerCase())
      .limit(500);
    if (error) throw error;
    const ids = (regs ?? []).map((r) => String(r.id));
    if (ids.length) {
      const { data, error: certErr } = await supabaseAdmin
        .from(TABLES.CERTIFICATES)
        .select("id")
        .in("registration_id", ids)
        .limit(500);
      if (certErr) throw certErr;
      const known = new Set(direct.map((c) => c.id));
      const { getCertificateById } = await import("@/src/features/certificates/server");
      const extra = await Promise.all(
        (data ?? [])
          .map((c) => String(c.id))
          .filter((id) => !known.has(id))
          .map((id) => getCertificateById(id).catch(() => null)),
      );
      viaRegistrations = extra.filter((c): c is NonNullable<typeof c> => !!c);
    }
  }
  const base = origin.replace(/\/$/, "");
  return [...direct, ...viaRegistrations]
    .map((c) => ({
      id: c.id,
      verificationCode: c.verificationCode,
      certificateNumber: c.certificateNumber,
      status: c.status,
      recipientName: c.data?.recipient_name || "",
      eventId: c.eventId,
      eventTitle: c.data?.event_title || "",
      role: c.data?.role || null,
      award: c.data?.award || null,
      issuedAt: c.issuedAt,
      verifyUrl: `${base}/verify/${encodeURIComponent(c.verificationCode)}`,
      downloadUrl: `${base}/certificate/${encodeURIComponent(c.verificationCode)}/download`,
    }))
    .sort((a, b) => String(b.issuedAt || "").localeCompare(String(a.issuedAt || "")));
}
