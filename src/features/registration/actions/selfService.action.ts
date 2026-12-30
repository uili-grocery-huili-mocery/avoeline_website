"use server";

import { revalidatePath } from "next/cache";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { ActionResult, fail, ok } from "@/src/lib/action";
import { rateLimit } from "@/src/lib/rateLimit";
import { isUuid } from "@/src/lib/readableUrls.logic";
import { parseSelfService } from "@/src/lib/selfService.logic";
import { fromEventLocalInput, resolveIanaTimeZone } from "@/src/lib/datetime";
import { AuthService } from "@/src/features/auth/server";
import { assertEventActor } from "@/src/features/events/server";
import { editMyDetails, transferMyTicket } from "../selfService.service";

function ids(formData: FormData) {
  const registrationId = String(formData.get("registrationId") ?? "").trim();
  const eventId = String(formData.get("eventId") ?? "").trim();
  return isUuid(registrationId) && isUuid(eventId) ? { registrationId, eventId } : null;
}

/** F7: attendee edits the answers the organizer allows (ticket link is the key). */
export async function editMyDetailsAction(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const id = ids(formData);
  if (!id) return fail("That ticket link is not valid.");
  if (!rateLimit(`selfservice:edit:${id.registrationId}`, 10, 60).ok)
    return fail("Too many changes — wait a minute.");
  const submitted: Record<string, unknown> = {};
  for (const [k, v] of formData.entries())
    if (k.startsWith("f_")) submitted[k.slice(2)] = String(v);
  const user = await AuthService.getCurrentUser().catch(() => null);
  const res = await editMyDetails({ ...id, submitted, actorUserId: user?.userId ?? null });
  if (!res.ok) return fail(res.error);
  revalidatePath(`/events/${id.eventId}/ticket/${id.registrationId}`);
  return ok();
}

/** F7: attendee passes their ticket on. */
export async function transferTicketAction(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const id = ids(formData);
  if (!id) return fail("That ticket link is not valid.");
  if (!rateLimit(`selfservice:transfer:${id.registrationId}`, 5, 300).ok)
    return fail("Too many tries — wait a few minutes.");
  const user = await AuthService.getCurrentUser().catch(() => null);
  const res = await transferMyTicket({
    ...id,
    newName: String(formData.get("newName") ?? ""),
    newEmail: String(formData.get("newEmail") ?? ""),
    confirmEmail: String(formData.get("confirmEmail") ?? ""),
    actorUserId: user?.userId ?? null,
  });
  if (!res.ok) return fail(res.error);
  revalidatePath(`/events/${id.eventId}/ticket/${id.registrationId}`);
  return ok();
}

/** F7: the organizer's self-service settings (events.extra.selfService). */
export async function saveSelfServiceSettings(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  const event = await assertEventActor(eventId, "access");
  if (!event) return fail("You cannot change that event.");
  const lockRaw = String(formData.get("lockAt") ?? "").trim();
  // The field is local time in the event's timezone (the server runs in UTC).
  const tz = resolveIanaTimeZone(event.schedule?.timezone);
  const lockLocal = /^\d{4}-\d{2}-\d{2}$/.test(lockRaw) ? `${lockRaw}T23:59` : lockRaw;
  const settings = parseSelfService({
    editableKeys: formData.getAll("editableKeys").map(String),
    lockAt: lockLocal ? fromEventLocalInput(lockLocal, tz) : null,
    transfers: formData.get("transfers") === "on",
    allowTeams: formData.get("allowTeams") === "on",
  });
  const { data: row } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("extra")
    .eq("id", eventId)
    .maybeSingle();
  const extra = (row?.extra && typeof row.extra === "object" ? row.extra : {}) as Record<
    string,
    unknown
  >;
  const { error } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .update({ extra: { ...extra, selfService: settings }, updated_at: new Date().toISOString() })
    .eq("id", eventId);
  if (error) return fail("Could not save those settings.");
  revalidatePath(`/organizer/${event.organizerId}/events/${eventId}/access`);
  return ok();
}
