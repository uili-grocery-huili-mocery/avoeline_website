import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb } from "@/data/statusMaps";
import { buildEventSummary, type EventSummary } from "./eventContext.logic";

/** The organizer's own events, for the "about which event" picker (newest first). */
export async function plannerEventChoices(
  organizerId: string,
): Promise<Array<{ id: string; title: string }>> {
  const { data } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("id, title, start_date")
    .eq("organizer_id", organizerId)
    .is("deleted_at", null)
    .order("start_date", { ascending: false })
    .limit(50);
  return (data ?? []).map((e) => ({
    id: String(e.id),
    title: String(e.title || "Untitled event"),
  }));
}

/**
 * F12: the PII-free summary of one event, after checking it belongs to this organizer.
 * Returns null when the event is not theirs (the question is then sent without it).
 */
export async function plannerEventSummary(
  organizerId: string,
  eventId: string,
): Promise<EventSummary | null> {
  const { data: ev } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select(
      "id, organizer_id, title, category, event_type, status, start_date, end_date, venue_name, city, total_seats, pricing",
    )
    .eq("id", eventId)
    .eq("organizer_id", organizerId)
    .maybeSingle();
  if (!ev) return null;

  const [regs, tiers, agenda, speakers, staff, expenses] = await Promise.all([
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("status, checked_in")
      .eq("event_id", eventId)
      .limit(20000),
    supabaseAdmin.from(TABLES.TICKET_TIERS).select("name, price, active").eq("event_id", eventId),
    supabaseAdmin
      .from(TABLES.EVENT_AGENDA_ITEMS)
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
    supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
    supabaseAdmin.from(TABLES.EVENT_STAFF_ASSIGNMENTS).select("team_id").eq("event_id", eventId),
    supabaseAdmin.from(TABLES.EVENT_EXPENSES).select("amount, kind").eq("event_id", eventId),
  ]);

  const signups = { total: 0, confirmed: 0, pending: 0, waitlisted: 0, checkedIn: 0 };
  for (const r of regs.data ?? []) {
    const s = regStatusFromDb(String(r.status));
    if (s === "cancelled" || s === "rejected") continue;
    if (s === "waitlisted") signups.waitlisted += 1;
    else {
      signups.total += 1;
      if (s === "pending") signups.pending += 1;
      else signups.confirmed += 1;
    }
    if (r.checked_in) signups.checkedIn += 1;
  }

  const teamIds = [...new Set((staff.data ?? []).map((s) => String(s.team_id)).filter(Boolean))];
  const { data: teams } = teamIds.length
    ? await supabaseAdmin.from(TABLES.TEAMS).select("name").in("id", teamIds)
    : { data: [] as Array<{ name: string }> };

  let income = 0;
  let spent = 0;
  for (const x of expenses.data ?? []) {
    const amt = Number(x.amount) || 0;
    if (x.kind === "income") income += amt;
    else if (x.kind === "expense") spent += amt;
  }

  const activeTiers = (tiers.data ?? []).filter((t) => t.active !== false);
  const gaps: string[] = [];
  if (ev.status !== "published") gaps.push("Event is not published yet");
  if (!activeTiers.length) gaps.push("No ticket tiers");
  if (!agenda.count) gaps.push("No agenda sessions");
  if (!speakers.count) gaps.push("No speakers");
  if (!teams?.length) gaps.push("No staff team assigned");
  const currency = String((ev.pricing as { currency?: string } | null)?.currency || "PKR");

  return buildEventSummary({
    title: String(ev.title || ""),
    category: ev.category as string | null,
    eventType: ev.event_type as string | null,
    status: ev.status as string | null,
    startDate: ev.start_date as string | null,
    endDate: ev.end_date as string | null,
    venue: ev.venue_name as string | null,
    city: ev.city as string | null,
    capacity: Number(ev.total_seats) || null,
    signups,
    tiers: activeTiers.map((t) => ({
      name: String(t.name),
      price: Number(t.price) || 0,
      currency,
    })),
    setupGaps: gaps,
    teamNames: (teams ?? []).map((t) => String(t.name)),
    budget: { income, expenses: spent, currency },
  });
}
