"use server";

import { revalidatePath } from "next/cache";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { ActionResult, fail, ok } from "@/src/lib/action";
import { AuthService } from "@/src/features/auth/server";
import { planLimitMode, trackingLinkLimitFor } from "@/src/features/plans/server";
import { parseRefCode, refCodeFromLabel } from "@/src/lib/trackingLinks.logic";
import { assertEventActor } from "../ownership";

/** F6: add a tracking link (Free: 3 per event; Event Pass, Pro, Campus: unlimited). */
export async function createTrackingLink(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  const event = await assertEventActor(eventId, "access");
  if (!event) return fail("You cannot add links to that event.");
  const label = String(formData.get("label") ?? "")
    .trim()
    .slice(0, 80);
  if (!label) return fail("Give the link a name, for example “Instagram story”.");
  const code = parseRefCode(formData.get("code")) ?? parseRefCode(refCodeFromLabel(label));
  if (!code) return fail("Use 2–40 lowercase letters, numbers or dashes for the code.");

  const [limit, { count }] = await Promise.all([
    trackingLinkLimitFor(event.organizerId, eventId),
    supabaseAdmin
      .from(TABLES.TRACKING_LINKS)
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
  ]);
  if (limit != null && (count ?? 0) >= limit && planLimitMode() === "enforce") {
    return fail(
      `Your plan includes ${limit} tracking links per event. Event Pass, Pro and Campus have no limit.`,
    );
  }

  const user = await AuthService.getCurrentUser();
  const { error } = await supabaseAdmin
    .from(TABLES.TRACKING_LINKS)
    .insert({ event_id: eventId, code, label, created_by: user?.userId ?? null });
  if (error) {
    if (error.code === "23505") return fail("That code is already used for this event.");
    return fail("Could not add that link. Please try again.");
  }
  revalidatePath(`/organizer/${event.organizerId}/events/${eventId}/links`);
  return ok();
}

export async function deleteTrackingLink(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  const id = String(formData.get("id") ?? "").trim();
  const event = await assertEventActor(eventId, "access");
  if (!event || !id) return;
  // Sign-ups keep their saved code; only the link (and its click count) goes.
  await supabaseAdmin.from(TABLES.TRACKING_LINKS).delete().eq("id", id).eq("event_id", eventId);
  revalidatePath(`/organizer/${event.organizerId}/events/${eventId}/links`);
}
