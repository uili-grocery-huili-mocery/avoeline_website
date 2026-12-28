"use server";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { ActionResult, fail, ok } from "@/src/lib/action";
import { isUuid } from "@/src/lib/readableUrls.logic";

/**
 * F9: "Keep my seat" for someone promoted from the waitlist. Keyed by the registration
 * id, like the ticket page itself (an unguessable UUID). Only clears a claim that is
 * still open on an admitted registration; a missed deadline cannot be undone here.
 * No page refresh: the button shows the confirmation; a later visit has no claim box.
 */
export async function keepWaitlistSeat(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const registrationId = String(formData.get("registrationId") ?? "").trim();
  const eventId = String(formData.get("eventId") ?? "").trim();
  if (!isUuid(registrationId) || !isUuid(eventId)) return fail("That ticket link is not valid.");
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({ claim_due_at: null, updated_at: now })
    .eq("id", registrationId)
    .eq("event_id", eventId)
    .eq("status", "registered")
    .gt("claim_due_at", now)
    .select("id");
  if (error) return fail("Could not save that. Please try again.");
  if (!data?.length)
    return fail("This place can no longer be kept. The time to keep it has passed.");
  return ok();
}
